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
