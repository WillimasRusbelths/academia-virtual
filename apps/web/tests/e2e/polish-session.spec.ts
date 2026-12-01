import {test,expect} from '../support/polish-fixture';
test('sesión en carga/error: cero lecturas de dominio y recuperación explícita',async({page,context,polish:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  expect((await page.request.get('/api/v1/me')).status()).toBe(200);
  let release!:()=>void;const held=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/v1/me',async route=>{await held;await route.fulfill({status:503,json:{error:{code:'TEMPORARILY_UNAVAILABLE',message:'Servicio temporalmente no disponible.'}}});});
  const reads:string[]=[];page.on('request',r=>{if(r.url().includes('/api/v1/enrollment/'))reads.push(r.url());});
  await page.goto('/inicio');await expect(page.getByText('Consultando sesión…',{exact:true})).toBeVisible();expect(reads).toEqual([]);await expect(page.locator('.av-study-row')).toHaveCount(0);
  release();await expect(page.getByRole('alert')).toBeVisible();expect(reads).toEqual([]);await page.unrouteAll();
  await page.getByRole('button',{name:'Reintentar',exact:true}).press('Enter');await expect(page.locator('.av-study-row')).toHaveCount(5);expect(reads).toHaveLength(2);
});
test('respuesta /me anterior no restaura identidad tras login de otra cuenta',async({page,context,polish:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  let release!:()=>void;const held=new Promise<void>(resolve=>{release=resolve;});let intercepted=false;
  await page.route('**/api/v1/me',async route=>{
    if(intercepted){await route.continue();return;}intercepted=true;
    const old=await route.fetch();expect(old.status()).toBe(200);await held;
    await route.fulfill({response:old}).catch(()=>undefined);
  });
  await page.goto('/inicio');await expect(page.getByText('Consultando sesión…',{exact:true})).toBeVisible();
  await page.evaluate(()=>{history.pushState(null,'','/login');window.dispatchEvent(new Event('av:navigation'));});
  await page.getByLabel('Correo',{exact:true}).fill(f.login.emptyEmail);await page.getByLabel('Contraseña',{exact:true}).fill(f.login.password);await page.getByRole('button',{name:'Iniciar sesión',exact:true}).press('Enter');
  await expect(page.getByText('Tus órdenes aparecerán aquí',{exact:true})).toBeVisible();release();await page.unrouteAll({behavior:'wait'});
  await expect(page.locator('.av-study-row')).toHaveCount(0);await expect(page.getByText('Lucía de prueba',{exact:true})).toHaveCount(0);
});
