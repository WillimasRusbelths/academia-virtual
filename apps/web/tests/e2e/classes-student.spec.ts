import { test,expect } from '../support/classes-fixture';
import { openPrimaryNavigation } from '../support/accessibility';

test.beforeEach(async({context,classes:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
});
test('CS01 Inicio, grupos y aula con teclado, sin controles de gestión ni reproductor',async({page,classes:f})=>{
  await page.goto('/inicio');await openPrimaryNavigation(page);await page.getByRole('link',{name:'Mis clases',exact:true}).focus();await page.keyboard.press('Enter');
  await expect(page.getByRole('heading',{name:'Mis clases'})).toBeVisible();
  await page.locator(`a[href="/clases/grupos/${f.groupId}"]`).focus();await page.keyboard.press('Enter');
  await expect(page.locator(`a[href="/clases/sesiones/${f.cancelled.id}"]`)).toHaveCount(0);
  for(const fact of [f.prepared,f.live,f.finished])await expect(page.locator(`a[href="/clases/sesiones/${fact.id}"]`)).toBeVisible();
  await page.locator(`a[href="/clases/sesiones/${f.live.id}"]`).focus();await page.keyboard.press('Enter');
  await expect(page.getByText('Estado: En curso.',{exact:true})).toBeVisible();await expect(page.getByText('Video aún no habilitado.',{exact:false})).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);await expect(page.getByLabel('Título',{exact:true})).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('CS02 acceso directo distingue estados reales, sin cargar proveedor',async({page,classes:f})=>{
  const external:string[]=[];page.on('request',request=>{if(/youtube|googlevideo/.test(request.url()))external.push('provider');});
  for(const [fact,label,message] of [[f.prepared,'Preparada','La clase todavía no ha comenzado.'],[f.live,'En curso','Video aún no habilitado.'],[f.finished,'Finalizada','La clase ha finalizado.']] as const) {
    await page.goto(`/clases/sesiones/${fact.id}`);await expect(page.getByText(`Estado: ${label}.`,{exact:true})).toBeVisible();
    await expect(page.getByText(message,{exact:false})).toBeVisible();await expect(page.locator('iframe')).toHaveCount(0);
  }
  expect(external).toEqual([]);
});
test('CS03 referencias ajenas o canceladas no muestran datos de aula',async({page,classes:f})=>{
  for(const id of [f.otherLive.id,f.cancelled.id]) {
    await page.goto(`/clases/sesiones/${id}`);await expect(page.getByRole('alert')).toContainText('ya no está disponible');
    await expect(page.getByLabel('Clase del alumno')).toHaveCount(0);
  }
});
test('CS04 grupo cancelado después de abrir retira los datos en la próxima consulta',async({page,classes:f})=>{
  await page.goto(`/clases/sesiones/${f.live.id}`);await expect(page.getByText('Estado: En curso.',{exact:true})).toBeVisible();
  await expect(page.getByRole('region',{name:'Chat de la clase'}).getByLabel('Mensaje',{exact:true})).toBeEnabled();
  // Another authorized read (video/chat) may already withdraw the classroom
  // before the manual query is pressed. Earlier withdrawal is also correct.
  await page.getByRole('button',{name:'Consultar clase',exact:true}).focus();
  await f.pool.query(`UPDATE "AcademicGroup" SET state='CANCELLED',"cancellationReason"='Cancelación de ensayo',"cancelledAt"=clock_timestamp() WHERE id=$1`,[f.groupId]);
  await page.keyboard.press('Enter');await expect(page.getByRole('alert')).toContainText('ya no está disponible');
  await expect(page.getByLabel('Clase del alumno')).toHaveCount(0);await expect(page.locator('iframe')).toHaveCount(0);
});
test('CS05 reasignar docente conserva el acceso del alumno con matrícula vigente',async({page,classes:f})=>{
  await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.disabledTeacher.userId]);
  await page.goto(`/clases/sesiones/${f.live.id}`);await expect(page.getByText('Estado: En curso.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Consultar clase',exact:true}).click();await expect(page.getByText('Video aún no habilitado.',{exact:false})).toBeVisible();
});
test('CS06 oferta retirada conserva aula autorizada y logout retira el aula',async({page,context,classes:f})=>{
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f.withdrawnStudent.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  await page.goto(`/clases/sesiones/${f.withdrawnLive.id}`);await expect(page.getByText('Estado: En curso.',{exact:true})).toBeVisible();
  await page.locator('main').getByRole('link',{name:'Inicio',exact:true}).click();await openPrimaryNavigation(page);await page.getByRole('button',{name:'Cerrar sesión'}).click();
  await page.goto(`/clases/sesiones/${f.withdrawnLive.id}`);await expect(page.getByRole('heading',{name:'Iniciar sesión'})).toBeVisible();await expect(page.getByLabel('Clase del alumno')).toHaveCount(0);
});
test('CS07 sesión revocada retira datos al volver a consultar',async({page,classes:f})=>{
  await page.goto(`/clases/sesiones/${f.live.id}`);await expect(page.getByText('Estado: En curso.',{exact:true})).toBeVisible();
  await expect(page.getByRole('region',{name:'Chat de la clase'}).getByLabel('Mensaje',{exact:true})).toBeEnabled();
  // A passive read may retire the view before the manual action. Keep the
  // positive gate, and allow that earlier denial instead of chasing its button.
  await page.getByRole('button',{name:'Consultar clase',exact:true}).focus();
  await f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[f.student.sessionId]);
  await page.keyboard.press('Enter');await expect(page.getByRole('heading',{name:'Iniciar sesión'})).toBeVisible();
  await expect(page.getByLabel('Clase del alumno')).toHaveCount(0);
});
