import type { ChatApi } from '../features/classes/chat-api';
import type { AppRoute } from './router';
import type { ClassesApi,StudentClassesApi,ClassVideoApi } from '../features/classes/api';
import { ClassesManagementPage } from '../features/classes/management-page';
import { StudentClassesPage } from '../features/classes/student-page';

export const classesGroupHref=(groupId:string)=>'/clases/grupos/'+groupId;
export function studentClassesRoutes(api:StudentClassesApi,identity='session',active=true,chatApi?:ChatApi):readonly AppRoute[] {
  const waiting=<main><h1>Mis clases</h1><p role="status">Consultando sesión…</p></main>;
  return [
    {path:'/clases',access:'enrollment',element:active?<StudentClassesPage key={identity} api={api} chatApi={chatApi}/>:waiting},
    {path:'/clases/grupos/:groupId',access:'enrollment',render:p=>active?<StudentClassesPage key={`${identity}:${p.groupId}`} api={api} chatApi={chatApi} groupId={p.groupId}/>:waiting},
    {path:'/clases/sesiones/:classId',access:'enrollment',render:p=>active?<StudentClassesPage key={`${identity}:${p.classId}`} api={api} chatApi={chatApi} classId={p.classId}/>:waiting},
  ];
}
/** App supplies the session generation; suspended session operations unmount
 * the editor and abort its scope before any refreshed authority is accepted. */
export function classesRoutes(api:ClassesApi,identity='session',active=true,videoApi?:ClassVideoApi,chatApi?:ChatApi):readonly AppRoute[] {
  const waiting=<main><h1>Clases</h1><p role="status">Consultando sesión…</p></main>;
  return [
    {path:'/clases',access:'classes-manager',element:active?<ClassesManagementPage key={identity} api={api} chatApi={chatApi} videoApi={videoApi}/>:waiting},
    {path:'/clases/grupos/:groupId',access:'classes-manager',render:p=>active?<ClassesManagementPage key={`${identity}:${p.groupId}`} api={api} chatApi={chatApi} videoApi={videoApi} groupId={p.groupId}/>:waiting},
    {path:'/clases/sesiones/:classId',access:'classes-manager',render:p=>active?<ClassesManagementPage key={`${identity}:${p.classId}`} api={api} chatApi={chatApi} videoApi={videoApi} classId={p.classId}/>:waiting},
  ];
}
