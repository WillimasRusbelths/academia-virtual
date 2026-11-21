import {useEffect,useId,useRef,useSyncExternalStore} from 'react';
import {ApiFailure} from '../../shared/api-client';
import type {ChatMessage,ChatRestriction,ModerationApi,ModerationLookup,ModerationResult} from './chat-api';
import {mergeChatMessages,mergeChatRestrictions} from './chat-state';

type Operation='HIDE'|'MUTE'|'UNMUTE';
interface Intent {readonly operation:Operation;readonly messageId?:string;readonly studentId?:string}
interface Options {
  readonly classId:string;readonly role?:'STUDENT'|'TEACHER'|'ADMIN';readonly manager?:boolean;readonly state:'LIVE'|'FINISHED';
  readonly messages:readonly ChatMessage[];readonly restrictions:readonly ChatRestriction[];readonly ownRestriction:ChatRestriction|null;
  readonly commandId?:()=>string;readonly restoreFocus:()=>void;readonly onConfirmed?:(result:ModerationResult)=>void;readonly onDenied?:()=>void;
}
interface Port {readonly generationSignal?:AbortSignal;scope?(signal:AbortSignal):Port;hide:ModerationApi['hide'];mute:ModerationApi['mute'];unmute:ModerationApi['unmute'];command:(id:string)=>Promise<ModerationLookup>}
interface State {readonly phase:'READY'|'CONFIRMING'|'PENDING'|'CONFIRMED'|'UNCERTAIN'|'RETRY_READY'|'CONFLICT'|'DENIED'|'DISPOSED';readonly intent?:Intent;
  readonly messages:readonly ChatMessage[];readonly restrictions:readonly ChatRestriction[];readonly ownRestriction:ChatRestriction|null;readonly classState:'LIVE'|'FINISHED';readonly manager:boolean;readonly notice:string}
export function createModerationController(api:Port,options:Options) {
  let state:State=Object.freeze({phase:'READY',messages:options.messages,restrictions:options.restrictions,ownRestriction:options.ownRestriction,
    classState:options.state,manager:options.manager??(options.role==='TEACHER'||options.role==='ADMIN'),notice:''});
  let choiceRevision='0';
  let disposed=false,request:AbortController|undefined,intention:{readonly commandId:string;readonly expectedRevision:string;readonly intent:Intent}|undefined;
  const listeners=new Set<()=>void>(),active=()=>!disposed&&state.phase!=='DENIED';
  const update=(change:Partial<State>)=>{if(disposed)return;state=Object.freeze({...state,...change});for(const f of listeners)f();};
  const clear=(phase:'DENIED'|'DISPOSED')=>{request?.abort();intention=undefined;state=Object.freeze({...state,phase,messages:[],restrictions:[],ownRestriction:null,intent:undefined,notice:phase==='DENIED'?'La moderación ya no está disponible.':''});for(const f of listeners)f();};
  const dispose=()=>{if(disposed)return;api.generationSignal?.removeEventListener('abort',dispose);clear('DISPOSED');disposed=true;listeners.clear();};
  const deny=()=>{if(!active())return;clear('DENIED');options.onDenied?.();};
  const idle=()=>active()&&['READY','CONFIRMED','CONFLICT'].includes(state.phase);
  function allowed(intent:Intent) {
    if(!state.manager)return false;
    if(intent.operation==='HIDE')return state.messages.some(m=>m.id===intent.messageId&&!m.hidden);
    return state.classState==='LIVE'&&state.messages.some(m=>m.author.id===intent.studentId&&m.author.role==='STUDENT');
  }
  async function execute<T>(work:(port:Port)=>Promise<T>):Promise<T> {
    const abort=new AbortController();request=abort;let reject!:(e:unknown)=>void;
    const stopped=new Promise<never>((_,r)=>{reject=r;}),stop=()=>reject(new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','Resultado no confirmado.'));
    abort.signal.addEventListener('abort',stop,{once:true});const timer=setTimeout(()=>abort.abort(),15000);
    try{return await Promise.race([work(api.scope?.(abort.signal)??api),stopped]);}
    finally{clearTimeout(timer);abort.signal.removeEventListener('abort',stop);if(request===abort)request=undefined;}
  }
  function confirmed(result:ModerationResult) {
    if(!intention||result.command.id!==intention.commandId)throw new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','Resultado no confirmado.');
    const resource=result.resource,target=intention.intent;
    if(target.operation==='HIDE'?!('id'in resource)||resource.id!==target.messageId||!resource.hidden:!('studentId'in resource)||resource.studentId!==target.studentId)
      throw new ApiFailure(503,'TEMPORARILY_UNAVAILABLE','Resultado no confirmado.');
    update({phase:'CONFIRMED',intent:undefined,messages:'id'in resource?mergeChatMessages(state.messages,[resource]):state.messages,
      restrictions:'studentId'in resource?mergeChatRestrictions(state.restrictions,[resource]):state.restrictions,notice:'Moderación confirmada.'});
    intention=undefined;options.onConfirmed?.(result);if(active())options.restoreFocus();
  }
  function failure(e:unknown) {
    if(!active())return;
    if(e instanceof ApiFailure&&[401,403,404].includes(e.status)){deny();return;}
    if(e instanceof ApiFailure&&[400,409,413,415,429].includes(e.status)){
      intention=undefined;update({phase:'CONFLICT',intent:undefined,notice:'La acción no se aplicó. Consulta el estado actual y confirma una nueva intención.'});return;
    }
    update({phase:'UNCERTAIN',notice:'No se pudo confirmar la acción. Consulta el resultado antes de reintentar.'});
  }
  async function write() {
    if(!intention||!active())return;const captured=intention;update({phase:'PENDING',notice:'Moderación pendiente de confirmación.'});
    try{const result=await execute(port=>captured.intent.operation==='HIDE'?port.hide(options.classId,captured.intent.messageId!,{commandId:captured.commandId})
      :port[captured.intent.operation==='MUTE'?'mute':'unmute'](options.classId,captured.intent.studentId!,{commandId:captured.commandId,expectedRevision:captured.expectedRevision}));if(active())confirmed(result);}
    catch(e){failure(e);}
  }
  api.generationSignal?.addEventListener('abort',dispose,{once:true});if(api.generationSignal?.aborted)dispose();
  return {
    snapshot:()=>state,subscribe(f:()=>void){listeners.add(f);return()=>{listeners.delete(f);};},dispose,invalidate:deny,
    update(value:Pick<Options,'messages'|'restrictions'|'ownRestriction'|'state'>){if(!active())return;update({messages:mergeChatMessages(state.messages,value.messages),
      restrictions:mergeChatRestrictions(state.restrictions,value.restrictions),ownRestriction:value.ownRestriction,classState:value.state});},
    choose(intent:Intent){if(!idle()||!allowed(intent))return;intention=undefined;choiceRevision=state.restrictions.find(r=>r.studentId===intent.studentId)?.revision??'0';update({phase:'CONFIRMING',intent:Object.freeze({...intent}),notice:''});},
    cancel(){if(!active()||!['CONFIRMING','CONFLICT'].includes(state.phase))return;intention=undefined;update({phase:'READY',intent:undefined,notice:''});options.restoreFocus();},
    async confirm(){if(!active()||state.phase!=='CONFIRMING'||!state.intent)return;
      if(!allowed(state.intent)){update({phase:'CONFLICT',intent:undefined,notice:'La conversación cambió. Consulta su estado actual.'});return;}
      intention=Object.freeze({commandId:(options.commandId??(()=>crypto.randomUUID()))(),intent:state.intent,
        expectedRevision:choiceRevision});await write();},
    async recover(){if(!active()||!['UNCERTAIN','RETRY_READY'].includes(state.phase)||!intention)return;const id=intention.commandId;update({phase:'PENDING',notice:'Consultando resultado…'});
      try{const value=await execute(port=>port.command(id));if(!active())return;if(value.result==='APPLIED')confirmed(value.response);
        else update({phase:'RETRY_READY',notice:'La intención aún no figura confirmada. Puedes consultar otra vez o reintentar la misma intención.'});}catch(e){failure(e);}},
    async retry(){if(active()&&state.phase==='RETRY_READY')await write();},
  };
}
export type ModerationController=ReturnType<typeof createModerationController>;
export function ModerationActions({controller,message,rememberFocus}:{readonly controller:ModerationController;readonly message:ChatMessage;readonly rememberFocus?:(node:HTMLElement)=>void}) {
  const state=useSyncExternalStore(controller.subscribe,controller.snapshot,controller.snapshot);
  if(!state.manager||['DENIED','DISPOSED'].includes(state.phase))return null;
  const disabled=!['READY','CONFIRMED','CONFLICT'].includes(state.phase),muted=state.restrictions.find(r=>r.studentId===message.author.id)?.muted;
  return <span className="chat-moderation-actions">
    {!message.hidden&&<button type="button" disabled={disabled} aria-label={'Ocultar mensaje de '+message.author.name} onClick={e=>{rememberFocus?.(e.currentTarget);controller.choose({operation:'HIDE',messageId:message.id});}}>Ocultar mensaje</button>}
    {state.classState==='LIVE'&&message.author.role==='STUDENT'&&<button type="button" disabled={disabled} aria-label={(muted?'Rehabilitar a ':'Silenciar a ')+message.author.name} onClick={e=>{rememberFocus?.(e.currentTarget);controller.choose({operation:muted?'UNMUTE':'MUTE',studentId:message.author.id});}}>{muted?'Rehabilitar alumno':'Silenciar alumno'}</button>}
  </span>;
}
export function ModerationView({controller,inline=false}:{readonly controller:ModerationController;readonly inline?:boolean}) {
  const state=useSyncExternalStore(controller.subscribe,controller.snapshot,controller.snapshot),dialog=useRef<HTMLDialogElement>(null),cancel=useRef<HTMLButtonElement>(null),confirm=useRef<HTMLButtonElement>(null),label=useId(),description=useId();
  useEffect(()=>{if(state.phase!=='CONFIRMING')return;const node=dialog.current;if(!node)return;
    if(typeof node.showModal==='function'){if(node.open)node.close();node.showModal();}cancel.current?.focus();return()=>{if(node.open)node.close();};},[state.phase]);
  if(['DENIED','DISPOSED'].includes(state.phase))return <p role="status">{state.notice}</p>;
  const target=state.intent?.operation==='HIDE'?state.messages.find(m=>m.id===state.intent?.messageId)?.author:state.messages.find(m=>m.author.id===state.intent?.studentId)?.author;
  return <section aria-label="Moderación de la clase">
    {!inline&&!state.manager&&state.ownRestriction?.muted&&<p>Estás silenciado en esta clase. Puedes seguir consultando el historial y el video autorizado.</p>}
    {!inline&&state.manager&&state.messages.map(m=><div key={m.id}><span>{m.author.name}: {m.hidden?'Mensaje ocultado.':''}</span><ModerationActions controller={controller} message={m}/></div>)}
    <p role="status" aria-live="polite">{state.notice}</p>
    {state.phase==='CONFIRMING'&&<dialog className="chat-moderation-dialog" open ref={dialog} role="dialog" aria-modal="true" aria-labelledby={label} aria-describedby={description} onCancel={e=>{e.preventDefault();controller.cancel();}}
      onKeyDown={e=>{if(e.key!=='Tab')return;const active=e.currentTarget.ownerDocument.activeElement;
        if(e.shiftKey&&active===cancel.current){e.preventDefault();confirm.current?.focus();}
        else if(!e.shiftKey&&active===confirm.current){e.preventDefault();cancel.current?.focus();}}}>
      <h3 id={label}>{state.intent?.operation==='HIDE'?'Ocultar mensaje':state.intent?.operation==='MUTE'?'Silenciar alumno':'Rehabilitar alumno'}</h3>
      <p id={description}>{target?.name}. {state.intent?.operation==='HIDE'?'La ocultación es irreversible. El texto dejará de mostrarse a todos los participantes.':'La acción se limita a esta clase y no cambia la cuenta ni la matrícula.'}</p>
      <button type="button" ref={cancel} onClick={()=>controller.cancel()}>Cancelar</button><button type="button" ref={confirm} onClick={()=>void controller.confirm()}>Confirmar moderación</button>
    </dialog>}
    {['UNCERTAIN','RETRY_READY'].includes(state.phase)&&<button type="button" onClick={()=>void controller.recover()}>Consultar moderación pendiente</button>}
    {state.phase==='RETRY_READY'&&<button type="button" onClick={()=>void controller.retry()}>Reintentar la misma moderación</button>}
    {state.phase==='CONFLICT'&&<button type="button" onClick={()=>controller.cancel()}>Volver a la conversación</button>}
  </section>;
}
