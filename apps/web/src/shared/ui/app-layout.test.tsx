import { expect,test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AppLayout } from './app-layout';
import { Page } from './page';
test('marco deja un solo main/h1 y enlaza el disclosure y salto al contenido',()=>{
  const html=renderToStaticMarkup(<AppLayout name="Alumno ficticio" roleLabel="Alumno" location="/inicio" links={[{label:'Inicio',href:'/inicio',icon:'home',active:true}]} onLogout={()=>{}}><Page title="Mis estudios">Contenido</Page></AppLayout>);
  expect(html.match(/<main/g)).toHaveLength(1);expect(html.match(/<h1/g)).toHaveLength(1);expect(html).toContain('Saltar al contenido');expect(html).toContain('aria-controls="av-sidebar"');expect(html).toContain('aria-expanded="false"');expect(html).toContain('aria-current="page"');
});
