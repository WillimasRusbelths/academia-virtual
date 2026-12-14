import { useEffect, useId, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { AreaIcon } from './course-art';
import background from '../../shared/ui/assets/fondo-microscopio.webp';
import {
  areaLabel, areaOf, areas, filterCourses, limaToday, loadPublicCourses, longDate, shiftLabel, shiftOf, shifts, shortDate, upcomingStarts,
} from './public-courses';
import type { Area, PublicCourse, PublicGroup, Shift } from './public-courses';
import './landing.css';

type Load={readonly state:'loading'}|{readonly state:'ready';readonly courses:readonly PublicCourse[]}|{readonly state:'unavailable'};
type View='inicio'|'cursos'|'horarios'|'matricula'|'clases'|'ayuda';
interface Search { readonly area?:Area; readonly courseId?:string; readonly shift?:Shift }

const views:readonly (readonly {readonly id:View;readonly label:string;readonly icon:string}[])[]=[[
  {id:'inicio',label:'Inicio',icon:'M4 11l8-7 8 7v9H4zM10 20v-5h4v5'},
  {id:'cursos',label:'Cursos encontrados',icon:'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14M20 20l-4-4'},
  {id:'horarios',label:'Próximos inicios',icon:'M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 3v4M16 3v4M4 10h16'},
  {id:'matricula',label:'Cómo matricularte',icon:'M9 4h6a1 1 0 0 1 1 1v1H8V5a1 1 0 0 1 1-1zM8 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2M9 14l2 2 4-4'},
],[
  {id:'clases',label:'Clases y materiales',icon:'M5 6h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM16 10l5-3v10l-5-3'},
  {id:'ayuda',label:'Preguntas frecuentes',icon:'M4 5h16v11H9l-5 4z'},
]];
const shortDays=['lun','mar','mié','jue','vie','sáb','dom'];
const arrow='M7 17L17 7M9 7h8v8';

/** Portada pública de AcademiaMedx. Trae su propio encabezado (ruta `bare`) y no consulta
 * la sesión: los accesos llevan a /login y /registro. La oferta llega de la ruta pública. */
export function LandingPage({load=loadPublicCourses}:{readonly load?:(signal:AbortSignal)=>Promise<PublicCourse[]>}){
  const [data,setData]=useState<Load>({state:'loading'});
  const [draft,setDraft]=useState<Search>({});
  const [search,setSearch]=useState<Search>({});
  const [view,setView]=useState<View>('inicio');
  const [index,setIndex]=useState(0);
  const [dark,setDark]=useState(false);
  const id=useId();
  const today=useMemo(()=>limaToday(),[]);
  useEffect(()=>{
    const controller=new AbortController();
    load(controller.signal).then(courses=>setData({state:'ready',courses}),()=>{if(!controller.signal.aborted)setData({state:'unavailable'});});
    return ()=>controller.abort();
  },[load]);
  const courses=data.state==='ready'?data.courses:[];
  const open=useMemo(()=>filterCourses(courses,{query:'',openOnly:true},today),[courses,today]);
  const found=useMemo(()=>filterCourses(courses,{area:search.area,shift:search.shift,query:'',openOnly:true},today)
    .filter(course=>!search.courseId||course.id===search.courseId),[courses,search,today]);
  const options=open.filter(course=>!draft.area||areaOf(course)===draft.area);
  const featured=found.length?found[Math.min(index,found.length-1)]:undefined;
  const submit=(event:FormEvent)=>{event.preventDefault();setSearch(draft);setIndex(0);setView('cursos');};
  const move=(step:number)=>setIndex(current=>(current+step+found.length)%found.length);
  return <div className="lp" style={{['--lp-image' as string]:`url(${background})`}}>
    <main className={'lp-frame'+(dark?' lp-dark':'')}>
      <div className="lp-pill lp-pill-left">
        <a className="lp-brand" href="/"><BrandMark/>AcademiaMedx</a>
        <a className="lp-pill-link" href="/login"><Svg d="M17 17L7 7M15 7H7v8"/>Iniciar sesión</a>
      </div>
      <div className="lp-pill lp-pill-right"><a className="lp-pill-link" href="/registro">Registrarse<Svg d={arrow}/></a></div>

      <h1 className="lp-title"><span>Aprende Ciencias</span> <span>De La Salud</span></h1>
      <p className="lp-lead">Cursos de medicina, biología y ciencias de la salud con docentes del área. Reserva tu cupo en línea y sigue tus clases en vivo desde cualquier lugar.</p>

      <form className="lp-filters" role="search" aria-label="Buscar cursos" onSubmit={submit}>
        <div className="lp-filter"><label htmlFor={`${id}-area`}><AreaIcon area="BIOLOGIA"/>Área</label>
          <select id={`${id}-area`} value={draft.area??''} onChange={event=>setDraft({area:(event.target.value||undefined) as Area|undefined,shift:draft.shift})}>
            <option value="">Todas las áreas</option>{areas.map(area=><option key={area.id} value={area.id}>{area.label}</option>)}
          </select></div>
        <div className="lp-filter"><label htmlFor={`${id}-curso`}><Svg d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5"/>Curso</label>
          <select id={`${id}-curso`} value={draft.courseId??''} onChange={event=>setDraft({...draft,courseId:event.target.value||undefined})}>
            <option value="">Todos los cursos</option>{options.map(course=><option key={course.id} value={course.id}>{course.name}</option>)}
          </select></div>
        <div className="lp-filter"><label htmlFor={`${id}-turno`}><Svg d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18M12 7v5l3 2"/>Turno</label>
          <select id={`${id}-turno`} value={draft.shift??''} onChange={event=>setDraft({...draft,shift:(event.target.value||undefined) as Shift|undefined})}>
            <option value="">Cualquier turno</option>{shifts.map(shift=><option key={shift.id} value={shift.id}>{shift.label}</option>)}
          </select></div>
        <button className="lp-go" type="submit" aria-label="Buscar cursos"><Svg d="M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14M20 20l-4-4"/></button>
      </form>

      <nav className="lp-rail" aria-label="Información de la academia">
        {views.map((group,position)=><div className="lp-group" key={position}>{group.map(item=>
          <button key={item.id} className="lp-rb" type="button" aria-pressed={view===item.id} aria-controls="lp-view" aria-label={item.label} onClick={()=>setView(item.id)}>
            <Svg d={item.icon}/><span className="lp-tip" aria-hidden="true">{item.label}</span></button>)}</div>)}
        <div className="lp-group">
          <button className="lp-rb" type="button" aria-pressed={dark} aria-label="Tema oscuro" onClick={()=>setDark(value=>!value)}>
            <Svg d={dark?'M12 4v2M12 18v2M4 12h2M18 12h2M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8':'M20 14a8 8 0 1 1-10-10 7 7 0 0 0 10 10z'}/><span className="lp-tip" aria-hidden="true">{dark?'Tema claro':'Tema oscuro'}</span></button>
        </div>
      </nav>

      <article className="lp-course" aria-labelledby="lp-course-title">
        {featured?<CourseCard course={featured} position={found.indexOf(featured)+1} total={found.length} onMove={move}/>
          :<><h2 id="lp-course-title" className="lp-course-name">{data.state==='loading'?'Consultando la oferta…':data.state==='ready'&&open.length&&!found.length?'Ningún curso coincide':'Pronto publicaremos la nueva oferta'}</h2>
            <p>{data.state==='loading'?'Un momento, por favor.':data.state==='ready'&&open.length&&!found.length?'Prueba con otra área, curso o turno.':'Crea tu cuenta de alumno para enterarte primero de los nuevos cursos.'}</p>
            <div className="lp-acts"><a className="lp-reserve" href="/registro">Crear cuenta<Svg d={arrow}/></a></div></>}
      </article>

      <section id="lp-view" className="lp-find" aria-live="polite" aria-labelledby="lp-view-title">
        <ViewContent view={view} data={data} open={open} found={found} today={today}/>
      </section>
      <div className="lp-logo" aria-hidden="true"><BrandMark/></div>

    </main>
  </div>;
}

function CourseCard({course,position,total,onMove}:{readonly course:PublicCourse;readonly position:number;readonly total:number;readonly onMove:(step:number)=>void}){
  const area=areaOf(course),group=course.groups[0],slot=group.schedule[0];
  const days=[...new Set(group.schedule.map(s=>s.dayOfWeek))].map(day=>shortDays[day-1]);
  const text=course.description.length>180?course.description.slice(0,177).trimEnd()+'…':course.description;
  return <>
    <span className="lp-tag"><AreaIcon area={area}/>{areaLabel(area)}</span>
    <div className="lp-course-row">
      <div><h2 id="lp-course-title" className="lp-course-name">{course.name}</h2>
        <p className="lp-where"><Svg d="M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 3v4M16 3v4M4 10h16"/>{group.name} · inicia {longDate(group.periodStart)}</p></div>
      <a className="lp-go2" href="/registro" aria-label={`Matricularme en ${course.name}`}><Svg d={arrow}/></a>
    </div>
    {text&&<p className="lp-desc">{text}</p>}
    <ul className="lp-facts" aria-label="Datos del primer grupo">
      <li><Svg d="M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM4 10h16"/>{days.length?joinDays(days):'Horario por confirmar'}</li>
      <li><Svg d="M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18M12 7v5l3 2"/>{slot?`${slot.startTime}–${slot.endTime}`:'Por confirmar'}</li>
      <li><Svg d="M9 5a3 3 0 1 1 0 6 3 3 0 0 1 0-6M3 20a6 6 0 0 1 12 0M16 4a3 3 0 0 1 0 6M21 20a6 6 0 0 0-4-5.6"/>{course.groups.length} {course.groups.length===1?'grupo':'grupos'}</li>
      <li><Svg d="M12 4v2M12 18v2M4 12h2M18 12h2M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8"/>{slot?shiftLabel(shiftOf(slot)):'Turno por confirmar'}</li>
    </ul>
    <div className="lp-acts">
      <button className="lp-cb" type="button" aria-label="Curso anterior" disabled={total<2} onClick={()=>onMove(-1)}><Svg d="M15 6l-6 6 6 6"/></button>
      <button className="lp-cb" type="button" aria-label="Curso siguiente" disabled={total<2} onClick={()=>onMove(1)}><Svg d="M9 6l6 6-6 6"/></button>
      <span className="lp-count">{position} / {total}</span>
      <a className="lp-reserve" href="/registro">Reservar cupo<Svg d={arrow}/></a>
    </div>
  </>;
}
const joinDays=(days:readonly string[])=>{const [first,...rest]=days;const text=rest.length?`${days.slice(0,-1).join(', ')} y ${days.at(-1)}`:first;return text.charAt(0).toUpperCase()+text.slice(1);};

function ViewContent({view,data,open,found,today}:{readonly view:View;readonly data:Load;readonly open:readonly PublicCourse[];readonly found:readonly PublicCourse[];readonly today:string}){
  const loading=data.state==='loading';
  const bubbles=(open.length?[...new Set(open.map(areaOf))]:['ANATOMIA','BIOLOGIA','QUIMICA','ENFERMERIA'] as Area[]).slice(0,4);
  if(view==='inicio')return <>
    <h2 id="lp-view-title">Encuentra tu curso</h2>
    <p>Explora la oferta publicada de medicina y ciencias de la salud. Elige área, curso y turno, y reserva tu cupo por 24 horas mientras completas la matrícula.</p>
    <div className="lp-stat">
      <p className="lp-big">{loading?'…':open.length}<small>{open.length===1?'Curso con matrícula abierta':'Cursos con matrícula abierta'}</small></p>
      <span className="lp-bubbles" aria-hidden="true">{bubbles.map(area=><span key={area} className={`lp-bubble lp-b-${area.toLowerCase()}`}><AreaIcon area={area}/></span>)}</span>
      <a className="lp-arrow" href="/registro" aria-label="Crear cuenta de alumno"><Svg d={arrow}/></a>
    </div>
  </>;
  if(view==='cursos')return <>
    <h2 id="lp-view-title">Cursos encontrados</h2>
    {loading?<p>Consultando la oferta…</p>:found.length?<ul className="lp-rows">{found.slice(0,4).map(course=>{const slot=course.groups[0]?.schedule[0];return <li key={course.id}>
      <Bubble area={areaOf(course)}/><span className="lp-row-name">{course.name}</span>
      <span className="lp-row-meta">{slot?shiftLabel(shiftOf(slot)).toLowerCase()+' · ':''}{course.groups.length} {course.groups.length===1?'grupo':'grupos'}</span></li>;})}</ul>
      :<p>{open.length?'Ningún curso coincide con tu búsqueda. Prueba con otra área, curso o turno.':'Aún no hay cursos con matrícula abierta.'}</p>}
  </>;
  if(view==='horarios'){const next=upcomingStarts(open,today,4);return <>
    <h2 id="lp-view-title">Próximos inicios</h2>
    {loading?<p>Consultando la oferta…</p>:next.length?<ul className="lp-rows">{next.map(item=><li key={item.group.id}>
      <Bubble area={areaOf(item.course)}/><span className="lp-row-name">{item.course.name}</span>
      <span className="lp-row-meta">{shortDate(item.group.periodStart)}{slotText(item.group)}</span></li>)}</ul>
      :<p>Sin inicios publicados por ahora.</p>}
  </>;}
  const info:Record<'matricula'|'clases'|'ayuda',{readonly title:string;readonly body:ReactNode}>={
    matricula:{title:'Cómo matricularte',body:<ol className="lp-steps">
      <li>Crea tu cuenta de alumno y verifica tu correo.</li><li>Elige curso y grupo: tu cupo queda reservado 24 horas.</li>
      <li>Completa el pago en línea.</li><li>Entra a tus clases en vivo y materiales.</li></ol>},
    clases:{title:'Clases y materiales',body:<p>Sigue cada sesión en vivo desde tu aula virtual y pregunta por el chat. Tu docente publica guías, lecturas y presentaciones de cada grupo, disponibles mientras tu matrícula esté vigente.</p>},
    ayuda:{title:'Preguntas frecuentes',body:<dl className="lp-faq">
      <div><dt>¿Necesito una cuenta para matricularme?</dt><dd>Sí, una cuenta de alumno con el correo verificado.</dd></div>
      <div><dt>¿Cuánto dura mi reserva?</dt><dd>24 horas; si no se completa, el cupo se libera.</dd></div>
      <div><dt>¿Olvidaste tu contraseña?</dt><dd><a href="/recuperar">Recupera tu acceso</a> con tu correo.</dd></div></dl>},
  };
  return <><h2 id="lp-view-title">{info[view].title}</h2>{info[view].body}</>;
}
const slotText=(group:PublicGroup)=>group.schedule[0]?` · ${group.schedule[0].startTime}`:'';
function Bubble({area}:{readonly area:Area}){return <span className={`lp-bubble lp-bubble-sm lp-b-${area.toLowerCase()}`} aria-hidden="true"><AreaIcon area={area}/></span>;}
function Svg({d}:{readonly d:string}){return <svg className="lp-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={d}/></svg>;}
function BrandMark(){return <svg className="lp-mark" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12s10 6 10 6M8.5 7h7M8.5 17h7"/></svg>;}
