import {test,expect} from '../support/polish-fixture';
import {measureRenderedContrast,assertRenderedContrast,assertHoveredContrast} from '../support/polish-accessibility';
import {polishPages,publicPages} from '../support/polish-pages';
import {openPrimaryNavigation,keyboardTo} from '../support/accessibility';

test('T040 método: gradiente, alfa, opacidad de grupo, campos y fallo conocido',async({page})=>{
  await page.setContent(`<style>body{margin:30px;background:white;color:#000;font:16px Arial}p{width:220px;padding:10px}input{padding:8px;border:1px solid #555;background:white;color:#222}input::placeholder{color:#555;opacity:1}</style>
    <p id="opaque">Texto opaco</p><p id="gradient" style="background:linear-gradient(90deg,#fff,#ddd)">Gradiente</p>
    <p id="alpha" style="color:rgba(0,0,0,.5)">Alfa</p><div style="background:#ddd;opacity:.5"><p id="group" style="color:#000">Grupo</p></div>
    <p id="bad" style="color:#eee">Fallo conocido</p><p id="white" style="color:white">Fallo blanco conocido</p><input id="value" value="Muestra sintética"><input id="placeholder" placeholder="Muestra sintética">`);
  const result=await measureRenderedContrast(page,{focus:false});
  const sample=(id:string)=>result.samples.find(s=>s.element.includes('#'+id)&&['text','value','placeholder'].includes(s.kind))!;
  expect(sample('opaque').ratio).toBe(21);expect(sample('gradient').ratio).toBeGreaterThan(14);expect(sample('gradient').ratio).toBeLessThan(21);
  expect(sample('alpha').foreground).toEqual([127,127,127]);expect(sample('alpha').ratio).toBeGreaterThan(3.9);expect(sample('alpha').ratio).toBeLessThan(4.1);
  // Group compositing can quantize intermediate surfaces by one byte. This is
  // calibration tolerance only; product contrast thresholds are never rounded.
  expect(sample('group').foreground.every(channel=>Math.abs(channel-127)<=1)).toBe(true);expect(sample('group').background.every(channel=>Math.abs(channel-238)<=1)).toBe(true);
  expect(sample('bad').ratio).toBeLessThan(1.2);expect(sample('value').ratio).toBeGreaterThan(15);expect(sample('placeholder').ratio).toBeGreaterThan(7);
  expect(sample('white').ratio).toBe(1);
  expect(await page.locator('[data-av-contrast-id],[data-av-contrast-probe],[data-av-contrast-style]').count()).toBe(0);
  expect(await page.locator('#group').getAttribute('style')).toBe('color:#000');
  await page.setContent('<style>body{margin:30px;background:white}button{background:white;color:black;padding:12px;border:1px solid black}button:focus-visible{outline:3px solid #eee;outline-offset:4px}</style><button id="focus">Control sintético</button>');
  await keyboardTo(page,page.locator('#focus'));
  const lowFocus=await measureRenderedContrast(page,{currentFocusOnly:true});
  expect(lowFocus.samples.filter(s=>s.kind==='focus').length).toBeGreaterThan(0);expect(lowFocus.samples.filter(s=>s.kind==='focus').every(s=>s.ratio<1.2)).toBe(true);
  await page.locator('#focus').evaluate(element=>{(element as HTMLElement).style.outlineColor='black';});
  const highFocus=await measureRenderedContrast(page,{currentFocusOnly:true});
  expect(highFocus.samples.filter(s=>s.kind==='focus').length).toBeGreaterThan(0);expect(highFocus.samples.filter(s=>s.kind==='focus').every(s=>s.ratio===21)).toBe(true);
  await page.setContent('<style>body{margin:30px;background:white;font:16px Arial}p{margin:0;width:140px;line-height:30px;color:white;background:black}</style><p id="partial">Texto visible</p><div style="position:fixed;inset:0 auto auto 0;width:200px;height:45px;background:white;z-index:100"></div>');
  const partial=await measureRenderedContrast(page,{focus:false});
  expect(partial.samples.filter(s=>s.element.includes('#partial')).length).toBeGreaterThan(0);expect(partial.samples.filter(s=>s.element.includes('#partial')).every(s=>s.ratio===21)).toBe(true);
});

test('T040 público: todas las pantallas, validación, errores y foco',async({page,polish:f})=>{
  test.setTimeout(600000);
  for(const path of publicPages){await page.goto(path);await expect(page.getByRole('heading',{level:1})).toBeVisible();await assertRenderedContrast(page,'public:'+path+':normal');}
  await page.goto('/login');await assertHoveredContrast(page,'main button[type=submit]','public:login:hover');
  await page.goto('/login');await page.getByRole('button',{name:'Iniciar sesión',exact:true}).press('Enter');
  await expect(page.locator('[aria-invalid=true]').first()).toBeVisible();await assertRenderedContrast(page,'public:login:validation');
  for(const status of [503,429,401]){
    await page.route('**/api/v1/auth/login',route=>route.fulfill({status,headers:status===429?{'Retry-After':'2'}:{},json:{error:{code:status===401?'INVALID_CREDENTIALS':status===429?'RATE_LIMITED':'TEMPORARILY_UNAVAILABLE',message:'PRIVATE_T040_DIAGNOSTIC'}}}));
    await page.getByLabel('Correo',{exact:true}).fill(f.login.studentEmail);
    try{await page.getByLabel('Contraseña',{exact:true}).fill(f.login.password);}catch{throw new Error('No se pudo completar el acceso sintético.');}
    await page.getByRole('button',{name:'Iniciar sesión',exact:true}).press('Enter');await expect(page.getByRole('alert')).toBeVisible();
    await assertRenderedContrast(page,'public:login:'+status);await page.unrouteAll();
  }
  await page.goto('/registro');await page.getByRole('button',{name:'Crear cuenta',exact:true}).press('Enter');await expect(page.getByRole('alert')).toBeVisible();await assertRenderedContrast(page,'public:register:validation');
  for(const status of [503,429] as const){
    await page.goto('/recuperar');await page.route('**/api/v1/auth/password/forgot',route=>route.fulfill({status,headers:status===429?{'Retry-After':'60'}:{},json:{error:{code:status===429?'RATE_LIMITED':'TEMPORARILY_UNAVAILABLE',message:'PRIVATE_T040_DIAGNOSTIC'}}}));
    await page.getByLabel('Correo',{exact:true}).fill(f.login.studentEmail);await page.getByRole('button',{name:'Solicitar instrucciones',exact:true}).press('Enter');await expect(page.getByRole('alert')).toBeVisible();
    await assertRenderedContrast(page,'public:forgot:'+status);await page.unrouteAll();
  }
  await page.goto('/recuperar');await page.getByLabel('Correo',{exact:true}).fill(f.login.studentEmail);
  const sent=page.waitForResponse(r=>r.url().endsWith('/auth/password/forgot'));await page.getByRole('button',{name:'Solicitar instrucciones',exact:true}).press('Enter');expect((await sent).status()).toBe(202);
  await expect(page.getByRole('button',{name:'Solicitar instrucciones',exact:true})).toBeDisabled();await assertRenderedContrast(page,'public:forgot:accepted');
  await page.goto('/login');const enlarged=await page.addStyleTag({content:'html {font-size:200% !important}'});await assertRenderedContrast(page,'public:login:text-200');await enlarged.evaluate(e=>{e.parentNode?.removeChild(e);});
});

for(const role of ['STUDENT','TEACHER','ADMIN'] as const)test(`T040 ${role}: todas las pantallas y navegación con pintura real`,async({page,context,polish:f})=>{
  test.setTimeout(900000);
  await f.pool.query('INSERT INTO "AcademicSlot" ("groupId","dayOfWeek","startMinute","endMinute") VALUES ($1,1,1080,1140)',[f.groupId]);
  await f.pool.query(`UPDATE "AcademicCourse" SET state='PUBLISHED' WHERE id=$1`,[f.courseId]);
  await f.pool.query(`UPDATE "AcademicGroup" SET state='PUBLISHED',"publishedTeacherUserId"="teacherUserId","publishedTeacherEligibilityVersion"=(SELECT "teacherEligibilityVersion" FROM "User" WHERE id=$2) WHERE id=$1`,[f.groupId,f.teacher.userId]);
  const orderId=(await f.pool.query('SELECT o.id FROM "EnrollmentOrder" o JOIN "EnrollmentOrderItem" i ON i."orderId"=o.id WHERE o."studentId"=$1 AND i."groupId"=$2',[f.student.userId,f.groupId])).rows[0].id as string;
  const enrollmentId=(await f.pool.query('SELECT id FROM "Enrollment" WHERE "studentId"=$1 AND "groupId"=$2',[f.student.userId,f.groupId])).rows[0].id as string;
  const incidentId=(await f.pool.query('SELECT id FROM "PaymentIncident" ORDER BY id LIMIT 1')).rows[0].id as string;
  const actor=role==='STUDENT'?f.student:role==='TEACHER'?f.teacher:f.admin;
  await context.addCookies([{name:f.cookieName,value:actor.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const writes:string[]=[];page.on('request',r=>{const path=new URL(r.url()).pathname;if(path.startsWith('/api/v1/')&&['POST','PUT','PATCH','DELETE'].includes(r.method())&&!path.endsWith('/socket-tickets'))writes.push(r.method()+' '+path);});
  const paths=polishPages(role,{courseId:f.courseId,groupId:f.groupId,classId:f.live.id,accountId:f.teacher.userId,orderId,enrollmentId,incidentId});
  for(const path of paths){
    await page.goto(path);await expect(page.getByRole('heading',{level:1})).toBeVisible();await expect(page.locator('main')).not.toContainText(/Consultando|Cargando/);
    expect(await page.locator('main [role=alert]').allTextContents()).toEqual([]);
    await assertRenderedContrast(page,role+':'+path.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g,':id')+':normal');
    if(role==='STUDENT'&&path==='/inicio'){
      await assertHoveredContrast(page,'.av-course-hero .av-button','STUDENT:hero:hover');await assertHoveredContrast(page,'.av-record-title','STUDENT:record:hover');
    }
  }
  if(role==='ADMIN'){
    await page.goto('/admin/oferta/cursos/'+f.courseId);await page.getByRole('button',{name:'Crear grupo',exact:true}).press('Enter');
    await expect(page.getByRole('form',{name:'Crear grupo'})).toBeVisible();await expect(page.locator('main')).not.toContainText(/Consultando|Cargando/);
    const form=await assertRenderedContrast(page,'ADMIN:group:new-form');expect(form.samples.some(s=>s.kind==='placeholder'&&!s.exempt)).toBe(true);
    await page.getByRole('button',{name:'Guardar grupo',exact:true}).press('Enter');await expect(page.locator('[aria-invalid=true]').first()).toBeVisible();
    await assertRenderedContrast(page,'ADMIN:group:validation');
  }
  await page.goto('/inicio');await expect(page.locator('main')).not.toContainText(/Consultando|Cargando/);await openPrimaryNavigation(page);
  await assertRenderedContrast(page,role+':shell:menu-open');
  await assertHoveredContrast(page,'.av-sidebar nav a[aria-current=page]',role+':shell:active-hover');
  await assertHoveredContrast(page,'.av-sidebar nav a:not([aria-current])',role+':shell:link-hover');
  await assertHoveredContrast(page,'.av-logout',role+':shell:logout-hover');
  await keyboardTo(page,page.locator('.av-skip'));const skip=await assertRenderedContrast(page,role+':shell:skip-focus',{currentFocusOnly:true});expect(skip.samples.some(s=>s.kind==='focus'&&s.element.includes('av-skip'))).toBe(true);
  await page.locator('.av-skip').press('Enter');await expect(page.locator('#contenido')).toBeFocused();const main=await assertRenderedContrast(page,role+':shell:main-focus',{currentFocusOnly:true});expect(main.samples.some(s=>s.kind==='focus'&&s.element.startsWith('main'))).toBe(true);
  const enlarged=await page.addStyleTag({content:'html {font-size:200% !important}'});await assertRenderedContrast(page,role+':shell:text-200');await enlarged.evaluate(e=>{e.parentNode?.removeChild(e);});
  expect(writes).toEqual([]);
});
