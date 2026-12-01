import { Page } from '../../shared/ui/page';
import type { ReadState,TeachingPreview } from './types';
import './dashboard.css';
const states:Record<string,string>={DRAFT:'Borrador',PUBLISHED:'Publicado',WITHDRAWN:'Retirado',CANCELLED:'Cancelado'};
const days=['lunes','martes','miércoles','jueves','viernes','sábado','domingo'];
export function TeacherPanel({name,groups,onRetry}:{name:string;groups:ReadState<TeachingPreview>;onRetry:()=>void}){
  return <Page title="Mi enseñanza" eyebrow="ESPACIO DOCENTE" description={`Hola, ${name}. Continúa con tus grupos y recursos.`}>
    <section className="av-dashboard-section" aria-labelledby="teacher-groups" aria-busy={groups.status==='LOADING'}><div className="av-section-heading"><h2 id="teacher-groups">Grupos asignados</h2><a href="/mis-grupos">Ver todos mis grupos</a></div>
      {['IDLE','LOADING','SUSPENDED'].includes(groups.status)&&<p role="status">Cargando mis grupos…</p>}
      {groups.status==='ERROR'&&<div className="av-state-card" role="alert"><p>No se pudieron consultar tus grupos.</p><button onClick={onRetry}>Reintentar mis grupos</button></div>}
      {groups.status==='DENIED'&&<p role="alert">Tu acceso cambió. Comprueba tu sesión antes de continuar.</p>}
      {groups.status==='EMPTY'&&<div className="av-state-card"><h3>Aún no tienes grupos asignados.</h3><p>Cuando tengas una asignación vigente, podrás acceder a sus recursos.</p><a href="/mis-grupos">Consultar mis grupos</a></div>}
      {groups.status==='READY'&&groups.preview&&<><p className="av-preview-note">Vista parcial · {groups.preview.items.length} de {groups.preview.total} grupos</p><ul className="av-record-list">{groups.preview.items.map(group=><li className="av-study-row" key={group.id}><div className="av-record-content"><h3><a href={group.href}>{group.courseName} · {group.name}</a></h3><p>{states[group.state]} · {group.periodStart??'Período sin configurar'} — {group.periodEnd??'Sin configurar'}</p><p>Capacidad máxima: {group.capacity??'Sin configurar'}. Ocupación y disponibilidad no calculadas.</p><ul>{group.schedule.map((slot,index)=><li key={index}>{days[slot.dayOfWeek-1]} {slot.startTime}–{slot.endTime} · America/Lima</li>)}</ul><div className="av-row-actions"><a href={group.href}>Ver grupo</a><a href={group.materialsHref}>Materiales</a><a href={group.classesHref}>Clases</a></div></div></li>)}</ul></>}
    </section>
  </Page>;
}
