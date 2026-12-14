import { Icon } from '../../shared/ui/icons';
import { Page } from '../../shared/ui/page';
import type { ReadState,TeachingPreview } from './types';
import './dashboard.css';
const states:Record<string,string>={DRAFT:'Borrador',PUBLISHED:'Publicado',WITHDRAWN:'Retirado',CANCELLED:'Cancelado'};
const badges:Record<string,string>={DRAFT:'av-badge-neutral',PUBLISHED:'av-badge-success',WITHDRAWN:'av-badge-warning',CANCELLED:'av-badge-warning'};
const days=['lunes','martes','miércoles','jueves','viernes','sábado','domingo'];
const tiles=['av-tile-1','av-tile-2','av-tile-3','av-tile-4','av-tile-5'];
const minutes=(time:string)=>{const [h,m]=time.split(':').map(Number);return h*60+m;};

/** Día y minuto actuales en Lima (lunes=1), sin depender de la zona del equipo. */
function limaNow(now:Date){
  const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Lima',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const value=(type:string)=>parts.find(part=>part.type===type)?.value??'';
  return {day:['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(value('weekday'))+1,minute:Number(value('hour'))*60+Number(value('minute'))};
}
/** Próximo bloque semanal entre los grupos publicados de la vista. Solo usa el horario
 * existente: no afirma que la sesión de clase esté creada ni cuántos alumnos asistirán. */
export function nextSlot(items:readonly TeachingPreview[],now=new Date()){
  const current=limaNow(now);let best:{group:TeachingPreview;slot:TeachingPreview['schedule'][number];wait:number}|undefined;
  for(const group of items){
    if(group.state!=='PUBLISHED')continue;
    for(const slot of group.schedule){
      const wait=((slot.dayOfWeek-current.day+7)%7)*1440+minutes(slot.startTime)-current.minute;
      const ahead=wait<0?wait+7*1440:wait;
      if(!best||ahead<best.wait)best={group,slot,wait:ahead};
    }
  }
  return best;
}
function period(group:TeachingPreview){return `${group.periodStart??'Período sin configurar'} — ${group.periodEnd??'Sin configurar'}`;}

export function TeacherPanel({name,groups,onRetry,now}:{name:string;groups:ReadState<TeachingPreview>;onRetry:()=>void;now?:Date}){
  const next=groups.status==='READY'&&groups.preview?nextSlot(groups.preview.items,now):undefined;
  return <Page title="Mi enseñanza" eyebrow="ESPACIO DOCENTE" description={`Hola, ${name}. Continúa con tus grupos y recursos.`}>
    {next&&<section className="av-course-hero av-teacher-hero" aria-labelledby="teacher-next">
      <div className="av-hero-copy"><p className="av-eyebrow"><span className="av-dot"/> TU PRÓXIMO HORARIO</p>
        <h2 id="teacher-next">{next.group.courseName} · {next.group.name}</h2>
        <p>{states[next.group.state]} · {period(next.group)} · Capacidad máxima: {next.group.capacity??'Sin configurar'}</p>
        <div className="av-hero-actions"><a className="av-button" href={next.group.classesHref}><Icon name="video"/>Ir a clases</a>
          <a className="av-button av-button-glass" href={next.group.materialsHref}><Icon name="folder"/>Materiales</a></div></div>
      <p className="av-hero-when"><span>{days[next.slot.dayOfWeek-1]}</span><strong>{next.slot.startTime}</strong><span>hasta las {next.slot.endTime} · America/Lima</span></p>
    </section>}
    <section className="av-dashboard-section" aria-labelledby="teacher-groups" aria-busy={groups.status==='LOADING'}><div className="av-section-heading"><h2 id="teacher-groups">Grupos asignados</h2><a className="av-text-link" href="/mis-grupos">Ver todos mis grupos<Icon name="arrow"/></a></div>
      {['IDLE','LOADING','SUSPENDED'].includes(groups.status)&&<p role="status">Cargando mis grupos…</p>}
      {groups.status==='ERROR'&&<div className="av-state-card" role="alert"><p>No se pudieron consultar tus grupos.</p><button onClick={onRetry}>Reintentar mis grupos</button></div>}
      {groups.status==='DENIED'&&<p role="alert">Tu acceso cambió. Comprueba tu sesión antes de continuar.</p>}
      {groups.status==='EMPTY'&&<div className="av-state-card"><h3>Aún no tienes grupos asignados.</h3><p>Cuando tengas una asignación vigente, podrás acceder a sus recursos.</p><a href="/mis-grupos">Consultar mis grupos</a></div>}
      {groups.status==='READY'&&groups.preview&&<><p className="av-preview-note">Vista parcial · {groups.preview.items.length} de {groups.preview.total} grupos</p>
        <ul className="av-card-grid">{groups.preview.items.map((group,index)=><li className="av-study-row av-group-card" key={group.id}>
          <div className="av-card-top"><span className={'av-tile '+tiles[index%tiles.length]}><Icon name="courses"/></span>
            <div className="av-record-content"><h3><a href={group.href}>{group.courseName} · {group.name}</a></h3><p>{period(group)}</p></div></div>
          <p className="av-card-chips"><span className={'av-badge '+badges[group.state]}>{states[group.state]}</span>
            {group.schedule.length===0?<span className="av-slot">Sin horario</span>:group.schedule.map((slot,i)=><span className="av-slot" key={i}><Icon name="clock"/>{days[slot.dayOfWeek-1]} {slot.startTime}–{slot.endTime} · America/Lima</span>)}</p>
          <p className="av-card-note">Capacidad máxima: {group.capacity??'Sin configurar'}. Ocupación y disponibilidad no calculadas.</p>
          <div className="av-row-actions av-card-links"><a href={group.href}><Icon name="arrow"/>Ver grupo</a><a href={group.materialsHref}><Icon name="folder"/>Materiales</a><a href={group.classesHref}><Icon name="video"/>Clases</a></div>
        </li>)}</ul></>}
    </section>
  </Page>;
}
