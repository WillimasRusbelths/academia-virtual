/** Oferta pública de la portada: solo cursos y grupos publicados, sin precios, cupos,
 * docentes ni datos de cuentas. El servidor decide qué es visible; aquí solo se valida
 * la forma de la respuesta y se descarta lo que no la cumpla. */

export interface PublicSlot { readonly dayOfWeek:number; readonly startTime:string; readonly endTime:string }
export interface PublicGroup { readonly id:string; readonly name:string; readonly periodStart:string; readonly periodEnd:string; readonly schedule:readonly PublicSlot[] }
export interface PublicCourse { readonly id:string; readonly name:string; readonly description:string; readonly groups:readonly PublicGroup[] }

export type Area='MEDICINA'|'BIOLOGIA'|'QUIMICA'|'ANATOMIA'|'ENFERMERIA'|'LABORATORIO';
export type Shift='MANANA'|'TARDE'|'NOCHE';

export const areas:readonly {readonly id:Area;readonly label:string}[]=[
  {id:'MEDICINA',label:'Medicina'},{id:'BIOLOGIA',label:'Biología'},{id:'QUIMICA',label:'Química'},
  {id:'ANATOMIA',label:'Anatomía'},{id:'ENFERMERIA',label:'Enfermería'},{id:'LABORATORIO',label:'Laboratorio'},
];
export const shifts:readonly {readonly id:Shift;readonly label:string}[]=[{id:'MANANA',label:'Mañana'},{id:'TARDE',label:'Tarde'},{id:'NOCHE',label:'Noche'}];
export const weekDays=['lunes','martes','miércoles','jueves','viernes','sábado','domingo'];

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const date=/^\d{4}-\d{2}-\d{2}$/;
const time=/^([01]\d|2[0-3]):[0-5]\d$/;
const text=(value:unknown,max:number):value is string=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
const record=(value:unknown):Record<string,unknown>|null=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;

function slot(value:unknown):PublicSlot|null{
  const s=record(value);
  if(!s||!Number.isInteger(s.dayOfWeek)||(s.dayOfWeek as number)<1||(s.dayOfWeek as number)>7||typeof s.startTime!=='string'||typeof s.endTime!=='string'||!time.test(s.startTime)||!time.test(s.endTime))return null;
  return {dayOfWeek:s.dayOfWeek as number,startTime:s.startTime,endTime:s.endTime};
}
function group(value:unknown):PublicGroup|null{
  const g=record(value);
  if(!g||typeof g.id!=='string'||!uuid.test(g.id)||!text(g.name,500)||typeof g.periodStart!=='string'||typeof g.periodEnd!=='string'||!date.test(g.periodStart)||!date.test(g.periodEnd)||!Array.isArray(g.schedule))return null;
  const schedule=g.schedule.map(slot);
  if(schedule.some(s=>s===null))return null;
  return {id:g.id,name:g.name,periodStart:g.periodStart,periodEnd:g.periodEnd,schedule:schedule as PublicSlot[]};
}
/** Acepta solo la forma pactada; un curso mal formado se omite sin romper la portada. */
export function parsePublicCourses(body:unknown):PublicCourse[]{
  const items=record(record(body)?.data)?.items;
  if(!Array.isArray(items))throw new Error('Respuesta de oferta pública no válida.');
  return items.slice(0,100).flatMap(value=>{
    const c=record(value);
    if(!c||typeof c.id!=='string'||!uuid.test(c.id)||!text(c.name,500)||typeof c.description!=='string'||c.description.length>10000||!Array.isArray(c.groups))return [];
    const groups=c.groups.map(group);
    if(groups.some(g=>g===null))return [];
    return [{id:c.id,name:c.name,description:c.description,groups:groups as PublicGroup[]}];
  });
}

export async function loadPublicCourses(signal:AbortSignal,transport:typeof fetch=fetch):Promise<PublicCourse[]>{
  const response=await transport('/api/v1/public/courses',{method:'GET',credentials:'omit',mode:'same-origin',redirect:'error',headers:{Accept:'application/json'},signal});
  if(!response.ok)throw new Error('Oferta pública no disponible.');
  return parsePublicCourses(await response.json());
}

const strip=(value:string)=>value.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
/** El catálogo no guarda el área: se deduce del nombre para el ícono y el filtro. */
export function areaOf(course:Pick<PublicCourse,'name'|'description'>):Area{
  const value=strip(course.name+' '+course.description);
  if(/anatom|fisiolog|histolog/.test(value))return 'ANATOMIA';
  if(/biolog|celul|genet|microbio/.test(value))return 'BIOLOGIA';
  if(/quimic|bioquim/.test(value))return /bioquim/.test(value)?'BIOLOGIA':'QUIMICA';
  if(/enfermer|primeros auxilios|cuidado/.test(value))return 'ENFERMERIA';
  if(/laborator|clinic[oa] de lab|analisis/.test(value))return 'LABORATORIO';
  return 'MEDICINA';
}
export function shiftOf(slot:PublicSlot):Shift{
  const hour=Number(slot.startTime.slice(0,2));
  return hour<12?'MANANA':hour<18?'TARDE':'NOCHE';
}
export function areaLabel(area:Area):string{return areas.find(a=>a.id===area)!.label;}
export function shiftLabel(shift:Shift):string{return shifts.find(s=>s.id===shift)!.label;}

/** Fecha civil de Lima (YYYY-MM-DD). La reserva se permite antes del día de inicio. */
export function limaToday(now=new Date()):string{
  return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
export function isOpen(groupValue:PublicGroup,today:string):boolean{return groupValue.periodStart>today;}

const months=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const longMonths=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
export function shortDate(value:string):string{const [,m,d]=value.split('-');return `${Number(d)} ${months[Number(m)-1]}`;}
export function longDate(value:string):string{const [,m,d]=value.split('-');return `${Number(d)} de ${longMonths[Number(m)-1]}`;}

export interface Filters { readonly area?:Area; readonly query:string; readonly shift?:Shift; readonly openOnly:boolean }
export function filterCourses(courses:readonly PublicCourse[],filters:Filters,today:string):PublicCourse[]{
  const query=strip(filters.query.trim());
  return courses.flatMap(course=>{
    if(filters.area&&areaOf(course)!==filters.area)return [];
    if(query&&!strip(course.name).includes(query))return [];
    const groups=course.groups.filter(g=>(!filters.openOnly||isOpen(g,today))&&(!filters.shift||g.schedule.some(s=>shiftOf(s)===filters.shift)));
    return groups.length?[{...course,groups}]:[];
  });
}
export interface UpcomingStart { readonly course:PublicCourse; readonly group:PublicGroup; readonly shift?:Shift }
export function upcomingStarts(courses:readonly PublicCourse[],today:string,limit:number):UpcomingStart[]{
  return courses.flatMap(course=>course.groups.filter(g=>isOpen(g,today)).map(g=>({course,group:g,shift:g.schedule[0]?shiftOf(g.schedule[0]):undefined})))
    .sort((a,b)=>a.group.periodStart.localeCompare(b.group.periodStart)||a.course.name.localeCompare(b.course.name,'es')).slice(0,limit);
}
export function nextStart(course:PublicCourse,today:string):string|undefined{
  return course.groups.filter(g=>isOpen(g,today)).map(g=>g.periodStart).sort()[0];
}
