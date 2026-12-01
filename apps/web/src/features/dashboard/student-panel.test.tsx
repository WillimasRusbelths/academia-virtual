import { expect,test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { StudentPanel } from './student-panel';
import type { ReadState,Study } from './types';
const study:Study={id:'e1',courseName:'Arquitectura de software y diseño de sistemas distribuidos para plataformas educativas',groupName:'Grupo A · edición de prueba',state:'ENROLLED',periodStart:'2090-01-02',periodEnd:'2090-03-31',confirmedAt:'2090-01-01',validUntil:'2090-04-01',href:'/mis-matriculas/e1',classesHref:'/clases/grupos/g1',materialsHref:'/materiales/grupos/g1'};
const ready=(items:readonly Study[],total=items.length):ReadState<Study>=>({status:'READY',preview:{items,page:1,pageSize:5,total,destination:'/mis-matriculas'}});
const render=(studies:ReadState<Study>)=>renderToStaticMarkup(<StudentPanel name="Alumno ficticio" studies={studies} orders={{status:'EMPTY',preview:{items:[],total:0,page:1,pageSize:5,destination:'/mis-ordenes'}}} onStudiesRetry={()=>{}} onOrdersRetry={()=>{}}/>);
test('curso largo y repetido conserva matrícula/grupo, total y enlaces vigentes',()=>{
  const html=render(ready([study,{...study,id:'e2',groupName:'Otro grupo',href:'/mis-matriculas/e2'}],8));
  expect(html).toContain(study.courseName);expect(html).toContain('Otro grupo');expect(html).toContain('2 de 8');expect(html).toContain('Vista parcial');expect(html).toContain('href="/mis-matriculas/e2"');expect(html).toContain('href="/clases/grupos/g1"');expect(html).not.toContain('próxima clase');
});
test('histórica no presenta hero ni enlaces a recursos aunque se reciban href accidentales',()=>{
  const html=render(ready([{...study,state:'HISTORICAL'}]));expect(html).toContain('Matrícula histórica');expect(html).not.toContain('href="/clases');expect(html).not.toContain('href="/materiales');expect(html).not.toContain('Ver matrícula');
});
test('carga, vacío y error tienen textos y acciones diferentes; error no implica cero',()=>{
  expect(render({status:'LOADING'})).toContain('Cargando mis matrículas');
  const empty=render({status:'EMPTY',preview:{items:[],total:0,page:1,pageSize:5,destination:'/mis-matriculas'}});expect(empty).toContain('Aún no tienes matrículas');
  const failure=render({status:'ERROR'});expect(failure).toContain('Reintentar mis matrículas');expect(failure).not.toContain('Aún no tienes matrículas');expect(failure).not.toContain('0 de 0');
});
test('orden con pago pendiente conserva su detalle y no crea accesos académicos',()=>{
  const html=renderToStaticMarkup(<StudentPanel name="Alumno ficticio" studies={{status:'EMPTY',preview:{items:[],total:0,page:1,pageSize:5,destination:'/mis-matriculas'}}} orders={{status:'READY',preview:{page:1,pageSize:5,total:1,destination:'/mis-ordenes',items:[{id:'o1',courseNames:['Curso reservado'],state:'RESERVED',paymentState:'PENDING',expiresAt:'2090-01-01T12:00:00Z',href:'/mis-ordenes/o1'}]}}} onStudiesRetry={()=>{}} onOrdersRetry={()=>{}}/>);
  expect(html).toContain('Pago pendiente');expect(html).toContain('href="/mis-ordenes/o1"');expect(html).not.toContain('href="/clases');expect(html).not.toContain('href="/materiales');expect(html).not.toContain('Matrícula vigente');
});
