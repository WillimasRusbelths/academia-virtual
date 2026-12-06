import {test,expect} from '../support/polish-fixture';
import {checkReadRecovery,type RecoveryRead} from '../support/polish-recovery';
import {navigateWithin,useIdentity,holdRead} from '../support/polish-races';
import {openPrimaryNavigation} from '../support/accessibility';

test('T043 cambio real de rol revoca sesión y reautenticación confirma nuevo alcance',async({page,context,polish:f})=>{
  test.setTimeout(180000);await useIdentity(context,f.cookieName,f.unEnrolledStudent.secret);
  await page.goto('/inicio');await expect(page.getByRole('heading',{name:'Mis estudios',exact:true})).toBeVisible();
  const changed=await page.request.put('/api/v1/admin/users/'+f.unEnrolledStudent.userId+'/role',{headers:{origin:'http://localhost:5173','x-csrf-protection':'1',cookie:`${f.cookieName}=${f.admin.secret}`},data:{role:'TEACHER'}});
  expect(changed.status()).toBe(200);expect((await page.request.get('/api/v1/me')).status()).toBe(401);
  await navigateWithin(page,'/mis-ordenes');await expect(page).toHaveURL(/\/login$/);
  try{await page.getByLabel('Correo',{exact:true}).fill(f.login.emptyEmail);await page.getByLabel('Contraseña',{exact:true}).fill(f.login.password);}catch{throw new Error('Credenciales de ensayo omitidas.');}
  await page.getByRole('button',{name:'Iniciar sesión',exact:true}).press('Enter');await expect(page.getByRole('heading',{name:'Mi enseñanza',exact:true})).toBeVisible();
  await expect(page.getByText('Aún no tienes grupos asignados.',{exact:true})).toBeVisible();
  await expect(page.locator('.av-study-row,.av-order-row')).toHaveCount(0);
  await navigateWithin(page,'/mis-ordenes');await expect(page.getByRole('heading',{name:'Acceso no permitido',exact:true})).toBeVisible();
});

for(const reason of ['revoked','expired'] as const)test(`T043 sesión ${reason}: servidor rechaza, retira panel y otra cuenta no hereda datos`,async({page,context,polish:f})=>{
  test.setTimeout(180000);await useIdentity(context,f.cookieName,f.student.secret);
  await page.goto('/inicio');await expect(page.locator('.av-study-row')).toHaveCount(5);
  if(reason==='revoked')await f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[f.student.sessionId]);
  else await f.pool.query(`WITH instant AS MATERIALIZED (SELECT clock_timestamp() AS at) UPDATE "Session" SET "createdAt"=instant.at-interval '9 hours',"lastAcceptedAt"=instant.at-interval '9 hours',"absoluteExpiresAt"=instant.at-interval '1 hour' FROM instant WHERE id=$1`,[f.student.sessionId]);
  expect((await page.request.get('/api/v1/me')).status()).toBe(401);
  const writes:string[]=[];page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/v1/')&&r.method()!=='GET')writes.push(r.method());});
  await navigateWithin(page,'/mis-matriculas');await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('.av-app,.av-study-row,.enrollment-card')).toHaveCount(0);
  await useIdentity(context,f.cookieName,f.unEnrolledStudent.secret);await navigateWithin(page,'/inicio');
  await expect(page.getByText('Tus órdenes aparecerán aquí',{exact:true})).toBeVisible();
  await expect(page.getByText('Lucía de prueba',{exact:true})).toHaveCount(0);
  await expect(page.locator('.av-study-row,.av-order-row')).toHaveCount(0);expect(writes).toEqual([]);
});

for(const family of ['orders','materials','classes','offering'] as const)test(`T043 ${family}: respuesta de dominio anterior no cruza cambio de cuenta`,async({page,context,polish:f})=>{
  test.setTimeout(180000);
  const manager=family==='offering',actor=manager?f.admin:f.student;
  const path=family==='orders'?'/mis-ordenes':family==='offering'?'/admin/oferta':'/'+(family==='materials'?'materiales':'clases');
  const endpoint='/api/v1'+({orders:'/enrollment/orders',materials:'/materials/groups',classes:'/classes/groups',offering:'/admin/academic/courses'}[family]);
  await useIdentity(context,f.cookieName,actor.secret);await page.goto(path);await expect(page.locator('main')).not.toContainText(/Cargando|Consultando/);
  await expect(page.getByRole('heading',{level:1})).toBeVisible();
  await navigateWithin(page,'/perfil');await expect(page.getByRole('heading',{name:'Mi perfil'})).toBeVisible();
  const held=await holdRead(page,endpoint);
  try{
    await navigateWithin(page,path);await held.arrived;
    await openPrimaryNavigation(page);await page.getByRole('button',{name:'Cerrar sesión',exact:true}).press('Enter');
    await expect(page.getByRole('heading',{name:'Iniciar sesión',exact:true})).toBeVisible();
    await useIdentity(context,f.cookieName,f.unEnrolledStudent.secret);await navigateWithin(page,'/inicio');
    await expect(page.getByText('Tus órdenes aparecerán aquí',{exact:true})).toBeVisible();held.release();await held.close();
    await expect(page.locator('.enrollment-card,.offering-list li,main a[href*="/grupos/"]')).toHaveCount(0);
    await expect(page.getByText('Lucía de prueba',{exact:true})).toHaveCount(0);expect(held.calls()).toBe(1);
    await navigateWithin(page,path);
    if(manager)await expect(page.getByRole('heading',{name:'Acceso no permitido',exact:true})).toBeVisible();
    else {await expect(page.locator('main')).not.toContainText(/Cargando|Consultando/);await expect(page.locator('.enrollment-card,main a[href*="/grupos/"]')).toHaveCount(0);}
  }finally{await held.close();}
});

test('T038 público: login y recuperación positivos, carga/error/cuota sin reenvío automático',async({page,context,polish:f})=>{
  test.setTimeout(180000);
  const password=page.getByLabel('Contraseña',{exact:true});
  async function credentials(){
    // A failing fill must not serialize a generated credential in the report.
    try{await page.getByLabel('Correo',{exact:true}).fill(f.login.studentEmail);await password.fill(f.login.password);}
    catch{throw new Error('No se pudieron introducir las credenciales sintéticas.');}
  }
  async function login(){
    await credentials();const response=page.waitForResponse(r=>r.url().endsWith('/auth/login')&&r.request().method()==='POST');
    await page.getByRole('button',{name:'Iniciar sesión',exact:true}).press('Enter');expect((await response).status()).toBe(200);
    await expect(page.locator('.av-study-row')).toHaveCount(5);
  }
  await page.goto('/login');await login();await context.clearCookies();await page.goto('/login');
  for(const status of [503,429,401] as const){
    let release!:()=>void,calls=0;const held=new Promise<void>(resolve=>{release=resolve;});
    const endpoint='**/api/v1/auth/login';
    await page.route(endpoint,async route=>{calls++;await held;await route.fulfill({status,headers:status===429?{'Retry-After':'2'}:{},json:{error:{code:status===401?'INVALID_CREDENTIALS':status===429?'RATE_LIMITED':'TEMPORARILY_UNAVAILABLE',message:'PRIVATE_T038_DIAGNOSTIC'}}});});
    try{
      await credentials();await page.getByRole('button',{name:'Iniciar sesión',exact:true}).press('Enter');
      await expect(page.getByRole('button',{name:'Accediendo…',exact:true})).toBeDisabled();expect(await password.inputValue()==='').toBe(true);
      release();await expect(page.getByRole('alert')).toBeVisible();await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByText('PRIVATE_T038_DIAGNOSTIC',{exact:false})).toHaveCount(0);
      if(status===503){await page.getByRole('button',{name:'Reintentar',exact:true}).press('Enter');await expect(password).toBeFocused();}
      await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));expect(calls).toBe(1);
    }finally{release();await page.unroute(endpoint);}
  }
  await login();await context.clearCookies();await page.goto('/recuperar');
  async function forgot(email:string){
    await page.getByLabel('Correo',{exact:true}).fill(email);
    const response=page.waitForResponse(r=>r.url().endsWith('/auth/password/forgot')&&r.request().method()==='POST');
    await page.getByRole('button',{name:'Solicitar instrucciones',exact:true}).press('Enter');return response;
  }
  expect((await forgot(f.login.emptyEmail)).status()).toBe(202);
  await expect(page.getByRole('button',{name:'Solicitar instrucciones',exact:true})).toBeDisabled();
  for(const status of [503,429] as const){
    await page.reload();let release!:()=>void,calls=0;const held=new Promise<void>(resolve=>{release=resolve;});
    const endpoint='**/api/v1/auth/password/forgot';
    await page.route(endpoint,async route=>{calls++;await held;await route.fulfill({status,headers:status===429?{'Retry-After':'2'}:{},json:{error:{code:status===429?'RATE_LIMITED':'TEMPORARILY_UNAVAILABLE',message:'PRIVATE_T038_DIAGNOSTIC'}}});});
    try{
      await page.getByLabel('Correo',{exact:true}).fill(f.login.studentEmail);await page.getByRole('button',{name:'Solicitar instrucciones',exact:true}).press('Enter');
      await expect(page.getByRole('button',{name:'Solicitando…',exact:true})).toBeDisabled();release();
      await expect(page.getByRole('alert')).toBeVisible();await expect(page.getByText('PRIVATE_T038_DIAGNOSTIC',{exact:false})).toHaveCount(0);
      if(status===429)await expect(page.getByRole('button',{name:'Solicitar instrucciones',exact:true})).toBeDisabled();
      await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));expect(calls).toBe(1);
    }finally{release();await page.unroute(endpoint);}
  }
  await page.reload();expect((await forgot(f.login.studentEmail)).status()).toBe(202);
  await expect(page.getByRole('button',{name:'Solicitar instrucciones',exact:true})).toBeDisabled();
});

for(const role of ['STUDENT','TEACHER','ADMIN'] as const)test(`T038 ${role}: lecturas reales, carga retenida y recuperación 503/429/403/404/401`,async({page,context,polish:f})=>{
  test.setTimeout(600000);
  await f.pool.query('INSERT INTO "AcademicSlot" ("groupId","dayOfWeek","startMinute","endMinute") VALUES ($1,1,1080,1140)',[f.groupId]);
  await f.pool.query(`UPDATE "AcademicCourse" SET state='PUBLISHED' WHERE id=$1`,[f.courseId]);
  await f.pool.query(`UPDATE "AcademicGroup" SET state='PUBLISHED',"publishedTeacherUserId"="teacherUserId","publishedTeacherEligibilityVersion"=(SELECT "teacherEligibilityVersion" FROM "User" WHERE id=$2) WHERE id=$1`,[f.groupId,f.teacher.userId]);
  const actor=role==='STUDENT'?f.student:role==='TEACHER'?f.teacher:f.admin;
  await context.addCookies([{name:f.cookieName,value:actor.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const writes:string[]=[];page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/v1/')&&['POST','PUT','PATCH','DELETE'].includes(r.method()))writes.push(r.method()+' '+new URL(r.url()).pathname);});
  const resources:RecoveryRead[]=[
    {name:'materiales/grupos',path:'/materiales',endpoint:'/api/v1/materials/groups',records:'main a[href*="/materiales/grupos/"]'},
    // The real fixture has an authorized group and zero published files. This
    // proves context retirement; file/download positives have their own suite.
    {name:'materiales/detalle',path:'/materiales/grupos/'+f.groupId,endpoint:`/api/v1/materials/groups/${f.groupId}/items`,records:'.materials-page h2'},
    {name:'clases/grupos',path:'/clases',endpoint:'/api/v1/classes/groups',records:'main a[href*="/clases/grupos/"]',...(role==='STUDENT'?{refresh:'Consultar clases'}:{})},
    {name:'clases/sesiones',path:'/clases/grupos/'+f.groupId,endpoint:`/api/v1/classes/groups/${f.groupId}/sessions`,records:'main a[href^="/clases/sesiones/"]',...(role==='STUDENT'?{refresh:'Consultar clases'}:{})},
  ];
  const targets:RecoveryRead[]=role==='STUDENT'?[
    {name:'inicio/matrículas',path:'/inicio',endpoint:'/api/v1/enrollment/enrollments',records:'.av-study-row'},
    {name:'oferta pública',path:'/oferta',endpoint:'/api/v1/academic/courses',records:'.offering-list li',refresh:'Buscar cursos'},
    {name:'mis órdenes',path:'/mis-ordenes',endpoint:'/api/v1/enrollment/orders',records:'.enrollment-card',refresh:'Consultar estado actualizado'},
    {name:'mis matrículas',path:'/mis-matriculas',endpoint:'/api/v1/enrollment/enrollments',records:'.enrollment-card',refresh:'Consultar mis matrículas'},
    ...resources,
  ]:role==='TEACHER'?[
    {name:'inicio/grupos',path:'/inicio',endpoint:'/api/v1/teaching/groups',records:'.av-study-row'},
    {name:'mis grupos',path:'/mis-grupos',endpoint:'/api/v1/teaching/groups',records:'.offering-list li'},
    ...resources,
  ]:[
    {name:'cuentas',path:'/admin/cuentas',endpoint:'/api/v1/admin/users',records:'.account-list li',refresh:'Buscar'},
    {name:'oferta administrativa',path:'/admin/oferta',endpoint:'/api/v1/admin/academic/courses',records:'.offering-list li',refresh:'Buscar cursos'},
    {name:'compromisos',path:'/admin/compromisos',endpoint:'/api/v1/admin/enrollment/orders',records:'.enrollment-card',refresh:'Consultar compromisos e incidencias'},
    ...resources,
  ];
  for(const target of targets)await test.step(target.name,()=>checkReadRecovery(page,target));
  if(role==='ADMIN'){
    await page.goto('/admin/cuentas');await expect(page.locator('.account-list li').first()).toBeVisible();
    await page.getByLabel('Buscar por nombre o correo',{exact:true}).fill('sin-coincidencias-t038');await page.getByRole('button',{name:'Buscar',exact:true}).press('Enter');
    await expect(page.getByText('No hay cuentas que coincidan.',{exact:true})).toBeVisible();await expect(page.locator('.account-list li')).toHaveCount(0);
    await page.goto('/admin/oferta');await expect(page.locator('.offering-list li').first()).toBeVisible();
    await page.getByLabel('Buscar curso por nombre',{exact:true}).fill('sin-coincidencias-t038');await page.getByRole('button',{name:'Buscar cursos',exact:true}).press('Enter');
    await expect(page.getByText('No hay cursos que coincidan.',{exact:true})).toBeVisible();await expect(page.locator('.offering-list li')).toHaveCount(0);
    await page.goto('/admin/compromisos');await expect(page.locator('.enrollment-card').first()).toBeVisible();
    await page.getByLabel('Filtrar órdenes por ID de alumno',{exact:true}).fill(f.unEnrolledStudent.userId);await page.getByRole('button',{name:'Consultar órdenes',exact:true}).press('Enter');
    await expect(page.getByText('No hay órdenes en esta página.',{exact:true})).toBeVisible();
    // This filter is for orders only; global incidents need not be empty.
  }else{
    const empty=role==='STUDENT'?f.unEnrolledStudent:f.previousTeacher;
    await context.clearCookies();await context.addCookies([{name:f.cookieName,value:empty.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
    for(const path of role==='STUDENT'?['/mis-ordenes','/mis-matriculas','/materiales','/clases']:['/mis-grupos','/materiales','/clases']){
      await page.goto(path);await expect(page.locator('main').getByText(/^No (hay|tienes)/).first()).toBeVisible();
      expect(await page.locator('main [role=alert]').allTextContents()).toEqual([]);
      await expect(page.locator('.enrollment-card,.offering-list li,main a[href*="/grupos/"]')).toHaveCount(0);
    }
  }
  expect(writes).toEqual([]);
});
test('docente: una página de grupos, error manual, vacío real y suspensión sin datos',async({page,context,polish:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.teacher.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const reads:string[]=[];page.on('request',r=>{if(r.url().includes('/api/v1/teaching/groups'))reads.push(new URL(r.url()).search);});
  await page.goto('/inicio');await expect(page.locator('.av-study-row')).toHaveCount(5);expect(reads).toEqual(['?page=1&pageSize=5']);
  await page.route('**/api/v1/teaching/groups?*',route=>route.fulfill({status:503,json:{error:{code:'TEMPORARILY_UNAVAILABLE',message:'Servicio temporalmente no disponible.'}}}));
  await page.reload();await expect(page.getByRole('button',{name:'Reintentar mis grupos'})).toBeVisible();await expect(page.locator('.av-study-row')).toHaveCount(0);
  await page.unrouteAll();await page.getByRole('button',{name:'Reintentar mis grupos'}).press('Enter');await expect(page.locator('.av-study-row')).toHaveCount(5);
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f.previousTeacher.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  await page.reload();await expect(page.getByText('Aún no tienes grupos asignados.',{exact:true})).toBeVisible();await expect(page.locator('.av-study-row')).toHaveCount(0);
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f.disabledTeacher.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  await page.goto('/inicio');await expect(page).toHaveURL(/\/login$/);await expect(page.locator('.av-study-row')).toHaveCount(0);
  // Reassignment is checked after a real positive panel, without weakening the API guard.
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f.teacher.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  await page.goto('/inicio');await expect(page.locator('.av-study-row')).toHaveCount(5);
  const visibleIds=await page.locator('.av-study-row h3 a').evaluateAll(links=>links.map(link=>link.getAttribute('href')!.split('/').at(-1)!));
  const reassigned=(await f.pool.query('SELECT id FROM "AcademicGroup" WHERE id=ANY($1::uuid[]) AND state=$2 LIMIT 1',[visibleIds,'DRAFT'])).rows[0].id as string;
  const before=(await f.pool.query('SELECT count(*)::int AS total FROM "AcademicGroup" WHERE "teacherUserId"=$1',[f.teacher.userId])).rows[0].total as number;
  // Only a mutable draft is reassigned: cancelled groups keep their terminal rule.
  await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$1 WHERE id=$2',[f.previousTeacher.userId,reassigned]);
  await page.reload();await expect(page.locator('.av-preview-note')).toHaveText('Vista parcial · 5 de '+(before-1)+' grupos');
  await expect(page.locator('.av-study-row a[href="/mis-grupos/'+reassigned+'"]')).toHaveCount(0);
});
test('admin: cero lecturas de dominio al inicio; alumno/docente denegados antes de leer cuentas',async({page,context,polish:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.admin.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const reads:string[]=[];page.on('request',r=>{const path=new URL(r.url()).pathname;if(path.startsWith('/api/v1/')&&path!=='/api/v1/me')reads.push(path);});
  await page.goto('/inicio');await expect(page.getByRole('heading',{name:'Administración',exact:true})).toBeVisible();expect(reads).toEqual([]);
  // El resumen de matrícula es la única lectura de dominio y solo ocurre bajo demanda.
  await page.getByRole('button',{name:'Consultar resumen',exact:true}).click();await expect(page.getByRole('list',{name:'Indicadores de matrícula',exact:true})).toBeVisible();
  expect(reads).toEqual(['/api/v1/admin/enrollment/summary']);
  const list=await page.request.get('/api/v1/admin/users?page=1&pageSize=5');expect(list.status()).toBe(200);
  const accounts=(await list.json()).data;expect(accounts.items).toHaveLength(5);expect(accounts.total).toBeGreaterThan(5);
  for(const actor of [f.student,f.teacher]){
    await context.clearCookies();await context.addCookies([{name:f.cookieName,value:actor.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
    reads.length=0;await page.goto('/admin/cuentas');await expect(page.getByRole('heading',{name:'Acceso no permitido',exact:true})).toBeVisible();expect(reads).toEqual([]);
  }
});
test('recursos alumno: error recuperable y vacíos reales de clases y materiales',async({page,context,polish:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  for(const resource of ['clases','materiales']){
    await page.goto('/'+resource);await expect(page.locator('main a[href*="/grupos/"]').first()).toBeVisible();
    const endpoint=resource==='clases'?'classes':'materials';
    await page.route(`**/api/v1/${endpoint}/groups?*`,route=>route.fulfill({status:503,json:{error:{code:'TEMPORARILY_UNAVAILABLE',message:'Servicio temporalmente no disponible.'}}}));
    await page.reload();await expect(page.locator('main [role=alert]')).toBeVisible();await expect(page.locator('main a[href*="/grupos/"]')).toHaveCount(0);
    await page.unrouteAll();await page.getByRole('button',{name:resource==='clases'?'Consultar clases':'Reintentar consulta',exact:true}).press('Enter');await expect(page.locator('main a[href*="/grupos/"]').first()).toBeVisible();
  }
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f.unEnrolledStudent.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  await page.goto('/clases');await expect(page.getByText('No tienes grupos con acceso vigente a clases.',{exact:true})).toBeVisible();
  await page.goto('/materiales');await expect(page.getByText('No hay grupos con matrícula vigente en esta página.',{exact:true})).toBeVisible();
});
