import {test,expect} from '../support/polish-fixture';
import {checkPolishPage} from '../support/polish-accessibility';

// Reflow/keyboard regressions for the layouts changed by the contrast fixes.
// checkPolishPage checks every enabled control at normal and 200% root text.
for(const role of ['STUDENT','TEACHER','ADMIN'] as const)test(`T040 layout ${role}: teclado y texto 200% en formularios modificados`,async({page,context,polish:f})=>{
  test.setTimeout(180000);
  await f.pool.query('INSERT INTO "AcademicSlot" ("groupId","dayOfWeek","startMinute","endMinute") VALUES ($1,1,1080,1140)',[f.groupId]);
  await f.pool.query(`UPDATE "AcademicCourse" SET state='PUBLISHED' WHERE id=$1`,[f.courseId]);
  await f.pool.query(`UPDATE "AcademicGroup" SET state='PUBLISHED',"publishedTeacherUserId"="teacherUserId","publishedTeacherEligibilityVersion"=(SELECT "teacherEligibilityVersion" FROM "User" WHERE id=$2) WHERE id=$1`,[f.groupId,f.teacher.userId]);
  const actor=role==='STUDENT'?f.student:role==='TEACHER'?f.teacher:f.admin;
  await context.addCookies([{name:f.cookieName,value:actor.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const writes:string[]=[];page.on('request',r=>{const path=new URL(r.url()).pathname;if(path.startsWith('/api/v1/')&&r.method()!=='GET')writes.push(r.method()+' '+path);});
  const paths=role==='STUDENT'?['/reservar']:role==='TEACHER'?['/clases/grupos/'+f.groupId]:['/admin/cuentas','/admin/cuentas/'+f.teacher.userId,'/admin/oferta'];
  for(const path of paths){
    await page.goto(path);await checkPolishPage(page,path);
    expect(await page.locator('main [role=alert]').allTextContents()).toEqual([]);
  }
  expect(writes).toEqual([]);
});
