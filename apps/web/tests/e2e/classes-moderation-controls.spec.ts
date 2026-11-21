import {test,expect} from '../support/classes-fixture';

test.beforeEach(async({context,classes:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.teacher.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
});
test('MC70A ocultar, silenciar y rehabilitar con confirmación, foco y actualización del alumno',async({page,browser,classes:f})=>{
  await page.goto('/clases/sesiones/'+f.live.id);
  const item=page.locator(`[data-message-id="${f.message.id}"]`),hide=item.getByRole('button',{name:/Ocultar mensaje de/});await expect(hide).toBeVisible();
  await hide.click();const dialog=page.getByRole('dialog',{name:'Ocultar mensaje',exact:true});await expect(dialog).toBeVisible();await expect(dialog.getByRole('button',{name:'Cancelar',exact:true})).toBeFocused();
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(hide).toBeFocused();
  expect((await f.pool.query('SELECT "hiddenAt" FROM "ClassMessage" WHERE id=$1',[f.message.id])).rows[0].hiddenAt).toBeNull();
  await hide.click();await dialog.getByRole('button',{name:'Confirmar moderación',exact:true}).click();await expect(item.getByText('Mensaje ocultado.',{exact:true})).toBeVisible();await expect(hide).toHaveCount(0);
  await expect(page.getByRole('group',{name:'Conversación y moderación',exact:true})).toBeFocused();
  const student=await browser.newContext({baseURL:'http://localhost:5173',viewport:page.viewportSize()??undefined});
  try{
    await student.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);const other=await student.newPage();await other.goto('/clases/sesiones/'+f.live.id);
    const composer=other.getByRole('region',{name:'Chat de la clase'}).getByLabel('Mensaje',{exact:true});await expect(composer).toBeEnabled();await expect(other.locator(`[data-message-id="${f.message.id}"]`).getByText('Mensaje ocultado.',{exact:true})).toBeVisible();
    await item.getByRole('button',{name:/Silenciar a/}).click();await page.getByRole('dialog',{name:'Silenciar alumno',exact:true}).getByRole('button',{name:'Confirmar moderación',exact:true}).click();
    await expect(composer).toBeDisabled({timeout:10000});await expect(other.getByText('Estás silenciado en esta clase. Puedes consultar el historial.',{exact:true})).toBeVisible();
    await item.getByRole('button',{name:/Rehabilitar a/}).click();await page.getByRole('dialog',{name:'Rehabilitar alumno',exact:true}).getByRole('button',{name:'Confirmar moderación',exact:true}).click();await expect(composer).toBeEnabled({timeout:10000});
  }finally{await student.close();}
  expect((await f.pool.query('SELECT muted,revision::text FROM "ClassStudentRestriction" WHERE "classId"=$1 AND "studentId"=$2',[f.live.id,f.student.userId])).rows[0]).toEqual({muted:false,revision:'2'});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('MC70B respuesta perdida recupera HIDE sin otro POST y FINISHED conserva solo ocultación',async({page,classes:f})=>{
  let writes=0;await page.route(`**/api/v1/classes/sessions/${f.live.id}/messages/${f.message.id}/hide`,async route=>{writes++;const response=await route.fetch();expect(response.status()).toBe(200);await route.abort('failed');});
  await page.goto('/clases/sesiones/'+f.live.id);const item=page.locator(`[data-message-id="${f.message.id}"]`);await item.getByRole('button',{name:/Ocultar mensaje de/}).click();await page.getByRole('dialog').getByRole('button',{name:'Confirmar moderación',exact:true}).click();
  await expect(page.getByRole('button',{name:'Consultar moderación pendiente',exact:true})).toBeVisible();await page.getByRole('button',{name:'Consultar moderación pendiente',exact:true}).click();await expect(page.getByText('Moderación confirmada.',{exact:true})).toBeVisible();expect(writes).toBe(1);
  await expect(item.getByText('Mensaje ocultado.',{exact:true})).toBeVisible();expect((await f.pool.query(`SELECT count(*)::int AS n FROM "ClassCommand" WHERE "classId"=$1 AND operation='HIDE'`,[f.live.id])).rows[0].n).toBe(1);
  await page.getByRole('button',{name:'Finalizar clase',exact:true}).click();await page.getByRole('button',{name:'Confirmar cambio de estado',exact:true}).click();
  await expect(page.getByText('Estado: Finalizada. Revisión 3.',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:/Silenciar a|Rehabilitar a/})).toHaveCount(0);
  const second=page.locator(`[data-message-id="${f.secondMessage.id}"]`);await second.getByRole('button',{name:/Ocultar mensaje de/}).click();await page.getByRole('dialog').getByRole('button',{name:'Confirmar moderación',exact:true}).click();await expect(second.getByText('Mensaje ocultado.',{exact:true})).toBeVisible();
});
