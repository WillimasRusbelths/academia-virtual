import { Page as ContentPage } from '../../shared/ui/page';
import { useEffect,useMemo,useSyncExternalStore } from 'react';
import { ApiFailure } from '../../shared/api-client';
import type { StudentClassesApi,StudentClass,ClassVideoAccess } from './api';
import { VideoPlayer } from './video-player';
import './management.css';
import {Chat} from './chat';
import type {ChatApi} from './chat-api';

export const studentClassLabels={PREPARED:'Preparada',LIVE:'En curso',FINISHED:'Finalizada'} as const;
export interface StudentReadState<T> {readonly phase:'LOADING'|'READY'|'ERROR'|'DENIED'|'DISPOSED';readonly value?:T}
/** A new read clears protected data immediately. Late completions cannot revive it. */
export function createStudentReadController<T>(api:StudentClassesApi,read:(scoped:StudentClassesApi,page:number)=>Promise<T>) {
  let state:StudentReadState<T>=Object.freeze({phase:'LOADING'}),epoch=0,pageNumber=1,request:AbortController|undefined;
  const listeners=new Set<()=>void>();
  const update=(next:StudentReadState<T>)=>{state=Object.freeze(next);for(const listener of listeners)listener();};
  return {
    snapshot:()=>state,subscribe(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener);};},
    async load(page=pageNumber) {
      if(state.phase==='DISPOSED'||state.phase==='DENIED')return;
      pageNumber=page;const current=++epoch;request?.abort();request=new AbortController();update({phase:'LOADING'});
      try {const value=await read(api.scope(request.signal),page);if(current===epoch)update({phase:'READY',value});}
      catch(error) {if(current===epoch){request.abort();update({phase:error instanceof ApiFailure&&[401,403,404].includes(error.status)?'DENIED':'ERROR'});}}
    },
    deny(){if(state.phase==='DISPOSED')return;epoch++;request?.abort();update({phase:'DENIED'});},
    dispose(){epoch++;request?.abort();update({phase:'DISPOSED'});listeners.clear();},
  };
}
export const createClassroomController=(api:StudentClassesApi,classId:string)=>createStudentReadController(api,async scoped=>{
  const session=await scoped.session(classId),video=await scoped.video(classId);return {session,video};
});
export function StudentReadNotice({phase}:{readonly phase:StudentReadState<unknown>['phase']}) {
  if(phase==='LOADING')return <p role="status">Consultando clases…</p>;
  if(phase==='DENIED')return <p role="alert">El recurso ya no está disponible para esta sesión. Comprueba tu acceso desde Inicio.</p>;
  if(phase==='ERROR')return <p role="alert">No se pudieron consultar las clases. Puedes volver a consultar.</p>;
  return null;
}
export function ClassroomContent({session,video,videoStatus=true}:{readonly session:StudentClass;readonly video:ClassVideoAccess;readonly videoStatus?:boolean}) {
  const changed=(session.state==='LIVE')!==(video.status!=='CLASS_NOT_LIVE');
  return <section aria-label="Clase del alumno"><h2>{session.title}</h2>{session.description&&<p>{session.description}</p>}
    <p>Estado: {studentClassLabels[session.state]}.</p>
    {(videoStatus||changed)&&<p role="status">{changed?'El estado de la clase cambió. Vuelve a consultar.':session.state==='PREPARED'?'La clase todavía no ha comenzado.':session.state==='FINISHED'?'La clase ha finalizado. No hay reproducción disponible.':video.status==='CONFIGURED'?'Referencia de video disponible. Comprueba la señal en el reproductor.':'Video aún no habilitado. Estar en curso no confirma una señal de video.'}</p>}
  </section>;
}
export function Classroom({api,classId,chatApi}:{readonly api:StudentClassesApi;readonly classId:string;readonly chatApi?:ChatApi}) {
  const controller=useMemo(()=>createClassroomController(api,classId),[api,classId]);
  const state=useSyncExternalStore(controller.subscribe,controller.snapshot,controller.snapshot);
  useEffect(()=>{void controller.load();return()=>controller.dispose();},[controller]);
  return <ContentPage className="classes-page" eyebrow="AULA VIRTUAL" title="Aula"><nav aria-label="Navegación del aula"><a href="/inicio">Inicio</a> · <a href="/clases">Mis clases</a>
    {state.value&&<> · <a href={'/clases/grupos/'+state.value.session.groupId}>Clases del grupo</a></>}</nav>
    <StudentReadNotice phase={state.phase}/>
    <button type="button" disabled={state.phase==='LOADING'||state.phase==='DENIED'} onClick={()=>void controller.load()}>Consultar clase</button>
    {state.phase==='READY'&&state.value&&<ClassroomContent {...state.value} videoStatus={state.value.session.state!=='LIVE'}/>}
    {state.phase==='READY'&&state.value?.session.state==='LIVE'&&<VideoPlayer api={api} classId={classId} onDenied={controller.deny}/>}
    {chatApi&&state.phase==='READY'&&state.value&&['LIVE','FINISHED'].includes(state.value.session.state)&&<Chat api={chatApi} classId={classId} state={state.value.session.state} onDenied={controller.deny}/>}
  </ContentPage>;
}
