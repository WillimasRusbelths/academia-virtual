import { Icon } from './icons';
import type { IconName } from './icons';
import './groups-by-course.css';

type Group={id:string;name:string;courseName:string;state:string};
const tiles=['av-tile-1','av-tile-2','av-tile-3','av-tile-4','av-tile-5','av-tile-6'];

/** Agrupa por curso los grupos de la página consultada, conservando su orden de llegada.
 * No consulta nada nuevo: solo presenta la misma página de resultados. */
export function groupByCourse<T extends Group>(items:readonly T[]){
  const courses=new Map<string,T[]>();
  for(const item of items)courses.set(item.courseName,[...(courses.get(item.courseName)??[]),item]);
  return [...courses].map(([courseName,groups])=>({courseName,groups}));
}

export function GroupsByCourse<T extends Group>({items,hrefFor,icon}:{items:readonly T[];hrefFor:(group:T)=>string;icon:IconName}){
  return <ul className="av-course-groups">{groupByCourse(items).map((course,index)=><li key={course.courseName} className="av-course-group">
    <div className="av-course-group-head"><span className={'av-tile '+tiles[index%tiles.length]}><Icon name={icon}/></span>
      <div><h3>{course.courseName}</h3><p>{course.groups.length===1?'1 grupo':`${course.groups.length} grupos`}</p></div></div>
    <ul className="av-group-pills">{course.groups.map(group=><li key={group.id}>
      <a href={hrefFor(group)}>{group.name}<span className="av-sr-only"> · {group.courseName}</span>{group.state==='CANCELLED'&&<span className="av-group-cancelled"> · Cancelado (histórico)</span>}<Icon name="arrow"/></a>
    </li>)}</ul>
  </li>)}</ul>;
}
