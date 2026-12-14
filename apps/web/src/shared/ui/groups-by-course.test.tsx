import { test,expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { GroupsByCourse,groupByCourse } from './groups-by-course';
const items=[{id:'1',name:'Grupo A',courseName:'Anatomía',state:'PUBLISHED'},{id:'2',name:'Grupo A',courseName:'Química',state:'PUBLISHED'},{id:'3',name:'Grupo B',courseName:'Anatomía',state:'CANCELLED'}];
test('agrupa por curso conservando el orden recibido, sin perder grupos',()=>{
  expect(groupByCourse(items).map(c=>[c.courseName,c.groups.map(g=>g.id)])).toEqual([['Anatomía',['1','3']],['Química',['2']]]);
});
test('cada enlace nombra su curso para el lector de pantalla y conserva el aviso histórico',()=>{
  const html=renderToStaticMarkup(<GroupsByCourse items={items} icon="folder" hrefFor={g=>'/materiales/grupos/'+g.id}/>);
  expect(html).toContain('href="/materiales/grupos/3"');expect(html).toContain('2 grupos');expect(html).toContain('Cancelado (histórico)');
  expect(html.match(/<span class="av-sr-only"> · Anatomía<\/span>/g)).toHaveLength(2);
});
