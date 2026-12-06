import { test,expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminDashboard, AdminPanel } from './admin-panel';
test('panel admin presenta destinos recibidos sin crear indicadores o lecturas de dominio',()=>{
  const html=renderToStaticMarkup(<AdminPanel name="Admin" destinations={[{href:'/admin/cuentas',label:'Cuentas',description:'Gestionar acceso'}]}/>);
  expect(html).toContain('href="/admin/cuentas"');expect(html).toContain('No confirma una resolución económica');expect(html).not.toMatch(/ingresos|ocupación|incidencias resueltas/i);
});
const summary={evaluatedAt:'2026-12-06T15:04:05.123456Z',groupsTotal:3,
  groups:[{groupId:'00000000-0000-4000-8000-000000000001',courseName:'Matemática',groupName:'Grupo A',capacity:30,reserved:10,occupied:20,available:0},
    {groupId:'00000000-0000-4000-8000-000000000002',courseName:'Física',groupName:'Grupo B',capacity:25,reserved:5,occupied:0,available:20}],
  reservations:{active:15,expiringSoon:2,expiringWindowMinutes:10},enrollments:{active:20},incidents:{total:3,withoutFollowUp:1}};
const destinations=[{href:'/admin/cuentas',label:'Cuentas',description:'Gestionar acceso'}];
test('resumen de matrícula muestra indicadores, cupos por grupo y antigüedad declarada',()=>{
  const html=renderToStaticMarkup(<AdminPanel name="Admin" destinations={destinations} summary={{status:'READY',summary}}/>);
  for(const text of ['Reservas vigentes','>15<','Vencen pronto','en 10 min','Matrículas activas','>20<','Incidencias sin seguimiento','de 3 registradas','Matemática','Lleno','2 de 3','2026-12-06 15:04:05','el cupo se decide al reservar'])expect(html).toContain(text);
  expect(html).toContain('av-metric-warning');expect(html).toContain('href="/admin/cuentas"');
});
test('resumen de matrícula: carga y error con reintento sin ocultar los destinos',()=>{
  const loading=renderToStaticMarkup(<AdminPanel name="Admin" destinations={destinations} summary={{status:'LOADING'}}/>);
  expect(loading).toContain('Cargando resumen de matrícula');expect(loading).toContain('aria-busy="true"');
  const failed=renderToStaticMarkup(<AdminPanel name="Admin" destinations={destinations} summary={{status:'ERROR'}}/>);
  expect(failed).toContain('Reintentar resumen');expect(failed).toContain('href="/admin/cuentas"');
});
test('resumen de matrícula: al entrar no consulta nada; ofrece consultarlo bajo demanda',()=>{
  let calls=0;const html=renderToStaticMarkup(<AdminDashboard name="Admin" destinations={destinations} load={()=>{calls++;return Promise.resolve(summary);}}/>);
  expect(calls).toBe(0);expect(html).toContain('Consultar resumen');expect(html).not.toContain('Cargando resumen');expect(html).toContain('href="/admin/cuentas"');
});
test('sin grupos publicados lo dice en lugar de una tabla vacía',()=>{
  const html=renderToStaticMarkup(<AdminPanel name="Admin" destinations={destinations} summary={{status:'READY',summary:{...summary,groups:[],groupsTotal:0}}}/>);
  expect(html).toContain('No hay grupos publicados');expect(html).not.toContain('<table');
});
