import {test,expect} from '../support/polish-fixture';
import {publicPages,polishPages} from '../support/polish-pages';
import {checkSemantics} from '../support/polish-semantics';
import {readFailure} from '../support/polish-recovery';

test('T042 público: estructura, formularios y lectura computada',async({page,polish})=>{
  expect(polish.courseId).toBeTruthy();
  for(const path of publicPages){await page.goto(path);await expect(page.getByRole('heading',{level:1})).toBeVisible();await checkSemantics(page,'PUBLIC:'+path);}
  await page.goto('/login');await page.getByLabel('Correo',{exact:true}).fill('correo-invalido');
  await page.getByRole('button',{name:'Iniciar sesión',exact:true}).press('Enter');
  await expect(page.getByLabel('Correo',{exact:true})).toHaveAttribute('aria-invalid','true');
  await expect(page.getByLabel('Correo',{exact:true})).toHaveAccessibleDescription('Introduce un correo válido.');
  await expect(page.getByLabel('Correo',{exact:true})).toBeFocused();
  expect(await page.getByLabel('Correo',{exact:true}).evaluate((e:HTMLInputElement)=>e.validity.typeMismatch)).toBe(true);
  await checkSemantics(page,'PUBLIC:login:native-validation');
  await page.goto('/ruta-inexistente-t042');await expect(page.getByRole('heading',{name:'Página no disponible'})).toBeVisible();await checkSemantics(page,'PUBLIC:not-found');
});
test('T042 público: ramas con fragmento sintético y errores de campo sin enviar',async({page,polish})=>{
  expect(polish.courseId).toBeTruthy();
  const posts:string[]=[];page.on('request',r=>{if(r.method()==='POST')posts.push(new URL(r.url()).pathname);});
  // Only activate the existing local branch. This is not an issued/usable link
  // and no confirmation/reset command is sent or credited as a successful reset.
  await page.goto('/restablecer#'+'A'.repeat(43));await expect(page.getByLabel('Nueva contraseña',{exact:true})).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');await checkSemantics(page,'PUBLIC:reset:local-token-branch');
  await page.getByRole('button',{name:'Restablecer contraseña',exact:true}).press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();await expect(page.getByLabel('Nueva contraseña',{exact:true})).toHaveAttribute('aria-invalid','true');
  await checkSemantics(page,'PUBLIC:reset:field-error');
  await page.goto('/verificar-correo#'+'A'.repeat(43));await expect(page.getByRole('button',{name:'Confirmar correo',exact:true})).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');await checkSemantics(page,'PUBLIC:verification:local-token-branch');
  await page.goto('/registro');await page.getByRole('button',{name:'Crear cuenta',exact:true}).press('Enter');
  await expect(page.locator('[aria-invalid=true]').first()).toBeVisible();await checkSemantics(page,'PUBLIC:register:field-error');
  expect(posts).toEqual([]);
});
for(const role of ['STUDENT','TEACHER','ADMIN'] as const){
  test(`T042 ${role}: todos los destinos, árbol, labels y orden`,async({page,context,polish:f})=>{
    test.setTimeout(600000);
    const actor=role==='STUDENT'?f.student:role==='TEACHER'?f.teacher:f.admin;
    await f.pool.query('INSERT INTO "AcademicSlot" ("groupId","dayOfWeek","startMinute","endMinute") VALUES ($1,1,1080,1140)',[f.groupId]);
    await f.pool.query(`UPDATE "AcademicCourse" SET state='PUBLISHED' WHERE id=$1`,[f.courseId]);
    await f.pool.query(`UPDATE "AcademicGroup" SET state='PUBLISHED',"publishedTeacherUserId"="teacherUserId","publishedTeacherEligibilityVersion"=(SELECT "teacherEligibilityVersion" FROM "User" WHERE id=$2) WHERE id=$1`,[f.groupId,f.teacher.userId]);
    const orderId=(await f.pool.query('SELECT o.id FROM "EnrollmentOrder" o JOIN "EnrollmentOrderItem" i ON i."orderId"=o.id WHERE o."studentId"=$1 AND i."groupId"=$2',[f.student.userId,f.groupId])).rows[0].id as string;
    const enrollmentId=(await f.pool.query('SELECT id FROM "Enrollment" WHERE "studentId"=$1 AND "groupId"=$2',[f.student.userId,f.groupId])).rows[0].id as string;
    const incidentId=(await f.pool.query('SELECT id FROM "PaymentIncident" ORDER BY id LIMIT 1')).rows[0].id as string;
    await context.addCookies([{name:f.cookieName,value:actor.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
    const writes:string[]=[];page.on('request',r=>{const path=new URL(r.url()).pathname;if(path.startsWith('/api/v1/')&&r.method()!=='GET'&&!path.endsWith('/socket-tickets'))writes.push(r.method()+' '+path);});
    for(const path of polishPages(role,{courseId:f.courseId,groupId:f.groupId,classId:f.live.id,accountId:f.teacher.userId,orderId,enrollmentId,incidentId})){
      await page.goto(path);await expect(page.getByRole('heading',{level:1})).toBeVisible();
      await expect(page.locator('main')).not.toContainText(/Cargando|Consultando/);
      expect(await page.locator('main [role=alert]').allTextContents(),path+' positive').toEqual([]);
      await checkSemantics(page,role+':'+path.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/g,':id'));
      if(page.viewportSize()!.width<960){
        const menu=page.locator('.av-menu-button');
        await expect(page.getByRole('navigation',{name:'Navegación principal'})).toHaveCount(0);
        await menu.press('Enter');await expect(menu).toHaveAttribute('aria-expanded','true');
        await expect(page.getByRole('navigation',{name:'Navegación principal'})).toBeVisible();
        await checkSemantics(page,role+':menu-open');
        await page.getByRole('navigation',{name:'Navegación principal'}).getByRole('link').first().press('Escape');
        await expect(menu).toBeFocused();await expect(menu).toHaveAttribute('aria-expanded','false');
      }
      if(path.includes('/clases/sesiones/')){
        await expect(page.locator('.chat-messages')).toBeVisible();
        expect(await page.locator('.chat-messages').evaluate(e=>!!e.closest('[aria-live],[role=status],[role=alert]'))).toBe(false);
        await expect(page.getByLabel('Mensaje',{exact:true})).toHaveAccessibleDescription(/1000 caracteres/);
        if(role!=='STUDENT'){
          const trigger=page.getByRole('button',{name:/Ocultar mensaje de/}).first();await trigger.press('Enter');
          await expect(page.getByRole('dialog',{name:'Ocultar mensaje',exact:true})).toHaveAccessibleDescription(/irreversible/);
          await checkSemantics(page,role+':moderation:confirmation');await page.keyboard.press('Escape');
          await expect(page.getByRole('dialog')).toHaveCount(0);await expect(trigger).toBeFocused();
        }
      }
    }
    expect(writes).toEqual([]);
  });
  test(`T042 ${role}: avisos de carga/error y vacío por familia`,async({page,context,polish:f})=>{
    test.setTimeout(600000);
    const actor=role==='STUDENT'?f.unEnrolledStudent:role==='TEACHER'?f.teacher:f.admin;
    await context.addCookies([{name:f.cookieName,value:actor.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
    const targets=role==='STUDENT'?[
      ['/inicio','/enrollment/enrollments'],['/oferta','/academic/courses'],['/reservar','/enrollment/offerings'],['/mis-ordenes','/enrollment/orders'],['/mis-matriculas','/enrollment/enrollments'],['/materiales','/materials/groups'],['/clases','/classes/groups'],
    ]:role==='TEACHER'?[
      ['/inicio','/teaching/groups'],['/mis-grupos','/teaching/groups'],['/materiales/grupos/'+f.groupId,`/materials/groups/${f.groupId}/items`],['/clases/grupos/'+f.groupId,`/classes/groups/${f.groupId}/sessions`],
    ]:[
      ['/admin/cuentas','/admin/users'],['/admin/oferta','/admin/academic/courses'],['/admin/compromisos','/admin/enrollment/orders'],['/materiales/grupos/'+f.groupId,`/materials/groups/${f.groupId}/items`],['/clases/grupos/'+f.groupId,`/classes/groups/${f.groupId}/sessions`],
    ];
    for(const [path,endpoint] of targets){
      const matches=(url:URL)=>url.pathname==='/api/v1'+endpoint;
      const positive=page.waitForResponse(r=>matches(new URL(r.url())));await page.goto(path);expect((await positive).status()).toBe(200);
      await expect(page.locator('main')).not.toContainText(/Cargando|Consultando/);await checkSemantics(page,role+':ready-or-empty:'+endpoint);
      let release!:()=>void,arrive!:()=>void,done!:()=>void;const held=new Promise<void>(r=>{release=r;}),arrived=new Promise<void>(r=>{arrive=r;}),finished=new Promise<void>(r=>{done=r;});let calls=0;
      await page.route(matches,async route=>{calls++;try{expect((await route.fetch()).status()).toBe(200);arrive();await held;await readFailure(route,503);}finally{done();}});
      try{
        await page.reload();await arrived;
        await expect(page.getByRole('status').filter({hasText:/Cargando|Consultando/}).first()).toBeVisible();await checkSemantics(page,role+':loading:'+endpoint);
        release();await expect(page.locator('main [role=alert],main [role=status]').filter({hasText:/acceso|permiso|no encontrad|no disponible|incierto|error|espera|no se pudieron|no se pudo|temporalmente|inténtalo/i}).first()).toBeVisible();
        await checkSemantics(page,role+':error:'+endpoint);expect(calls).toBe(1);
      }finally{release();if(calls)await finished;await page.unroute(matches);}
    }
  });
}
