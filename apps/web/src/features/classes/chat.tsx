import {useEffect,useMemo,useRef,useSyncExternalStore} from 'react';
import {ApiFailure} from '../../shared/api-client';
import type {ChatApi,ChatResult,ModerationResult} from './chat-api';
import {emptyChat,applyChatSnapshot,applyChatChanges,mergeChatMessages,mergeChatRestrictions} from './chat-state';
import type {ChatData} from './chat-state';
import {createChatConnection} from './chat-connection';
import './chat.css';
import {createModerationController,ModerationActions,ModerationView} from './moderation';
import type {ModerationController} from './moderation';

export interface ChatViewState {readonly phase:'LOADING'|'READY'|'ERROR'|'DENIED'|'DISPOSED';readonly busy:boolean;readonly data:ChatData;readonly draft:string;readonly delivery:'IDLE'|'PENDING'|'CONFIRMED'|'UNCERTAIN'|'REJECTED';readonly commandId?:string;readonly sentText?:string;readonly canRetry?:boolean;readonly notice:string;readonly retryAt?:number}
export function createChatController(api:ChatApi,classId:string,options:{readonly commandId?:()=>string;readonly onDenied?:()=>void}={}) {
  let state:ChatViewState=Object.freeze({phase:'LOADING',busy:false,data:emptyChat(),draft:'',delivery:'IDLE',notice:''}),disposed=false,request:AbortController|undefined,syncAbort:AbortController|undefined;
  const listeners=new Set<()=>void>();
  const update=(s:ChatViewState)=>{if(disposed)return;state=Object.freeze(s);for(const f of listeners)f();};
  const deny=()=>{if(disposed||state.phase==='DENIED')return;request?.abort();syncAbort?.abort();update({phase:'DENIED',busy:false,data:emptyChat(),draft:'',delivery:'IDLE',notice:'El chat ya no está disponible para esta sesión.'});options.onDenied?.();};
  async function execute<T>(work:(scoped:ChatApi)=>Promise<T>):Promise<T> {
    const abort=new AbortController();request=abort;
    let rejectAbort!:(e:unknown)=>void;
    const stopped=new Promise<never>((_,reject)=>{rejectAbort=reject;});
    const stop=()=>rejectAbort(new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','Resultado no confirmado.'));
    abort.signal.addEventListener('abort',stop,{once:true});
    const timer=setTimeout(()=>abort.abort(),15000);
    try{return await Promise.race([work(api.scope(abort.signal)),stopped]);}
    finally{clearTimeout(timer);abort.signal.removeEventListener('abort',stop);if(request===abort)request=undefined;}
  }
  const denied=(e:unknown)=>e instanceof ApiFailure&&[401,403,404].includes(e.status);
  const active=()=>!disposed&&state.phase!=='DENIED';
  const confirmed=(result:ChatResult)=>update({...state,busy:false,phase:'READY',data:{...state.data,messages:mergeChatMessages(state.data.messages,[result.resource])},draft:'',delivery:'CONFIRMED',notice:'Mensaje confirmado.',canRetry:false});
  async function write(commandId:string,text:string) {
    update({...state,busy:true,delivery:'PENDING',commandId,sentText:text,canRetry:false,notice:'Envío pendiente de confirmación.'});
    try{const result=await execute(scoped=>scoped.send(classId,commandId,text));if(active())confirmed(result);}
    catch(error){if(!active())return;if(denied(error)){deny();return;}
      const certain=error instanceof ApiFailure&&[400,409,413,415,429].includes(error.status);
      update({...state,busy:false,delivery:certain?'REJECTED':'UNCERTAIN',canRetry:false,
        ...(error instanceof ApiFailure&&error.retryAfterSeconds?{retryAt:Date.now()+error.retryAfterSeconds*1000}:{}),
        phase:error instanceof ApiFailure&&error.status===409?'ERROR':state.phase,
        notice:certain?error instanceof ApiFailure&&error.code==='CHAT_MUTED'?'Estás silenciado en esta clase. Actualiza el chat.':error instanceof ApiFailure&&error.status===429?'Se alcanzó el límite de mensajes. Espera antes de reintentar.':'El mensaje fue rechazado. Revisa el texto y actualiza el chat.':'No se pudo confirmar el envío. Consulta su resultado antes de reintentar.'});
    }
  }
  const dispose=()=>{if(disposed)return;request?.abort();syncAbort?.abort();api.generationSignal?.removeEventListener('abort',dispose);
    state=Object.freeze({phase:'DISPOSED',busy:false,data:emptyChat(),draft:'',delivery:'IDLE',notice:''});disposed=true;for(const f of listeners)f();listeners.clear();};
  api.generationSignal?.addEventListener('abort',dispose,{once:true});if(api.generationSignal?.aborted)dispose();
  return {
    snapshot:()=>state,subscribe(f:()=>void){listeners.add(f);return()=>{listeners.delete(f);};},
    invalidate:deny,
    applyModeration(result:ModerationResult){if(!active())return;const resource=result.resource;
      update({...state,data:{...state.data,messages:'id'in resource?mergeChatMessages(state.data.messages,[resource]):state.data.messages,
        restrictions:'studentId'in resource?mergeChatRestrictions(state.data.restrictions,[resource]):state.data.restrictions}});},
    async synchronize(signal:AbortSignal,initial=false){
      const abort=new AbortController(),combined=AbortSignal.any([signal,abort.signal,...(api.generationSignal?[api.generationSignal]:[])]);syncAbort=abort;
      const cancelled=()=>new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','Consulta cancelada.');
      try{
        if(state.busy)await new Promise<void>((resolve,reject)=>{
          const cleanup=()=>{listeners.delete(ready);combined.removeEventListener('abort',stop);};
          const ready=()=>{if(!state.busy){cleanup();resolve();}},stop=()=>{cleanup();reject(cancelled());};
          listeners.add(ready);combined.addEventListener('abort',stop,{once:true});if(combined.aborted)stop();else ready();
        });
        if(!active()||combined.aborted)throw cancelled();
        const scoped=api.scope(combined);
        if(initial&&state.data.cursor===undefined){
          const snapshot=await scoped.history(classId);
          if(!active()||combined.aborted)throw cancelled();
          update({...state,phase:'READY',data:applyChatSnapshot(state.data,snapshot),notice:'Conversación actualizada.'});
        }else{
          for(let page=0;page<10;page++){
            if(state.data.cursor===undefined)throw cancelled();
            const changes=await scoped.changes(classId,state.data.cursor);
            if(!active()||combined.aborted)throw cancelled();
            update({...state,phase:'READY',data:applyChatChanges(state.data,changes)});
            if(!changes.hasMore)break;
          }
        }
      }catch(error){if(!combined.aborted&&active()&&denied(error))deny();throw error;}
      finally{if(syncAbort===abort)syncAbort=undefined;}
    },
    draft(text:string){if(active()&&!state.busy&&state.delivery!=='UNCERTAIN')update({...state,draft:text,delivery:'IDLE',notice:'',retryAt:state.retryAt});},
    async refresh(older=false){
      if(!active()||state.busy||state.delivery==='UNCERTAIN')return;
      syncAbort?.abort();
      update({...state,busy:true,notice:'Consultando chat…'});
      try{
        const data=await execute(async scoped=>{
          if(older){if(!state.data.hasOlder||!state.data.nextBeforeSeq)return state.data;return applyChatSnapshot(state.data,await scoped.history(classId,state.data.nextBeforeSeq),true);}
          if(state.data.cursor===undefined||state.phase==='ERROR')return applyChatSnapshot(state.data,await scoped.history(classId));
          try{
            let data=state.data;
            for(let page=0;page<10;page++){
              const changes=await scoped.changes(classId,data.cursor!);data=applyChatChanges(data,changes);
              if(!changes.hasMore)return data;
            }
            return data;
          }
          catch(e){if(e instanceof ApiFailure&&e.code==='CHAT_SYNC_REQUIRED')return applyChatSnapshot(state.data,await scoped.history(classId));throw e;}
        });
        if(active())update({...state,busy:false,phase:'READY',data:{...data,messages:mergeChatMessages(state.data.messages,data.messages),restrictions:mergeChatRestrictions(state.data.restrictions,data.restrictions)},notice:data.hasMoreChanges?'Quedan cambios por consultar. Pulsa Actualizar chat para continuar.':'Conversación actualizada.'});
      }catch(e){if(!active())return;if(denied(e))deny();else update({...state,busy:false,phase:'ERROR',notice:'No se pudo actualizar el chat. Vuelve a consultar.'});}
    },
    async send(){
      if(!active()||state.busy||state.phase!=='READY'||state.delivery==='UNCERTAIN'||state.data.session?.state!=='LIVE'
        ||state.data.ownRestriction?.muted)return;
      if(Date.now()<(state.retryAt??0)){update({...state,notice:'Espera '+Math.ceil((state.retryAt!-Date.now())/1000)+' segundos antes de enviar.'});return;}
      const text=state.draft.trim();if(!text||[...text].length>1000||/[\0\p{Surrogate}]/u.test(text)){update({...state,delivery:'REJECTED',notice:'Escribe entre 1 y 1000 caracteres válidos.'});return;}
      await write(options.commandId?.()??crypto.randomUUID(),text);
    },
    async recover(){
      if(!active()||state.busy||state.delivery!=='UNCERTAIN'||!state.commandId)return;
      update({...state,busy:true,notice:'Consultando el resultado del envío…'});
      try{const result=await execute(scoped=>scoped.command(state.commandId!));if(!active())return;
        if(result.result==='APPLIED')confirmed(result.response);
        else update({...state,busy:false,canRetry:true,notice:'El envío aún no figura confirmado. Puedes consultar otra vez o reintentar manualmente la misma intención.'});
      }catch(e){if(!active())return;if(denied(e))deny();else update({...state,busy:false,canRetry:false,notice:'No se pudo consultar el envío. Conserva la misma intención y vuelve a consultar.'});}
    },
    async retry(){if(active()&&!state.busy&&state.delivery==='UNCERTAIN'&&state.canRetry&&state.commandId&&state.sentText)await write(state.commandId,state.sentText);},
    dispose,
  };
}
export type ChatController=ReturnType<typeof createChatController>;
export function ChatView({controller,forceReadOnly=false,moderation,rememberFocus}:{readonly controller:ChatController;readonly forceReadOnly?:boolean;readonly moderation?:ModerationController;readonly rememberFocus?:(node:HTMLElement)=>void}) {
  const state=useSyncExternalStore(controller.subscribe,controller.snapshot,controller.snapshot),list=useRef<HTMLOListElement>(null),nearBottom=useRef(true),anchor=useRef<{height:number;top:number}|null>(null);
  useEffect(()=>{const node=list.current;if(!node)return;if(anchor.current){node.scrollTop=anchor.current.top+node.scrollHeight-anchor.current.height;anchor.current=null;node.focus({preventScroll:true});}else if(nearBottom.current)node.scrollTop=node.scrollHeight;},[state.data.messages]);
  const uncertain=state.delivery==='UNCERTAIN',readonly=forceReadOnly||state.data.session?.state==='FINISHED',muted=state.data.ownRestriction?.muted;
  const disabled=state.phase!=='READY'||state.busy||uncertain||readonly||!!muted;
  return <section className="class-chat" aria-label="Chat de la clase"><h2>Chat de la clase</h2>
    <p id="chat-notice" role="status" aria-live="polite">{state.phase==='LOADING'?'Consultando chat…':state.notice}</p>
    {state.phase!=='DENIED'&&state.phase!=='DISPOSED'&&<button type="button" disabled={state.busy||uncertain} onClick={()=>void controller.refresh()}>Actualizar chat</button>}
    {state.phase==='READY'&&<><p>Los mensajes se muestran después de su confirmación.</p>
      {state.data.hasOlder&&<button type="button" disabled={state.busy||uncertain} onClick={()=>{const node=list.current;if(node)anchor.current={height:node.scrollHeight,top:node.scrollTop};void controller.refresh(true);}}>Cargar mensajes anteriores</button>}
      {!state.data.messages.length&&<p>No hay mensajes todavía.</p>}
      <ol ref={list} className="chat-messages" tabIndex={0} aria-label="Mensajes confirmados" onScroll={e=>{const n=e.currentTarget;nearBottom.current=n.scrollHeight-n.scrollTop-n.clientHeight<40;}}>
        {state.data.messages.map(m=><li key={m.id} data-message-id={m.id}><p><strong>{m.author.name}</strong> · {({ADMIN:'Administrador',TEACHER:'Docente',STUDENT:'Alumno'} as const)[m.author.role]} · <time dateTime={m.acceptedAt}>{new Date(m.acceptedAt).toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit'})}</time></p><p className="chat-text">{m.hidden?'Mensaje ocultado.':m.text}</p>{moderation&&<ModerationActions controller={moderation} message={m} rememberFocus={rememberFocus}/>}</li>)}
      </ol></>}
    {readonly&&<p>Historial de solo lectura mientras conserves el acceso.</p>}
    {muted&&<p>Estás silenciado en esta clase. Puedes consultar el historial.</p>}
    {state.phase!=='DENIED'&&state.phase!=='DISPOSED'&&<form onSubmit={e=>{e.preventDefault();void controller.send();}}><label htmlFor="class-chat-message">Mensaje</label>
      <textarea id="class-chat-message" rows={3} value={state.draft} disabled={disabled} aria-invalid={state.delivery==='REJECTED'} aria-describedby="chat-message-help chat-delivery chat-notice" onChange={e=>controller.draft(e.target.value)}/>
      <p id="chat-message-help">{[...state.draft.trim()].length}/1000 caracteres. El borrador todavía no se ha enviado.</p>
      <p id="chat-delivery" role="status">{({IDLE:'Borrador local.',PENDING:'Pendiente de confirmación.',CONFIRMED:'Envío confirmado.',UNCERTAIN:'Resultado incierto.',REJECTED:'Envío rechazado.'} as const)[state.delivery]}</p>
      <button type="submit" disabled={disabled||!state.draft.trim()||[...state.draft.trim()].length>1000}>Enviar mensaje</button>
    </form>}
    {uncertain&&<><button type="button" disabled={state.busy} onClick={()=>void controller.recover()}>Consultar envío</button>{state.canRetry&&<button type="button" disabled={state.busy} onClick={()=>void controller.retry()}>Reintentar el mismo envío</button>}</>}
  </section>;
}
export function Chat({api,classId,onDenied,state}:{readonly api:ChatApi;readonly classId:string;readonly onDenied?:()=>void;readonly state?:string}) {
  const denied=useRef(onDenied);useEffect(()=>{denied.current=onDenied;},[onDenied]);
  const lastFocus=useRef<HTMLElement|null>(null),fallback=useRef<HTMLDivElement>(null);
  const controller=useMemo(()=>createChatController(api,classId,{onDenied:()=>denied.current?.()}),[api,classId]);
  const moderation=useMemo(()=>createModerationController(api.moderation,{classId,manager:api.audience==='MANAGER',state:'LIVE',messages:[],restrictions:[],ownRestriction:null,
    restoreFocus:()=>requestAnimationFrame(()=>{if(api.generationSignal?.aborted||!fallback.current?.isConnected)return;const node=lastFocus.current;
      (node?.isConnected&&!node.hasAttribute('disabled')?node:fallback.current)?.focus({preventScroll:true});}),
    onConfirmed:result=>controller.applyModeration(result),onDenied:()=>controller.invalidate()}),[api,classId,controller]);
  useEffect(()=>{const sync=()=>{const s=controller.snapshot();if(s.phase==='DENIED')moderation.invalidate();else if(s.phase==='DISPOSED')moderation.dispose();
    else moderation.update({messages:s.data.messages,restrictions:s.data.restrictions,ownRestriction:s.data.ownRestriction,state:state==='FINISHED'||s.data.session?.state==='FINISHED'?'FINISHED':'LIVE'});};sync();return controller.subscribe(sync);},[controller,moderation,state]);
  const connection=useMemo(()=>createChatConnection({api,classId,signal:api.generationSignal,snapshot:signal=>controller.synchronize(signal,true),
    delta:signal=>controller.synchronize(signal),onDenied:()=>controller.invalidate()}),[api,classId,controller]);
  const status=useSyncExternalStore(connection.subscribe,connection.snapshot,connection.snapshot);
  useEffect(()=>{connection.start();return()=>{connection.dispose();controller.dispose();moderation.dispose();};},[connection,controller,moderation]);
  useEffect(()=>{if(state==='FINISHED')void controller.refresh();},[controller,state]);
  return <><p role="status" aria-live="polite">{({CONNECTING:'Conectando avisos del chat…',CONNECTED:'Chat conectado. Las actualizaciones se consultan automáticamente.',
    DEGRADED:'Sin avisos en tiempo real. El chat consulta cambios por HTTP mientras esta página esté visible.',STOPPED:'Conexión del chat detenida.'} as const)[status]}</p>
    <div ref={fallback} role="group" aria-label="Conversación y moderación" tabIndex={-1}><ChatView controller={controller} forceReadOnly={state==='FINISHED'} moderation={moderation} rememberFocus={node=>{lastFocus.current=node;}}/>
      <ModerationView controller={moderation} inline/></div></>;
}
