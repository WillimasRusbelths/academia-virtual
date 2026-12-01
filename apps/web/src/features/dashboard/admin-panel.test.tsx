import { test,expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminPanel } from './admin-panel';
test('panel admin presenta destinos recibidos sin crear indicadores o lecturas de dominio',()=>{
  const html=renderToStaticMarkup(<AdminPanel name="Admin" destinations={[{href:'/admin/cuentas',label:'Cuentas',description:'Gestionar acceso'}]}/>);
  expect(html).toContain('href="/admin/cuentas"');expect(html).toContain('No confirma una resolución económica');expect(html).not.toMatch(/ingresos|ocupación|incidencias resueltas/i);
});
