import { mkdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test,expect } from '../support/polish-fixture';
import { longCourseName } from '../support/polish-data';
async function fits(page:Page){
  const result=await page.evaluate(()=>({fits:document.documentElement.scrollWidth<=innerWidth,overflow:[...document.querySelectorAll('.av-mobile-bar *, main *')].filter(element=>element.getBoundingClientRect().right>innerWidth+1).map(element=>({tag:element.tagName,class:element.className,width:element.getBoundingClientRect().width})).slice(0,8)}));
  expect(result.fits,JSON.stringify(result.overflow)).toBe(true);
}
async function capture(page:Page,name:string){
  if(process.env.POLISH_VISUAL_DIR){mkdirSync(process.env.POLISH_VISUAL_DIR,{recursive:true});await page.evaluate(()=>{if(document.activeElement?.tagName==='H1')(document.activeElement as HTMLElement).blur();});await page.screenshot({path:process.env.POLISH_VISUAL_DIR+'/'+name+'-'+page.viewportSize()!.width+'.png',fullPage:true,animations:'disabled'});}
}
test('alumno: dos GET acotados reales, datos propios, destinos y teclado',async({page,context,polish:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const requests:string[]=[];page.on('request',request=>{if(request.url().includes('/api/v1/')&&!request.url().endsWith('/me'))requests.push(request.method()+' '+new URL(request.url()).pathname+new URL(request.url()).search);});
  await page.goto('/inicio');await expect(page.getByRole('heading',{name:'Mis estudios',exact:true})).toBeVisible();
  await expect(page.locator('.av-study-row')).toHaveCount(5);await expect(page.locator('.av-order-row')).toHaveCount(5);
  expect(requests.sort()).toEqual(['GET /api/v1/enrollment/enrollments?page=1&pageSize=5','GET /api/v1/enrollment/orders?page=1&pageSize=5']);
  await expect(page.getByText('Vista parcial · 5 de 7 matrículas',{exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:longCourseName,exact:true})).toBeVisible();
  expect(await page.locator('main').count()).toBe(1);expect(await page.locator('h1').count()).toBe(1);await fits(page);
  await capture(page,'listo');
  if(page.viewportSize()!.width<960){
    const menu=page.getByRole('button',{name:'Menú',exact:true});await expect(page.getByRole('navigation',{name:'Navegación principal'})).toBeHidden();
    await menu.focus();await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Ver matrícula',exact:true})).toBeFocused();
    await menu.focus();await page.keyboard.press('Enter');await page.getByRole('link',{name:'Inicio',exact:true}).focus();await page.keyboard.press('Escape');await expect(menu).toBeFocused();
    await expect(page.getByRole('navigation',{name:'Navegación principal'})).toBeHidden();
  }
  await page.getByRole('link',{name:'Saltar al contenido'}).focus();await page.keyboard.press('Enter');await expect(page.locator('main')).toBeFocused();
  await page.locator('.av-study-row').first().getByRole('link').first().click();await expect(page.getByRole('heading',{name:'Mis matrículas',exact:true})).toBeVisible();
  await page.goto('/inicio');await expect(page.locator('.av-study-row')).toHaveCount(5);
  await page.locator('.av-study-row').first().getByRole('link',{name:'Clases',exact:true}).click();await expect(page.getByRole('heading',{name:'Mis clases',exact:true})).toBeVisible();
});
test('carga/error local y recuperación manual; vacío real de otro titular',async({page,context,polish:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  // Establish positive live data before introducing controlled transport faults.
  await page.goto('/inicio');await expect(page.locator('.av-study-row')).toHaveCount(5);await expect(page.locator('.av-order-row')).toHaveCount(5);
  let release!:()=>void;const held=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/v1/enrollment/enrollments?*',async route=>{await held;await route.continue();});
  await page.route('**/api/v1/enrollment/orders?*',async route=>{await held;await route.continue();});
  await page.reload();await expect(page.getByText('Cargando mis matrículas…',{exact:true})).toBeVisible();await expect(page.getByText('Cargando mis órdenes…',{exact:true})).toBeVisible();await fits(page);await capture(page,'carga');
  release();await page.unrouteAll({behavior:'wait'});await expect(page.locator('.av-study-row')).toHaveCount(5);
  let calls=0;await page.route('**/api/v1/enrollment/orders?*',async route=>{calls++;await route.fulfill({status:503,json:{error:{code:'TEMPORARILY_UNAVAILABLE',message:'Servicio temporalmente no disponible.'}}});});
  await page.reload();await expect(page.getByRole('button',{name:'Reintentar mis órdenes'})).toBeVisible();await expect(page.locator('.av-study-row')).toHaveCount(5);expect(calls).toBe(1);await fits(page);await capture(page,'error');
  await page.unrouteAll();await page.getByRole('button',{name:'Reintentar mis órdenes'}).click();await expect(page.locator('.av-order-row')).toHaveCount(5);
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f.unEnrolledStudent.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  await page.reload();await expect(page.getByText('Aún no tienes matrículas.',{exact:false})).toBeVisible();await expect(page.getByText('Tus órdenes aparecerán aquí',{exact:true})).toBeVisible();await expect(page.locator('.av-study-row')).toHaveCount(0);await expect(page.getByText('Lucía de prueba',{exact:true})).toHaveCount(0);await fits(page);await capture(page,'vacio');
});
test('login real, logout fallido retira ambas secciones; recuperación confirmada',async({page,polish:f})=>{
  await page.goto('/login');await page.getByLabel('Correo',{exact:true}).fill(f.login.studentEmail);await page.getByLabel('Contraseña',{exact:true}).fill(f.login.password);
  await page.getByRole('button',{name:'Iniciar sesión',exact:true}).click();await expect(page.locator('.av-study-row')).toHaveCount(5);
  let calls=0;page.on('request',request=>{if(request.url().includes('/api/v1/enrollment/'))calls++;});
  await page.route('**/api/v1/auth/logout',route=>route.fulfill({status:503,json:{error:{code:'TEMPORARILY_UNAVAILABLE',message:'Servicio temporalmente no disponible.'}}}));
  if(page.viewportSize()!.width<960)await page.getByRole('button',{name:'Menú',exact:true}).click();
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await expect(page.getByRole('heading',{name:'Acceso',exact:true})).toBeVisible();
  await expect(page.locator('.av-study-row')).toHaveCount(0);await expect(page.locator('.av-order-row')).toHaveCount(0);expect(calls).toBe(0);
  await page.getByRole('button',{name:'Volver a comprobar sesión',exact:true}).click();await expect(page.locator('.av-study-row')).toHaveCount(5);expect(calls).toBe(2);
});
test('texto al 200% y permisos reales: alumno ajeno no obtiene la matrícula',async({page,context,polish:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  await page.goto('/inicio');await expect(page.locator('.av-study-row')).toHaveCount(5);
  const href=await page.locator('.av-study-row').first().getByRole('link').first().getAttribute('href');
  await page.addStyleTag({content:'html {font-size:200% !important}'});await fits(page);await expect(page.getByRole('link',{name:'Ver matrícula',exact:true})).toBeVisible();
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f.otherStudent.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const response=await page.request.get('/api/v1/enrollment/enrollments/'+href!.split('/').at(-1));expect(response.status()).toBe(404);
  await page.goto('/admin/cuentas');await expect(page.getByRole('heading',{name:'Acceso no permitido',exact:true})).toBeVisible();
});
