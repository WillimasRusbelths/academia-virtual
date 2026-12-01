import type { ClassSocketLease } from '../application/ports.js';
import type { SessionActor } from '../../authorization/public/session.js';
import { ClassError } from '../public/errors.js';

export interface ClassSocketLimits { readonly socketLimit:number;readonly actorSocketLimit:number;readonly sweepMs:number }
export const CLASS_SOCKET_LIMITS:ClassSocketLimits=Object.freeze({socketLimit:3000,actorSocketLimit:4,sweepMs:5000});
type Entry={actor:SessionActor;classId:string;released:boolean;close?:()=>void;check?:Promise<void>};
/** Process-local reservations include unfinished admissions. No PG connection
 * belongs to a socket. Only short current-authority operations use the pool. */
export function createClassSocketLifecycle(ports:{authenticate(request:{headers:{cookie?:string}}):Promise<SessionActor|null>;
  authorize(actor:SessionActor,classId:string):Promise<bigint>;
  consume(ticket:string,actor:SessionActor,classId:string,at:bigint):boolean},limits=CLASS_SOCKET_LIMITS){
  const entries=new Set<Entry>(),actors=new Map<string,number>(),pending=new Set<Promise<unknown>>();
  let closing=false,transports=0,sweeping:Promise<void>|undefined,shutdown:Promise<void>|undefined;
  function track<T>(work:()=>Promise<T>):Promise<T>{
    const operation=Promise.resolve().then(work);pending.add(operation);
    void operation.then(()=>pending.delete(operation),()=>pending.delete(operation));return operation;
  }
  function release(entry:Entry){if(entry.released)return;entry.released=true;entries.delete(entry);
    const n=(actors.get(entry.actor.userId)??1)-1;if(n)actors.set(entry.actor.userId,n);else actors.delete(entry.actor.userId);
  }
  function retire(entry:Entry){release(entry);entry.close?.();}
  function check(entry:Entry):Promise<void>{
    if(closing||entry.released)return Promise.reject(new ClassError('AUTH_REQUIRED'));
    if(entry.check)return entry.check;
    const operation=track(async()=>{try{await ports.authorize(entry.actor,entry.classId);
      if(closing||entry.released)throw new ClassError('AUTH_REQUIRED');
    }catch(error){retire(entry);throw error;}});
    entry.check=operation;
    void operation.then(()=>{if(entry.check===operation)entry.check=undefined;},()=>{if(entry.check===operation)entry.check=undefined;});return operation;
  }
  const admission={
    reserveUpgrade(){
      if(closing||transports>=limits.socketLimit)throw new ClassError('RATE_LIMITED');transports++;
      let released=false;return()=>{if(!released){released=true;transports--;}};
    },
    authenticate(request:{headers:{cookie?:string}}){if(closing)return Promise.reject(new ClassError('AUTH_REQUIRED'));return track(()=>ports.authenticate(request));},
    async open(actor:SessionActor,classId:string,ticket:string):Promise<ClassSocketLease>{
      if(closing)throw new ClassError('AUTH_REQUIRED');
      if(entries.size>=limits.socketLimit||(actors.get(actor.userId)??0)>=limits.actorSocketLimit)throw new ClassError('RATE_LIMITED');
      const entry:Entry={actor,classId,released:false};entries.add(entry);actors.set(actor.userId,(actors.get(actor.userId)??0)+1);
      try{
        const at=await track(()=>ports.authorize(actor,classId));
        if(closing||entry.released)throw new ClassError('AUTH_REQUIRED');
        if(!ports.consume(ticket,actor,classId,at))throw new ClassError('NOT_FOUND');
        return Object.freeze({revalidate:()=>check(entry),release:()=>release(entry),
          bindClose(close:()=>void){entry.close=close;if(closing||entry.released)close();}});
      }catch(error){release(entry);throw error;}
    },
  };
  async function sweep(){
    if(closing)return;
    // A single sweep, bounded batches; never queue one timer job per socket.
    const list=[...entries];for(let i=0;i<list.length&&!closing;i+=8)
      await Promise.allSettled(list.slice(i,i+8).map(entry=>check(entry)));
  }
  let timer:ReturnType<typeof setInterval>|undefined;
  function stopAdmission(){if(closing)return;closing=true;clearInterval(timer);for(const entry of [...entries])retire(entry);}
  return Object.freeze({admission,
    start(){if(closing||timer)return;timer=setInterval(()=>{if(closing||sweeping)return;sweeping=sweep().finally(()=>{sweeping=undefined;});},limits.sweepMs);timer.unref();},
    stopAdmission,
    close(){if(shutdown)return shutdown;stopAdmission();shutdown=(async()=>{
      await sweeping;while(pending.size)await Promise.allSettled([...pending]);
    })();return shutdown;},
  });
}
