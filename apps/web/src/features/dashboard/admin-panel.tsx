import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../../shared/ui/icons';
import type { IconName } from '../../shared/ui/icons';
import { Page } from '../../shared/ui/page';
import type { AdminDestination, AdminEnrollmentSummary as EnrollmentSummary } from './types';
import './dashboard.css';

export type SummaryState={readonly status:'IDLE'}|{readonly status:'LOADING'}|{readonly status:'ERROR'}|{readonly status:'READY';readonly summary:EnrollmentSummary};

function Metric({label,value,detail,tone,icon}:{label:string;value:number;detail?:string;tone?:'warning';icon:IconName}){
  return <li className={'av-metric'+(tone?' av-metric-'+tone:'')}><span className="av-metric-top"><span className="av-metric-label">{label}</span><span className="av-metric-icon"><Icon name={icon}/></span></span><strong className="av-metric-value">{value}</strong>{detail&&<span className="av-metric-detail">{detail}</span>}</li>;
}
function utc(at:string){return at.replace('T',' ').replace(/\.\d+Z$/,'');}

/** Resumen de matrícula: solo lectura, sin acciones económicas. */
export function EnrollmentSummarySection({state,onRetry}:{state:SummaryState;onRetry:()=>void}){
  return <section className="av-dashboard-section" aria-labelledby="summary-heading" aria-busy={state.status==='LOADING'}>
    <div className="av-course-hero av-admin-hero"><div className="av-hero-copy"><p className="av-eyebrow"><span className="av-dot"/> RESUMEN BAJO DEMANDA</p>
      <h2 id="summary-heading">Matrícula en curso</h2>
      <p>{state.status==='READY'?'Consultado a pedido; actualízalo cuando lo necesites.':'El resumen no se consulta al entrar: pídelo cuando lo necesites.'}</p></div>
      {state.status==='IDLE'&&<button className="av-button" type="button" onClick={onRetry}><Icon name="refresh"/>Consultar resumen</button>}
      {state.status==='READY'&&<button className="av-button" type="button" onClick={onRetry}><Icon name="refresh"/>Actualizar resumen</button>}</div>
    {state.status==='LOADING'?<div className="av-state-card"><p className="av-state-kicker" role="status">Cargando resumen de matrícula…</p><div className="av-skeleton" aria-hidden="true"/></div>:
      state.status==='ERROR'?<div className="av-state-card av-state-error"><Icon name="alert"/><div><h3>No pudimos cargar el resumen</h3><p role="alert">Inténtalo de nuevo. Los accesos de gestión siguen disponibles.</p><button className="av-button av-button-secondary" type="button" onClick={onRetry}>Reintentar resumen</button></div></div>:
      state.status==='READY'?<SummaryBody summary={state.summary}/>:null}
  </section>;
}
function SummaryBody({summary}:{summary:EnrollmentSummary}){
  const {reservations,enrollments,incidents,groups}=summary;
  return <>
    <ul className="av-metrics" aria-label="Indicadores de matrícula">
      <Metric label="Reservas vigentes" value={reservations.active} icon="calendar"/>
      <Metric label="Vencen pronto" value={reservations.expiringSoon} detail={`en ${reservations.expiringWindowMinutes} min`} tone={reservations.expiringSoon?'warning':undefined} icon="clock"/>
      <Metric label="Matrículas activas" value={enrollments.active} icon="check"/>
      <Metric label="Incidencias sin seguimiento" value={incidents.withoutFollowUp} detail={`de ${incidents.total} registradas`} tone={incidents.withoutFollowUp?'warning':undefined} icon="alert"/>
    </ul>
    {groups.length===0?<p>No hay grupos publicados en la oferta.</p>:
      <div className="av-table-scroll"><table className="av-summary-table">
        <caption>Cupos por grupo{summary.groupsTotal>groups.length?` · ${groups.length} de ${summary.groupsTotal}`:''}</caption>
        <thead><tr><th scope="col">Curso</th><th scope="col">Grupo</th><th scope="col">Reservados</th><th scope="col">Matriculados</th><th scope="col">Disponibles</th><th scope="col">Capacidad</th></tr></thead>
        <tbody>{groups.map(g=><tr key={g.groupId}><th scope="row">{g.courseName}</th><td>{g.groupName}</td><td>{g.reserved}</td><td>{g.occupied}</td>
          <td><span className={'av-badge '+(g.available===0?'av-badge-warning':'av-badge-success')}>{g.available===0?'Lleno':g.available}</span></td><td>{g.capacity}</td></tr>)}</tbody>
      </table></div>}
    <p className="av-preview-note">Datos al <time dateTime={summary.evaluatedAt}>{utc(summary.evaluatedAt)}</time> UTC. Pueden tener unos segundos de antigüedad; el cupo se decide al reservar.</p>
  </>;
}

const tiles=['av-tile-4','av-tile-1','av-tile-3','av-tile-6','av-tile-5','av-tile-2'];
function destinationIcon(href:string):IconName{
  return href.startsWith('/admin/cuentas')?'user':href.startsWith('/admin/oferta')?'book':href.startsWith('/admin/precios')?'tag':href.startsWith('/admin/compromisos')?'orders':href.startsWith('/materiales')?'folder':href.startsWith('/clases')?'video':'arrow';
}
export function AdminPanel({name,destinations,summary,onSummaryRetry}:{name:string;destinations:readonly AdminDestination[];summary?:SummaryState;onSummaryRetry?:()=>void}){
  return <Page title="Administración" eyebrow="GESTIÓN ACADÉMICA" description={`Hola, ${name}. Organiza las operaciones de la academia.`}>
    {summary&&<EnrollmentSummarySection state={summary} onRetry={onSummaryRetry??(()=>{})}/>}
    <section className="av-dashboard-section" aria-labelledby="admin-destinations"><div className="av-section-heading"><h2 id="admin-destinations">Gestión</h2></div>
    <ul className="av-admin-destinations">{destinations.map((item,index)=><li key={item.href}><span className={'av-tile '+tiles[index%tiles.length]}><Icon name={destinationIcon(item.href)}/></span>
      <div><h3><a href={item.href}>{item.label}</a></h3><p>{item.description}</p></div><span className="av-destination-go" aria-hidden="true"><Icon name="arrow"/></span></li>)}</ul></section>
    <p className="av-preview-note">El seguimiento de incidencias conserva su revisión. No confirma una resolución económica.</p></Page>;
}

/** Resumen solo bajo demanda: el inicio admin no hace lecturas de dominio (spec 006); sin polling. */
export function AdminDashboard({name,destinations,load}:{name:string;destinations:readonly AdminDestination[];load:(signal:AbortSignal)=>Promise<EnrollmentSummary>}){
  const [state,setState]=useState<SummaryState>({status:'IDLE'});
  const current=useRef<AbortController|null>(null);
  const refresh=useCallback(()=>{
    current.current?.abort();const controller=new AbortController();current.current=controller;setState({status:'LOADING'});
    load(controller.signal).then(summary=>{if(!controller.signal.aborted)setState({status:'READY',summary});},
      ()=>{if(!controller.signal.aborted)setState({status:'ERROR'});});
  },[load]);
  useEffect(()=>()=>current.current?.abort(),[]);
  return <AdminPanel name={name} destinations={destinations} summary={state} onSummaryRetry={refresh}/>;
}
