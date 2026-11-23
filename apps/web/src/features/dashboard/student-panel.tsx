import type { ReactNode } from 'react';
import { Icon } from '../../shared/ui/icons';
import { Page } from '../../shared/ui/page';
import type { ReadState,StudentOrder,Study } from './types';
import './dashboard.css';

function CourseArtwork(){
  return <svg className="av-course-art" viewBox="0 0 400 320" fill="none" aria-hidden="true" focusable="false">
    <defs><linearGradient id="av-glass" x1="80" y1="25" x2="315" y2="300" gradientUnits="userSpaceOnUse"><stop stopColor="#a6b4ff" stopOpacity=".6"/><stop offset=".5" stopColor="#4959d6" stopOpacity=".9"/><stop offset="1" stopColor="#ccd5ff" stopOpacity=".6"/></linearGradient><linearGradient id="av-metal" x1="70" x2="320" y1="170" y2="240" gradientUnits="userSpaceOnUse"><stop stopColor="#717aab"/><stop offset=".5" stopColor="#f0f2ff"/><stop offset="1" stopColor="#848eae"/></linearGradient><radialGradient id="av-halo"><stop stopColor="#afb5fb" stopOpacity=".8"/><stop offset="1" stopColor="#dfe1ff" stopOpacity="0"/></radialGradient></defs>
    <circle cx="210" cy="155" r="165" fill="url(#av-halo)"/>
    <path d="m45 256 189-40 133 48-185 46Z" fill="#6d70ba" opacity=".15"/>
    <path d="m83 223 143-36 105 36-143 38Z" fill="url(#av-metal)"/><path d="m83 223 105 38v22L83 246Z" fill="#8c94b5"/><path d="m188 261 143-38v22l-143 38Z" fill="#d4daf0"/>
    <path d="m128 167 144-35 57 20-143 37Z" fill="#e5e9ff"/><path d="m128 167 58 22v72l-58-22Z" fill="url(#av-glass)"/><path d="m186 189 143-37v73l-143 36Z" fill="url(#av-glass)"/>
    <path d="m173 110 100-25 56 19-100 26Z" fill="#c3ccff"/><path d="m173 110 56 20v59l-56-20Z" fill="url(#av-glass)"/><path d="m229 130 100-26v48l-100 27Z" fill="#354bb7" opacity=".8"/>
    <path d="m218 52 55-13 56 19-56 14Z" fill="#e5eaff"/><path d="m218 52 55 20v58l-55-20Z" fill="#253a9b"/><path d="m273 72 56-14v46l-56 15Z" fill="url(#av-metal)"/>
    <path d="m83 223 105 38 143-38M128 167l58 22 143-37M173 110l56 20 100-26M218 52l55 20 56-14M188 261v22M186 189v72M229 130v49M273 72v47" stroke="#f3f4ff" strokeOpacity=".8"/>
    <path d="M62 158h21m-10-10v20m263 30h15m-7-7v14" stroke="#7d83c6" strokeWidth="1.5"/>
  </svg>;
}
function ReadSection<T>({id,title,state,onRetry,emptyTitle,emptyText,emptyHref,emptyAction,children}:{id:string;title:string;state:ReadState<T>;onRetry:()=>void;emptyTitle:string;emptyText:string;emptyHref:string;emptyAction:string;children:ReactNode}){
  const busy=state.status==='IDLE'||state.status==='LOADING',failed=state.status==='ERROR',denied=state.status==='DENIED';
  return <section className="av-dashboard-section" aria-labelledby={id} aria-busy={busy}>
    <div className="av-section-heading"><h2 id={id}>{title}</h2>{state.preview&&<a className="av-text-link" href={state.preview.destination}>Ver todas <span className="av-sr-only">{title.toLocaleLowerCase('es')}</span><Icon name="arrow"/></a>}</div>
    {busy?<div className="av-state-card"><p className="av-state-kicker" role="status">Cargando {title.toLocaleLowerCase('es')}…</p><div className="av-skeleton" aria-hidden="true"/><div className="av-skeleton av-skeleton-short" aria-hidden="true"/></div>:
      failed||denied?<div className="av-state-card av-state-error"><Icon name="alert"/><div><h3>{denied?'Acceso no disponible':'No pudimos cargar '+title.toLocaleLowerCase('es')}</h3><p role="alert">{denied?'Tu acceso a esta información no está confirmado.':'Inténtalo de nuevo. El resto de tu espacio sigue disponible.'}</p><button className="av-button av-button-secondary" type="button" onClick={onRetry}>Reintentar {title.toLocaleLowerCase('es')}</button></div></div>:
        state.status==='EMPTY'?<div className="av-state-card av-state-empty"><span className="av-empty-symbol"><Icon name={id==='studies-heading'?'book':'orders'}/></span><div><h3>{emptyTitle}</h3><p>{emptyText}</p><a className="av-text-link" href={emptyHref}>{emptyAction}<Icon name="arrow"/></a></div></div>:
          state.status==='READY'?<>{state.preview&&<p className="av-preview-note">Vista parcial · {state.preview.items.length} de {state.preview.total} {title.replace(/^Mis /,'').toLocaleLowerCase('es')}</p>}{state.preview?.items.length===0?<p>No hay elementos en esta vista. Consulta el listado completo.</p>:children}</>:null}
  </section>;
}
const orderLabels={RESERVED:'Reservada',EXPIRED:'Vencida',ENROLLED:'Matriculada'};
const paymentLabels={NOT_PAID:'Sin pago aplicado',PENDING:'Pago pendiente',APPLIED:'Pago aplicado',INCIDENT:'Pago en conciliación'};
export function StudentPanel({name,studies,orders,onStudiesRetry,onOrdersRetry}:{name:string;studies:ReadState<Study>;orders:ReadState<StudentOrder>;onStudiesRetry:()=>void;onOrdersRetry:()=>void}){
  const featured=studies.status==='READY'?studies.preview?.items.find(item=>item.state==='ENROLLED'):undefined;
  return <Page title="Mis estudios" eyebrow={'HOLA, '+name} description="Tus cursos y recursos, en un solo lugar.">
    {featured&&<section className="av-course-hero" aria-labelledby="featured-course"><div className="av-hero-copy"><p className="av-eyebrow"><span className="av-dot"/> TU APRENDIZAJE CONTINÚA</p><h2 id="featured-course">{featured.courseName}</h2><p>{featured.groupName}</p><a className="av-button" href={featured.href}>Ver matrícula<Icon name="arrow"/></a></div><CourseArtwork/></section>}
    <ReadSection id="studies-heading" title="Mis matrículas" state={studies} onRetry={onStudiesRetry} emptyTitle="Tu próximo aprendizaje empieza aquí" emptyText="Aún no tienes matrículas. Explora la oferta y encuentra un curso para ti." emptyHref="/oferta" emptyAction="Explorar cursos">
      <ul className="av-record-list">{studies.status==='READY'&&studies.preview?.items.map(item=><li className="av-study-row" key={item.id}><span className="av-record-icon"><Icon name="courses"/></span><div className="av-record-content"><a className="av-record-title" href={item.href}>{item.courseName}<Icon name="chevron"/></a><p>{item.groupName} <span aria-hidden="true">·</span> {item.periodStart} – {item.periodEnd}</p><div className="av-row-actions"><span className={'av-badge '+(item.state==='ENROLLED'?'av-badge-success':'av-badge-neutral')}>{item.state==='ENROLLED'?'Matrícula vigente':'Matrícula histórica'}</span>{item.state==='ENROLLED'&&<>{item.classesHref&&<a href={item.classesHref}>Clases<Icon name="arrow"/></a>}{item.materialsHref&&<a href={item.materialsHref}>Materiales<Icon name="arrow"/></a>}</>}</div></div></li>)}</ul>
    </ReadSection>
    <ReadSection id="orders-heading" title="Mis órdenes" state={orders} onRetry={onOrdersRetry} emptyTitle="Tus órdenes aparecerán aquí" emptyText="Cuando reserves un curso, podrás consultar el estado de tu orden en este espacio." emptyHref="/reservar" emptyAction="Reservar cursos">
      <ul className="av-record-list">{orders.status==='READY'&&orders.preview?.items.map(item=><li className="av-order-row" key={item.id}><span className="av-record-icon"><Icon name="orders"/></span><div className="av-record-content"><a className="av-record-title" href={item.href}>{item.courseNames.join(' · ')}<Icon name="chevron"/></a><p>{orderLabels[item.state]}{item.state==='RESERVED'&&<> · Plazo de reserva (UTC): <time dateTime={item.expiresAt}>{item.expiresAt.replace('T',' ').replace(/\.\d+Z$/,'')}</time></>}</p><span className={'av-badge '+(item.paymentState==='APPLIED'?'av-badge-success':item.paymentState==='NOT_PAID'?'av-badge-neutral':'av-badge-warning')}>{paymentLabels[item.paymentState]}</span></div></li>)}</ul>
    </ReadSection>
    <aside className="av-explore"><div><h2>Siempre hay algo más por aprender.</h2><p>Descubre los cursos disponibles en la academia.</p></div><a className="av-text-link" href="/oferta">Explorar oferta<Icon name="arrow"/></a></aside>
  </Page>;
}
