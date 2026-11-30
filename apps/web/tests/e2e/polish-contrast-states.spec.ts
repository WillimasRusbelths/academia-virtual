import {test,expect} from '../support/polish-fixture';
import {assertRenderedContrast} from '../support/polish-accessibility';
import {readFailure} from '../support/polish-recovery';
import type {Request} from '@playwright/test';

for(const role of ['STUDENT','TEACHER','ADMIN'] as const)test(`T040 ${role}: carga, errores aplicables, vacío y controles recuperables`,async({page,context,polish:f})=>{
  test.setTimeout(900000);
  const actor=role==='STUDENT'?f.student:role==='TEACHER'?f.teacher:f.admin;
  await context.addCookies([{name:f.cookieName,value:actor.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const targets:readonly [string,string,readonly (401|403|404|429|503)[]][]=role==='STUDENT'?[
    ['/inicio','/enrollment/enrollments',[503]],['/oferta','/academic/courses',[503,429,404]],['/reservar','/enrollment/offerings',[503]],
    ['/mis-ordenes','/enrollment/orders',[503,403,404]],['/mis-matriculas','/enrollment/enrollments',[503]],
    ['/materiales','/materials/groups',[503]],['/materiales/grupos/'+f.groupId,`/materials/groups/${f.groupId}/items`,[503,403]],
    ['/clases','/classes/groups',[503]],['/clases/grupos/'+f.groupId,`/classes/groups/${f.groupId}/sessions`,[503,404]],
  ]:role==='TEACHER'?[
    ['/inicio','/teaching/groups',[503,403]],['/mis-grupos','/teaching/groups',[503]],
    ['/materiales/grupos/'+f.groupId,`/materials/groups/${f.groupId}/items`,[503,403]],['/clases/grupos/'+f.groupId,`/classes/groups/${f.groupId}/sessions`,[503,404]],
  ]:[
    ['/admin/cuentas','/admin/users',[503,429,403]],['/admin/oferta','/admin/academic/courses',[503]],['/admin/compromisos','/admin/enrollment/orders',[503,403]],
    ['/materiales/grupos/'+f.groupId,`/materials/groups/${f.groupId}/items`,[503]],['/clases/grupos/'+f.groupId,`/classes/groups/${f.groupId}/sessions`,[503]],
  ];
  const writes:string[]=[];page.on('request',r=>{const path=new URL(r.url()).pathname;if(path.startsWith('/api/v1/')&&r.method()!=='GET')writes.push(r.method()+' '+path);});
  const pending=new Set<Request>();page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/v1/'))pending.add(r);});page.on('requestfinished',r=>pending.delete(r));page.on('requestfailed',r=>pending.delete(r));
  for(const [path,endpoint,statuses] of targets)for(const status of statuses){
    // A confirmed reservation intentionally takes precedence over inventory's
    // read notice. Use an actual account without a prior intent for that load.
    const current=path==='/reservar'?f.unEnrolledStudent:actor;
    await context.clearCookies();await context.addCookies([{name:f.cookieName,value:current.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
    const url='/api/v1'+endpoint,matches=(u:URL)=>u.pathname===url;
    const positive=page.waitForResponse(r=>new URL(r.url()).pathname===url);await page.goto(path);expect((await positive).status()).toBe(200);
    await expect(page.locator('main')).not.toContainText(/Consultando|Cargando/);expect(await page.locator('main [role=alert]').allTextContents()).toEqual([]);
    let release!:()=>void,arrive!:()=>void,done!:()=>void;const held=new Promise<void>(resolve=>{release=resolve;}),arrived=new Promise<void>(resolve=>{arrive=resolve;}),finished=new Promise<void>(resolve=>{done=resolve;});let calls=0;
    await page.route(matches,async route=>{calls++;try{const actual=await route.fetch();expect(actual.status()).toBe(200);arrive();await held;await readFailure(route,status);}finally{done();}});
    try{
      await page.reload();await arrived;await expect.poll(()=>[...pending].filter(r=>new URL(r.url()).pathname!==url).length).toBe(0);
      await expect(page.locator('main [role=status]').filter({hasText:/Consultando|Cargando/}).first(),path+':'+status+' loading').toBeVisible();
      const scene=role+':'+path.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g,':id');
      if(status===503)await assertRenderedContrast(page,scene+':loading',{focus:false});
      release();await expect(page.locator('main [role=alert],main [role=status]').filter({hasText:/acceso|permiso|no encontrad|no disponible|incierto|error|espera|no se pudieron|no se pudo|temporalmente|inténtalo/i}).first()).toBeVisible();
      await assertRenderedContrast(page,scene+':'+status);expect(calls).toBe(1);
    }finally{release();if(calls)await finished;await page.unroute(matches);}
  }
  // The global gate has a different frame than a domain's local error.
  await page.goto('/inicio');await expect(page.getByRole('heading',{level:1})).toBeVisible();
  await page.route('**/api/v1/me',route=>readFailure(route,503));await page.reload();await expect(page.getByRole('alert')).toBeVisible();
  await assertRenderedContrast(page,role+':session:503');await page.unrouteAll();
  await page.route('**/api/v1/me',route=>readFailure(route,401));await page.reload();await expect(page).toHaveURL(/\/login$/);
  await assertRenderedContrast(page,role+':session:401');await page.unrouteAll();
  if(role!=='ADMIN'){
    const empty=role==='STUDENT'?f.unEnrolledStudent:f.previousTeacher;
    await context.clearCookies();await context.addCookies([{name:f.cookieName,value:empty.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
    for(const path of role==='STUDENT'?['/inicio','/mis-ordenes','/mis-matriculas','/materiales','/clases']:['/inicio','/mis-grupos','/materiales','/clases']){
      await page.goto(path);await expect(page.getByRole('heading',{level:1})).toBeVisible();await expect(page.locator('main')).not.toContainText(/Consultando|Cargando/);
      expect(await page.locator('main [role=alert]').allTextContents()).toEqual([]);await assertRenderedContrast(page,role+':'+path+':empty');
    }
  }else{
    await page.goto('/admin/cuentas');await expect(page.locator('.account-list li').first()).toBeVisible();
    await page.getByLabel('Buscar por nombre o correo',{exact:true}).fill('sin-resultados-t040');await page.getByRole('button',{name:'Buscar',exact:true}).press('Enter');
    await expect(page.getByText('No hay cuentas que coincidan.',{exact:true})).toBeVisible();await assertRenderedContrast(page,'ADMIN:accounts:empty');
  }
  expect(writes).toEqual([]);
});
