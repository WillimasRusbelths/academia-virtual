import { test,expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { TeacherPanel } from './teacher-panel';
import type { ReadState,TeachingPreview } from './types';
const render=(groups:ReadState<TeachingPreview>)=>renderToStaticMarkup(<TeacherPanel name="Docente" groups={groups} onRetry={()=>{}}/>);
test('el fallo no se transforma en ausencia de asignaciones y ofrece recuperación manual',()=>{
  expect(render({status:'ERROR'})).toContain('Reintentar mis grupos');expect(render({status:'ERROR'})).not.toContain('Aún no tienes');
  expect(render({status:'EMPTY'})).toContain('Aún no tienes grupos');expect(render({status:'DENIED'})).not.toContain('href="/materiales/grupos');
});
test('conserva máximo nullable, estado, horario y alcance parcial sin fabricar ocupación',()=>{
  const html=render({status:'READY',preview:{page:1,pageSize:5,total:8,destination:'/mis-grupos',items:[{id:'g',name:'Grupo',courseName:'Curso extenso',state:'WITHDRAWN',periodStart:null,periodEnd:null,capacity:null,schedule:[],href:'/mis-grupos/g',materialsHref:'/materiales/grupos/g',classesHref:'/clases/grupos/g'}]}});
  expect(html).toContain('1 de 8 grupos');expect(html).toContain('Retirado');expect(html).toContain('Capacidad máxima: Sin configurar');expect(html).not.toContain('inscritos');expect(html).not.toContain('/admin');
});
test('próximo horario: usa solo grupos publicados y la hora de Lima, sin afirmar asistencia',async()=>{
  const {nextSlot}=await import('./teacher-panel');
  const group=(id:string,state:string,schedule:{dayOfWeek:number;startTime:string;endTime:string}[]):TeachingPreview=>({id,name:'Grupo '+id,courseName:'Curso '+id,state,periodStart:'2027-01-15',periodEnd:'2027-06-30',capacity:30,schedule,href:'/mis-grupos/'+id,materialsHref:'/materiales/grupos/'+id,classesHref:'/clases/grupos/'+id});
  const items=[group('a','PUBLISHED',[{dayOfWeek:1,startTime:'08:00',endTime:'10:00'}]),group('b','DRAFT',[{dayOfWeek:3,startTime:'09:00',endTime:'11:00'}]),group('c','PUBLISHED',[{dayOfWeek:4,startTime:'19:00',endTime:'21:00'}])];
  // Miércoles 10 de marzo de 2027, 12:00 en Lima (17:00 UTC): el borrador del miércoles no cuenta.
  const wednesday=new Date('2027-03-10T17:00:00Z');
  expect(nextSlot(items,wednesday)?.group.id).toBe('c');
  // Jueves 20:00 en Lima: el jueves ya empezó, el siguiente es el lunes.
  expect(nextSlot(items,new Date('2027-03-12T01:00:00Z'))?.group.id).toBe('a');
  const html=renderToStaticMarkup(<TeacherPanel name="Docente" groups={{status:'READY',preview:{page:1,pageSize:5,total:3,destination:'/mis-grupos',items}}} onRetry={()=>{}} now={wednesday}/>);
  expect(html).toContain('TU PRÓXIMO HORARIO');expect(html).toContain('jueves');expect(html).toContain('href="/clases/grupos/c"');expect(html).not.toMatch(/inscritos|asistentes|disponibles: \d/i);
  expect(renderToStaticMarkup(<TeacherPanel name="Docente" groups={{status:'READY',preview:{page:1,pageSize:5,total:1,destination:'/mis-grupos',items:[items[1]]}}} onRetry={()=>{}}/>)).not.toContain('TU PRÓXIMO HORARIO');
});
