import type { ClassSocketLease } from '../application/ports.js';
import type { SessionActor } from '../../authorization/public/session.js';
import { ClassError } from '../public/errors.js';

export interface ClassSocketLimits { readonly socketLimit:number;readonly actorSocketLimit:number;readonly sweepMs:number }
export const CLASS_SOCKET_LIMITS:ClassSocketLimits=Object.freeze({socketLimit:3000,actorSocketLimit:4,sweepMs:5000});
/** Máximo de sockets revalidados en una misma transacción de aula. */
export const CLASS_REVALIDATION_BATCH=64;
type Entry={actor:SessionActor;classId:string;released:boolean;close?:()=>void;check?:Promise<void>};
type Waiter={entry:Entry;resolve():void;reject(error:unknown):void};
/** Process-local reservations include unfinished admissions. No PG connection
 * belongs to a socket. Only short current-authority operations use the pool.
 * Cada entrega sigue precedida por la revalidación de su socket: las pedidas en el
 * mismo turno del bucle para una misma aula (aviso a todos sus miembros o barrido)
 * se resuelven en una sola transacción de aula, con un resultado por socket. Si esa
 * transacción falla, cada socket cae al camino individual (falla cerrado por socket). */
export function createClassSocketLifecycle(ports:{authenticate(request:{headers:{cookie?:string}}):Promise<SessionActor|null>;
  authorize(actor:SessionActor,classId:string):Promise<bigint>;
  authorizeMany(classId:string,actors:readonly SessionActor[]):Promise<readonly boolean[]>;
  consume(ticket:string,actor:SessionActor,classId:string,at:bigint):boolean},limits=CLASS_SOCKET_LIMITS){
  const entries=new Set<Entry>(),actors=new Map<string,number>(),pending=new Set<Promise<unknown>>();
  const queued=new Map<string,Waiter[]>();
  let closing=false,transports=0,sweeping:Promise<void>|undefined,shutdown:Promise<void>|undefined,flushScheduled=false;
  function track<T>(work:()=>Promise<T>):Promise<T>{
    const operation=Promise.resolve().then(work);pending.add(operation);
    void operation.then(()=>pending.delete(operation),()=>pending.delete(operation));return operation;
  }
  function release(entry:Entry){if(entry.released)return;entry.released=true;entries.delete(entry);
    const n=(actors.get(entry.actor.userId)??1)-1;if(n)actors.set(entry.actor.userId,n);else actors.delete(entry.actor.userId);
  }
  function retire(entry:Entry){release(entry);entry.close?.();}
  function settle(waiter:Waiter,ok:boolean,failure?:unknown){
    if(ok&&!closing&&!waiter.entry.released){waiter.resolve();return;}
    retire(waiter.entry);waiter.reject(failure??new ClassError('AUTH_REQUIRED'));
  }
  async function authorizeBatch(classId:string,waiters:readonly Waiter[]){
    if(closing){for(const waiter of waiters)settle(waiter,false);return;}
    let results:readonly boolean[]|undefined;
    try{results=await ports.authorizeMany(classId,waiters.map(w=>w.entry.actor));
      if(results.length!==waiters.length)results=undefined;}
    catch{results=undefined;}
    if(results){waiters.forEach((waiter,i)=>settle(waiter,results![i]));return;}
    // Lote fallido (p. ej. espera de bloqueo agotada): no se cierra el aula entera.
    // Cada socket se revalida con la autorización individual; solo cae el que falle.
    await Promise.all(waiters.map(async waiter=>{
      if(closing||waiter.entry.released){settle(waiter,false);return;}
      try{await ports.authorize(waiter.entry.actor,classId);settle(waiter,true);}
      catch(error){settle(waiter,false,error);}
    }));
  }
  function flush(){
    flushScheduled=false;
    const batches=[...queued.entries()];queued.clear();
    for(const [classId,waiters] of batches)for(let i=0;i<waiters.length;i+=CLASS_REVALIDATION_BATCH)
      void track(()=>authorizeBatch(classId,waiters.slice(i,i+CLASS_REVALIDATION_BATCH)));
  }
  function check(entry:Entry):Promise<void>{
    if(closing||entry.released)return Promise.reject(new ClassError('AUTH_REQUIRED'));
    if(entry.check)return entry.check;
    const operation=new Promise<void>((resolve,reject)=>{
      const list=queued.get(entry.classId)??[];list.push({entry,resolve,reject});queued.set(entry.classId,list);
      if(!flushScheduled){flushScheduled=true;setImmediate(flush);}
    });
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
    // A single sweep: one class batch at a time, never one timer job per socket.
    const byClass=new Map<string,Entry[]>();
    for(const entry of entries){const list=byClass.get(entry.classId)??[];list.push(entry);byClass.set(entry.classId,list);}
    for(const list of byClass.values()){if(closing)return;await Promise.allSettled(list.map(entry=>check(entry)));}
  }
  let timer:ReturnType<typeof setInterval>|undefined;
  function stopAdmission(){if(closing)return;closing=true;clearInterval(timer);for(const entry of [...entries])retire(entry);}
  return Object.freeze({admission,
    start(){if(closing||timer)return;timer=setInterval(()=>{if(closing||sweeping)return;sweeping=sweep().finally(()=>{sweeping=undefined;});},limits.sweepMs);timer.unref();},
    stopAdmission,
    close(){if(shutdown)return shutdown;stopAdmission();shutdown=(async()=>{
      await sweeping;
      // Revalidaciones aún en cola: se resuelven (denegadas, closing) sin consultar.
      if(flushScheduled)flush();
      while(pending.size)await Promise.allSettled([...pending]);
    })();return shutdown;},
  });
}
