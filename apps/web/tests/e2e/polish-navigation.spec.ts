import { test,expect } from '../support/polish-fixture';
import { publicPages,polishPages } from '../support/polish-pages';
import { checkPolishPage } from '../support/polish-accessibility';
import {navigateWithin,useIdentity,holdRead} from '../support/polish-races';
import {openPrimaryNavigation} from '../support/accessibility';

test('público: todas las rutas, recuperación y teclado/texto 200%',async({page,polish:f})=>{
  for(const path of publicPages){await page.goto(path);await checkPolishPage(page,path);}
  await page.goto('/recuperar');await page.getByLabel('Correo',{exact:true}).fill(f.login.studentEmail);
  const sent=page.waitForResponse(r=>r.url().endsWith('/auth/password/forgot')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Solicitar instrucciones'}).press('Enter');expect((await sent).ok()).toBe(true);
  await expect(page.getByRole('button',{name:'Solicitar instrucciones'})).toBeDisabled();
  await page.goto('/ruta-desconocida-006');await expect(page.getByRole('heading',{name:'Página no disponible'})).toBeVisible();await page.getByRole('link',{name:'Volver a la entrada'}).press('Enter');await expect(page).toHaveURL(/\/$/);
});

for(const source of ['STUDENT','TEACHER','ADMIN'] as const)test(`T043 ${source}: lectura tardía, logout y otro rol en la misma aplicación`,async({page,context,polish:f})=>{
  test.setTimeout(180000);
  const actor=source==='STUDENT'?f.student:source==='TEACHER'?f.teacher:f.admin;
  const next=source==='STUDENT'?f.teacher:source==='TEACHER'?f.admin:f.unEnrolledStudent;
  const path=source==='ADMIN'?'/admin/cuentas':'/inicio';
  const endpoint='/api/v1'+(source==='STUDENT'?'/enrollment/enrollments':source==='TEACHER'?'/teaching/groups':'/admin/users');
  const records=source==='ADMIN'?'.account-list li':'.av-study-row';
  await useIdentity(context,f.cookieName,actor.secret);
  await page.goto(path);await expect(page.locator(records).first()).toBeVisible();
  const writes:string[]=[];page.on('request',r=>{const p=new URL(r.url()).pathname;if(p.startsWith('/api/v1/')&&r.method()!=='GET')writes.push(r.method()+' '+p);});
  await navigateWithin(page,'/perfil');await expect(page.getByRole('heading',{name:'Mi perfil',exact:true})).toBeVisible();
  const held=await holdRead(page,endpoint);
  try{
    await navigateWithin(page,path);await held.arrived;await expect(page.locator(records)).toHaveCount(0);
    await openPrimaryNavigation(page);const logout=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/auth/logout');
    await page.getByRole('button',{name:'Cerrar sesión',exact:true}).press('Enter');expect((await logout).status()).toBe(204);
    await expect(page.getByRole('heading',{name:'Iniciar sesión',exact:true})).toBeVisible();
    await useIdentity(context,f.cookieName,next.secret);await navigateWithin(page,'/inicio');
    const title=source==='STUDENT'?'Mi enseñanza':source==='TEACHER'?'Administración':'Mis estudios';
    await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();
    held.release();await held.close();
    await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();
    await expect(page.locator('.account-list li,.profile-facts')).toHaveCount(0);
    if(source==='ADMIN')await expect(page.locator('.av-study-row,.av-order-row')).toHaveCount(0);
    if(source==='TEACHER')await expect(page.locator('.av-study-row')).toHaveCount(0);
    await expect(page.getByText('Lucía de prueba',{exact:true})).toHaveCount(0);
    expect(held.calls()).toBe(1);expect(writes).toEqual(['POST /api/v1/auth/logout']);
  }finally{await held.close();}
});
for(const role of ['STUDENT','TEACHER','ADMIN'] as const)test(`${role}: cada destino positivo, retorno, teclado y reflujo`,async({page,context,polish:f})=>{
  test.setTimeout(600000);
  const actor=role==='STUDENT'?f.student:role==='TEACHER'?f.teacher:f.admin;
  // Complete synthetic publication facts; access decisions remain in real API.
  await f.pool.query('INSERT INTO "AcademicSlot" ("groupId","dayOfWeek","startMinute","endMinute") VALUES ($1,1,1080,1140)',[f.groupId]);
  await f.pool.query(`UPDATE "AcademicCourse" SET state='PUBLISHED' WHERE id=$1`,[f.courseId]);
  await f.pool.query(`UPDATE "AcademicGroup" SET state='PUBLISHED',"publishedTeacherUserId"="teacherUserId","publishedTeacherEligibilityVersion"=(SELECT "teacherEligibilityVersion" FROM "User" WHERE id=$2) WHERE id=$1`,[f.groupId,f.teacher.userId]);
  const orderId=(await f.pool.query('SELECT o.id FROM "EnrollmentOrder" o JOIN "EnrollmentOrderItem" i ON i."orderId"=o.id WHERE o."studentId"=$1 AND i."groupId"=$2',[f.student.userId,f.groupId])).rows[0].id as string;
  const enrollmentId=(await f.pool.query('SELECT id FROM "Enrollment" WHERE "studentId"=$1 AND "groupId"=$2',[f.student.userId,f.groupId])).rows[0].id as string;
  const incidentId=(await f.pool.query('SELECT id FROM "PaymentIncident" ORDER BY id LIMIT 1')).rows[0].id as string;
  await context.addCookies([{name:f.cookieName,value:actor.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const paths=polishPages(role,{courseId:f.courseId,groupId:f.groupId,classId:f.live.id,accountId:f.teacher.userId,orderId,enrollmentId,incidentId});
  const writes:string[]=[];page.on('request',r=>{if(r.url().includes('/api/v1/')&&['POST','PUT','DELETE','PATCH'].includes(r.method())){
    const path=new URL(r.url()).pathname;
    // Existing chat authentication mints a socket ticket only inside the aula.
    if(!path.endsWith('/socket-tickets')||!new URL(page.url()).pathname.startsWith('/clases/sesiones/'))writes.push(r.method()+' '+path);
  }});
  for(const path of paths){
    await page.goto(path);await checkPolishPage(page,path);
    await expect(page.locator('.av-app')).toHaveCount(1);
    // A 404/denial or failed read must never count as a positive destination.
    expect(await page.locator('main [role=alert]').allTextContents(),path).toEqual([]);
    if(path!=='/inicio'){
      const home=page.locator('main').getByRole('link',{name:'Inicio',exact:true});
      await home.press('Enter');await expect(page).toHaveURL(/\/inicio$/);
    }
  }
  expect(writes).toEqual([]);
});
