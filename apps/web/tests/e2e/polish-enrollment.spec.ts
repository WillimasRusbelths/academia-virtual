import { test,expect } from '../support/enrollment-reservation-fixture';
import type { Page } from '@playwright/test';
async function fits(page:Page){expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);}
test('la respuesta de órdenes conserva el enlace elegido con teclado durante la carga',async({page,context,enrollment:f})=>{
  await context.addCookies([{name:'av_session_dev',value:f.actors.owner.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  let release!:()=>void;
  const held=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/v1/enrollment/orders/current',async route=>{await held;await route.continue();});
  try{
    await page.goto('/mis-ordenes');
    await expect(page.getByText('Consultando información…',{exact:true})).toBeVisible();
    const link=page.locator('main').getByRole('link',{name:'Mis matrículas',exact:true});
    for(let i=0;i<20&&!await link.evaluate(element=>element===document.activeElement);i++)await page.keyboard.press('Tab');
    await expect(link).toBeFocused();
    release();
    await expect(page.getByText('No hay órdenes en esta página.',{exact:true})).toBeVisible();
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading',{name:'Mis matrículas',exact:true})).toBeVisible();
    await expect(page.getByText('No hay matrículas en esta página.',{exact:true})).toBeVisible();
  }finally{release();await page.unrouteAll({behavior:'wait'});}
});
test('prioridad alumno: login → inicio → cupos/reserva → órdenes → matrículas; búsqueda vacía',async({page,enrollment:f,reservation})=>{
  await reservation.seed('PRICED');
  const account=f.account('STUDENT');
  await page.goto('/login');
  await page.getByLabel('Correo',{exact:true}).fill(account.email);await page.getByLabel('Contraseña',{exact:true}).fill(account.password);
  await page.getByRole('button',{name:'Iniciar sesión',exact:true}).focus();await page.keyboard.press('Enter');
  await expect(page.getByRole('heading',{name:'Mis estudios',exact:true})).toBeVisible();await fits(page);
  const nav=page.getByRole('navigation',{name:'Navegación principal'});
  if(page.viewportSize()!.width<960)await page.getByRole('button',{name:'Menú',exact:true}).click();
  await nav.getByRole('link',{name:'Reservar cursos',exact:true}).focus();await page.keyboard.press('Enter');
  await expect(page.getByRole('heading',{name:'Reservar cursos',exact:true})).toBeFocused();
  const choice=page.getByRole('checkbox',{name:/Seleccionar Grupo ficticio visible/});
  await expect(choice).toBeEnabled();await fits(page);
  // Real inventory and SQL establish a positive path before the empty search.
  const inventory=await page.request.get('/api/v1/enrollment/offerings');expect(inventory.status()).toBe(200);
  await page.getByLabel('Buscar curso o grupo').fill('ningun-curso-coincide-006');await page.getByRole('button',{name:'Buscar',exact:true}).press('Enter');
  await expect(page.getByText('No hay grupos disponibles para esta consulta.',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Previsualizar selección'})).toBeDisabled();
  await page.getByLabel('Buscar curso o grupo').fill('');await page.getByRole('button',{name:'Buscar',exact:true}).press('Enter');
  await expect(choice).toBeEnabled();await choice.focus();await page.keyboard.press('Space');
  await page.getByRole('button',{name:'Previsualizar selección'}).press('Enter');await expect(page.getByText('Total orientativo: PEN 125.00')).toBeVisible();
  await page.getByRole('checkbox',{name:/Confirmo el conjunto/}).focus();await page.keyboard.press('Space');
  await page.getByRole('button',{name:'Confirmar solicitud de reserva'}).press('Enter');
  await expect.poll(async()=>(await f.context.database.pool.query('SELECT state FROM "ReservationRequest" WHERE "studentId"=$1',[f.actors.owner.id])).rows[0]?.state).toBe('CONFIRMED');
  await page.getByRole('button',{name:'Consultar estado de la solicitud',exact:true}).press('Enter');
  await page.getByRole('link',{name:'Consultar orden confirmada',exact:true}).press('Enter');
  await expect(page.getByRole('heading',{name:'Detalle original de la orden',exact:true})).toBeVisible();await fits(page);
  await page.locator('main').getByRole('link',{name:'Mis órdenes',exact:true}).press('Enter');
  await expect(page.getByRole('heading',{name:'Mis órdenes y solicitudes',exact:true})).toBeVisible();
  await page.locator('main').getByRole('link',{name:'Mis matrículas',exact:true}).press('Enter');
  await expect(page.getByRole('heading',{name:'Mis matrículas',exact:true})).toBeVisible();
  await expect(page.getByText('No hay matrículas en esta página.',{exact:true})).toBeVisible();
  // A reservation does not confer academic access or become a payment.
  expect((await f.context.database.pool.query('SELECT count(*)::int AS n FROM "Enrollment" WHERE "studentId"=$1',[f.actors.owner.id])).rows[0].n).toBe(0);
  await page.addStyleTag({content:'html {font-size:200% !important}'});await fits(page);
});
test('inventario: carga retira resultados; error de lectura y recuperación no reservan',async({page,context,enrollment:f,reservation})=>{
  await reservation.seed('PRICED');
  await context.addCookies([{name:'av_session_dev',value:f.actors.owner.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  await page.goto('/reservar');await expect(page.locator('.enrollment-card')).toHaveCount(1);
  let release!:()=>void;const held=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/v1/enrollment/offerings?*',async route=>{await held;await route.continue();});
  await page.getByRole('button',{name:'Buscar',exact:true}).press('Enter');await expect(page.getByText('Consultando información…',{exact:true})).toBeVisible();
  await expect(page.locator('.enrollment-card')).toHaveCount(0);await fits(page);release();await page.unrouteAll({behavior:'wait'});await expect(page.locator('.enrollment-card')).toHaveCount(1);
  await page.route('**/api/v1/enrollment/offerings?*',route=>route.fulfill({status:503,json:{error:{code:'TEMPORARILY_UNAVAILABLE',message:'Servicio temporalmente no disponible.'}}}));
  await page.getByRole('button',{name:'Buscar',exact:true}).press('Enter');await expect(page.locator('main [role=alert]')).toContainText('Resultado incierto');
  await expect(page.locator('.enrollment-card')).toHaveCount(0);await page.unrouteAll();
  await page.getByRole('button',{name:'Buscar',exact:true}).press('Enter');await expect(page.locator('.enrollment-card')).toHaveCount(1);
  expect((await f.context.database.pool.query('SELECT count(*)::int AS n FROM "ReservationRequest"')).rows[0].n).toBe(0);
});
