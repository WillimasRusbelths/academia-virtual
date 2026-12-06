import { io } from 'socket.io-client';
import { ApiFailure } from '../../shared/api-client';
import type { ChatApi } from './chat-api';

export type ChatConnectionState = 'CONNECTING'|'CONNECTED'|'DEGRADED'|'STOPPED';
export interface ChatSignalSocket {
  on(event:string, listener:(value?:unknown)=>void):unknown;
  connect():unknown;
  disconnect():unknown;
  removeAllListeners():unknown;
}
export const classSocketOptions = Object.freeze({path:'/api/v1/classes/socket.io',transports:['websocket'],
  withCredentials:true,forceNew:true,multiplex:false,reconnection:false,autoConnect:false,upgrade:false,retries:0,timeout:5000});
/** Sondeo pasivo: cada 5 s sin socket; con socket conectado los avisos guían la
 * lectura y el sondeo queda como red de seguridad cada 30 s (enmienda 2026-12-06). */
export const CHAT_POLL_MS=5000,CHAT_CONNECTED_POLL_MS=30000;
const socketFactory=(auth:{classId:string;ticket:string}):ChatSignalSocket=>io('/classes',{...classSocketOptions,transports:['websocket'],auth});

/** One instance per mounted session/class generation. Read ports must adopt
 * pages atomically and respect AbortSignal. Snapshot runs once; reconnect only
 * requests passive deltas. No SEND, retry command or draft capability exists.
 * T056 composes these ports with the classroom and session generation. */
export function createChatConnection(options:{
  readonly api:Pick<ChatApi,'scope'>;readonly classId:string;
  readonly signal?:AbortSignal;
  readonly snapshot:(signal:AbortSignal)=>Promise<void>;
  readonly delta:(signal:AbortSignal)=>Promise<void>;
  readonly onDenied:()=>void;
  readonly socket?:(auth:{classId:string;ticket:string})=>ChatSignalSocket;
  readonly visible?:()=>boolean;readonly watchVisibility?:(listener:()=>void)=>()=>void;
}) {
  const visible=options.visible??(()=>typeof document==='undefined'||document.visibilityState==='visible');
  let state:ChatConnectionState='STOPPED',started=false,disposed=false,denied=false,initialized=false;
  let socket:ChatSignalSocket|undefined,ticketRequest:AbortController|undefined,readRequest:AbortController|undefined,connected=false;
  let poll:ReturnType<typeof setTimeout>|undefined,reconnect:ReturnType<typeof setTimeout>|undefined;
  let pending=false,epoch=0,readFailures=0,connectFailures=0,readAfter=0;
  const listeners=new Set<()=>void>();
  const update=(next:ChatConnectionState)=>{if(state!==next){state=next;for(const f of listeners)f();}};
  const active=()=>started&&!disposed&&!denied&&visible();
  const allowed=(error:unknown)=>error instanceof ApiFailure&&[401,403,404].includes(error.status);
  const delay=(error:unknown,failures:number)=>Math.max(Math.min(30000,1000*2**Math.min(failures,5)),
    error instanceof ApiFailure&&error.retryAfterSeconds?Math.min(3600,Math.max(1,error.retryAfterSeconds))*1000:0);
  async function deadline<T>(abort:AbortController,work:()=>Promise<T>):Promise<T>{
    let reject!:(error:unknown)=>void;
    const stopped=new Promise<never>((_,fail)=>{reject=fail;});
    const stop=()=>reject(new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','Consulta no disponible.'));
    abort.signal.addEventListener('abort',stop,{once:true});
    const timer=setTimeout(()=>abort.abort(),15000);
    try{return await Promise.race([Promise.resolve().then(()=>{if(abort.signal.aborted)throw new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','Consulta cancelada.');return work();}),stopped]);}
    finally{clearTimeout(timer);abort.signal.removeEventListener('abort',stop);}
  }
  function closeSocket(){const old=socket;socket=undefined;connected=false;old?.removeAllListeners();old?.disconnect();}
  function halt(){epoch++;clearTimeout(poll);clearTimeout(reconnect);poll=undefined;reconnect=undefined;
    ticketRequest?.abort();ticketRequest=undefined;readRequest?.abort();readRequest=undefined;closeSocket();pending=false;}
  function deny(){if(denied||disposed)return;denied=true;halt();update('STOPPED');options.onDenied();}
  function planRead(wait=connected?CHAT_CONNECTED_POLL_MS:CHAT_POLL_MS){clearTimeout(poll);if(active())poll=setTimeout(()=>{poll=undefined;void read();},Math.max(wait,readAfter-Date.now()));}
  function retryConnection(wait:number){clearTimeout(reconnect);if(active())reconnect=setTimeout(()=>{reconnect=undefined;void connect();},wait);}
  async function read(){
    if(!active())return;
    if(readRequest){pending=true;return;}
    if(Date.now()<readAfter){planRead(readAfter-Date.now());return;}
    const abort=new AbortController(),generation=epoch;readRequest=abort;
    try{
      await deadline(abort,()=>(initialized?options.delta:options.snapshot)(abort.signal));
      if(!active()||generation!==epoch||abort.signal.aborted)return;
      initialized=true;readFailures=0;readAfter=0;
      if(connected)update('CONNECTED');
      if(!socket&&!ticketRequest&&!reconnect)void connect();
    }catch(error){
      if(!active()||generation!==epoch)return;
      if(allowed(error)){deny();return;}
      pending=false;readAfter=Date.now()+delay(error,readFailures++);update('DEGRADED');
    }finally{
      if(readRequest===abort)readRequest=undefined;
      if(active()&&generation===epoch){if(pending){pending=false;void read();}else planRead();}
    }
  }
  async function connect(){
    if(!active()||!initialized||ticketRequest||socket)return;
    const abort=new AbortController(),generation=epoch;ticketRequest=abort;
    update('CONNECTING');
    try{
      const ticket=await deadline(abort,()=>options.api.scope(abort.signal).ticket(options.classId));
      if(!active()||generation!==epoch||abort.signal.aborted)return;
      const current=(options.socket??socketFactory)({classId:options.classId,ticket:ticket.ticket});socket=current;
      const valid=()=>active()&&generation===epoch&&socket===current;
      const fail=(error?:unknown)=>{
        if(!valid())return;
        const code=error&&typeof error==='object'&&'data'in error&&error.data&&typeof error.data==='object'&&'code'in error.data?error.data.code:undefined;
        if(code==='AUTH_REQUIRED'||code==='NOT_FOUND'){deny();return;}
        closeSocket();update('DEGRADED');planRead();retryConnection(delay(undefined,connectFailures++));
      };
      current.on('connect',()=>{if(valid()){connected=true;connectFailures=0;update('CONNECTED');void read();}});
      current.on('sync.required',body=>{
        if(!valid())return;
        if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length){fail();return;}
        void read();
      });
      current.on('connect_error',fail);current.on('disconnect',()=>fail());current.connect();
    }catch(error){
      if(!active()||generation!==epoch)return;
      if(allowed(error)){deny();return;}
      closeSocket();update('DEGRADED');retryConnection(delay(error,connectFailures++));
    }finally{if(ticketRequest===abort)ticketRequest=undefined;}
  }
  const visibilityChanged=()=>{if(disposed||denied||!started)return;
    if(!visible()){halt();update('DEGRADED');}else{void read();}
  };
  const unwatch=options.watchVisibility?options.watchVisibility(visibilityChanged):typeof document==='undefined'?()=>{}:
    (()=>{document.addEventListener('visibilitychange',visibilityChanged);return()=>document.removeEventListener('visibilitychange',visibilityChanged);})();
  function dispose(){if(disposed)return;disposed=true;halt();unwatch();options.signal?.removeEventListener('abort',dispose);update('STOPPED');listeners.clear();}
  options.signal?.addEventListener('abort',dispose,{once:true});if(options.signal?.aborted)dispose();
  return Object.freeze({
    snapshot:()=>state,subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};},
    start(){if(started||disposed)return;started=true;update('CONNECTING');void read();},
    dispose,
  });
}
