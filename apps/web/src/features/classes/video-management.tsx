import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { ApiFailure } from '../../shared/api-client';
import type { ClassVideoApi, VideoInput, VideoReference, VideoResult } from './api';
import { VideoPlayer, videoWarning } from './video-player';

interface State {
  readonly phase:'LOADING'|'READY'|'BUSY'|'UNCERTAIN'|'RETRY_READY'|'CONFLICT'|'ERROR'|'DENIED'|'DISPOSED';
  readonly reference:VideoReference|null;readonly draft:string;readonly comparison:VideoReference|null;readonly notice:string;
}
export function createVideoManagementController(api:ClassVideoApi,classId:string,commandId=()=>crypto.randomUUID()) {
  const abort=new AbortController(),listeners=new Set<()=>void>();
  const scoped=()=>api.scope(AbortSignal.any([abort.signal,AbortSignal.timeout(15000)]));
  let state:State=Object.freeze({phase:'LOADING',reference:null,draft:'',comparison:null,notice:''}),disposed=false,intent:VideoInput|null=null;
  const update=(next:Partial<State>)=>{if(disposed||state.phase==='DENIED'&&next.phase!=='DISPOSED')return;state=Object.freeze({...state,...next});for(const l of listeners)l();};
  function failure(error:unknown,writing=false) {
    if(disposed)return;
    if(error instanceof ApiFailure&&[401,403,404].includes(error.status)){intent=null;update({phase:'DENIED',reference:null,draft:'',comparison:null,notice:'El acceso a esta configuración ya no está disponible.'});abort.abort();}
    else if(error instanceof ApiFailure&&error.status===409)update({phase:'CONFLICT',comparison:null,notice:'La configuración cambió o la clase ya no admite cambios. Consulta y compara antes de continuar.'});
    else if(writing)update({phase:'UNCERTAIN',notice:'No se pudo confirmar el cambio. Consulta el comando antes de reintentar.'});
    else update({phase:intent?'UNCERTAIN':'ERROR',notice:'No se pudo consultar la configuración. Vuelve a consultar.'});
  }
  function accept(result:VideoResult) {
    if(disposed)return;
    if(!intent||result.resource.classId!==classId||result.command.id!==intent.commandId)throw new Error('invalid result');
    intent=null;update({phase:'READY',reference:result.resource,draft:result.resource.videoId??'',comparison:null,notice:result.command.result==='NO_CHANGE'?'Configuración confirmada, sin cambios.':'Configuración de video guardada.'});
  }
  async function send() {
    if(disposed||!intent)return;update({phase:'BUSY',notice:''});
    try{accept(await scoped().setReference(classId,intent));}catch(e){
      if(e instanceof ApiFailure&&[400,415,429].includes(e.status)){intent=null;update({phase:'READY',notice:e.status===429?'Espera antes de volver a guardar.':'Revisa el ID: debe contener exactamente 11 caracteres ASCII.'});}
      else failure(e,true);
    }
  }
  const controller={
    snapshot:()=>state,subscribe(l:()=>void){listeners.add(l);return()=>{listeners.delete(l);};},
    deny(){failure(new ApiFailure(404,'NOT_FOUND',''));},
    async load(){if(disposed||intent||state.phase==='DENIED')return;update({phase:'LOADING',reference:null});
      try{const reference=await scoped().reference(classId);update({phase:'READY',reference,draft:reference.videoId??'',notice:''});}catch(e){failure(e);}},
    draft(value:string){if(!disposed&&state.phase==='READY')update({draft:value,notice:''});},
    async save(){if(disposed||state.phase!=='READY'||!state.reference)return;
      if(state.draft!==''&&(state.draft.length!==11||!/^[A-Za-z0-9_-]{11}$/.test(state.draft))){update({notice:'Usa solo el ID de 11 caracteres; no pegues una URL ni código HTML.'});return;}
      intent=Object.freeze({commandId:commandId(),expectedRevision:state.reference.revision,videoId:state.draft===''?null:state.draft});await send();},
    async recover(){if(disposed||state.phase!=='UNCERTAIN'||!intent)return;update({phase:'BUSY'});
      try{const r=await scoped().command(classId,intent.commandId);if(r.result==='APPLIED')accept(r.response);else update({phase:'RETRY_READY',notice:'Comando no confirmado. Puedes reintentar manualmente la misma intención.'});}catch(e){failure(e);}},
    async retry(){if(state.phase==='RETRY_READY')await send();},
    async compare(){if(disposed||state.phase!=='CONFLICT')return;
      try{const comparison=await scoped().reference(classId);update({comparison});}catch(e){failure(e);}},
    adopt(){if(disposed||state.phase!=='CONFLICT'||!state.comparison)return;intent=null;update({phase:'READY',reference:state.comparison,comparison:null,notice:'Revisión actual adoptada. Revisa tu borrador antes de guardar.'});},
    dispose(){if(disposed)return;intent=null;update({phase:'DISPOSED',reference:null,draft:'',comparison:null});disposed=true;abort.abort();listeners.clear();},
  };
  return controller;
}
export function VideoManagement({api,classId,editable,live}:{readonly api:ClassVideoApi;readonly classId:string;readonly editable:boolean;readonly live:boolean}) {
  const controller=useMemo(()=>createVideoManagementController(api,classId),[api,classId]);
  const s=useSyncExternalStore(controller.subscribe,controller.snapshot,controller.snapshot);
  useEffect(()=>{void controller.load();return()=>controller.dispose();},[controller]);
  if(s.phase==='DISPOSED')return null;
  return <section aria-label="Configuración de video"><h2>Video de prueba</h2><p>{videoWarning}</p>
    {s.notice&&<p role={['ERROR','DENIED','UNCERTAIN','CONFLICT'].includes(s.phase)?'alert':'status'}>{s.notice}</p>}
    {['LOADING','BUSY'].includes(s.phase)&&<p role="status">Consultando configuración de video…</p>}
    {s.reference&&<><p>Revisión del video: {s.reference.revision}.</p><form onSubmit={e=>{e.preventDefault();void controller.save();}}>
      <fieldset disabled={!editable||s.phase!=='READY'}><legend>Referencia de YouTube</legend>
        <label htmlFor="class-video-id">ID de video</label><input id="class-video-id" value={s.draft} onChange={e=>controller.draft(e.target.value)} aria-describedby="class-video-help" autoComplete="off"/>
        <p id="class-video-help">Exactamente 11 caracteres: letras, números, guion o guion bajo. Deja vacío para retirar la referencia. Usa contenido y cuenta autorizados.</p>
        <button type="submit">Guardar referencia de video</button>
      </fieldset></form>{!editable&&<p>La clase conserva su referencia histórica; no admite cambios de video.</p>}</>}
    {s.phase==='ERROR'&&<button type="button" onClick={()=>void controller.load()}>Consultar configuración de video</button>}
    {s.phase==='UNCERTAIN'&&<button type="button" onClick={()=>void controller.recover()}>Consultar comando de video pendiente</button>}
    {s.phase==='RETRY_READY'&&<button type="button" onClick={()=>void controller.retry()}>Reintentar la misma referencia</button>}
    {s.phase==='CONFLICT'&&<><button type="button" onClick={()=>void controller.compare()}>Comparar referencia actual</button>{s.comparison&&<><p>Servidor: {s.comparison.videoId??'Sin video'}, revisión {s.comparison.revision}. Borrador: {s.draft||'Sin video'}.</p><button type="button" onClick={()=>controller.adopt()}>Adoptar revisión del video y conservar borrador</button></>}</>}
    {live&&!['DENIED','DISPOSED','LOADING'].includes(s.phase)&&<VideoPlayer key={s.reference?.revision??'none'} api={api} classId={classId} onDenied={controller.deny}/>}
  </section>;
}
