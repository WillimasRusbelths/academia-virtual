import { Page as ContentPage } from '../../shared/ui/page';
import { useEffect,useMemo,useSyncExternalStore } from 'react';
import type { StudentClassesApi,StudentClassGroup,StudentClass,Page } from './api';
import { Classroom,createStudentReadController,StudentReadNotice,studentClassLabels } from './classroom';
import type {ChatApi} from './chat-api';

interface Listing {readonly groups?:Page<StudentClassGroup>;readonly group?:StudentClassGroup;readonly sessions?:Page<StudentClass>}
export function StudentClassesPage({api,groupId,classId,chatApi}:{readonly api:StudentClassesApi;readonly groupId?:string;readonly classId?:string;readonly chatApi?:ChatApi}) {
  return classId?<Classroom api={api} classId={classId} chatApi={chatApi}/>:<StudentClassList api={api} groupId={groupId}/>;
}
function StudentClassList({api,groupId}:{readonly api:StudentClassesApi;readonly groupId?:string}) {
  const controller=useMemo(()=>createStudentReadController<Listing>(api,async(scoped,page)=>groupId
    ?{group:await scoped.group(groupId),sessions:await scoped.sessions(groupId,page)}:{groups:await scoped.groups(page)}),[api,groupId]);
  const state=useSyncExternalStore(controller.subscribe,controller.snapshot,controller.snapshot);
  useEffect(()=>{void controller.load(1);return()=>controller.dispose();},[controller]);
  const value=state.value,page=value?.groups??value?.sessions;
  return <ContentPage className="classes-page" eyebrow="AULA VIRTUAL" title="Mis clases"><nav aria-label="Navegación de clases"><a href="/inicio">Inicio</a> · <a href="/mis-matriculas">Mis matrículas</a>{groupId&&<> · <a href="/clases">Todos mis grupos</a></>}</nav>
    <StudentReadNotice phase={state.phase}/>
    <button type="button" disabled={state.phase==='LOADING'||state.phase==='DENIED'} onClick={()=>void controller.load()}>Consultar clases</button>
    {value?.group&&<><h2>{value.group.courseName}</h2><p>{value.group.name}</p></>}
    {page&&!page.items.length&&<p role="status">{groupId?'Todavía no hay clases disponibles en este grupo.':'No tienes grupos con acceso vigente a clases.'}</p>}
    {value?.groups&&<ul>{value.groups.items.map(group=><li key={group.id}><a href={'/clases/grupos/'+group.id}>{group.courseName} — {group.name}</a></li>)}</ul>}
    {value?.sessions&&<ul>{value.sessions.items.map(session=><li key={session.id}><a href={'/clases/sesiones/'+session.id}>{session.title}</a> · {studentClassLabels[session.state]}</li>)}</ul>}
    {page&&page.total>0&&<nav aria-label="Páginas de clases"><p>Página {page.page} de {Math.ceil(page.total/page.pageSize)}.</p>
      <button type="button" disabled={page.page<=1} onClick={()=>void controller.load(page.page-1)}>Anterior</button>{' '}
      <button type="button" disabled={page.page*page.pageSize>=page.total} onClick={()=>void controller.load(page.page+1)}>Siguiente</button>
    </nav>}
  </ContentPage>;
}
