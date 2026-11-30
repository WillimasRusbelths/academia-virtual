import {test,expect} from '../support/enrollment-admin-fixture';
import {navigateWithin,useIdentity} from '../support/polish-races';

for(const state of ['conflict','uncertain'] as const)test(`T043 ${state}: atrás/adelante/recarga no repiten PUT ni confirman otro precio`,async({page,context,payment:f})=>{
  test.setTimeout(180000);await useIdentity(context,'av_session_dev',f.prepared.actors.admin.secret);
  const id=f.prepared.offer.courseId,endpoint='/api/v1/admin/enrollment/courses/'+id+'/price';
  const headers={origin:'http://localhost:5173','x-csrf-protection':'1'};
  if(state==='conflict')expect((await page.request.put(endpoint,{headers,data:{commandId:crypto.randomUUID(),expectedRevision:'1',amountMinor:'15000',currency:'PEN'}})).status()).toBe(200);
  await page.goto('/admin/precios');await page.getByLabel('Curso',{exact:true}).selectOption(id);
  await expect(page.getByLabel('Precio en PEN',{exact:true})).toHaveValue(state==='conflict'?'150.00':'125.00');
  // Produce a real stale revision only after the UI accepted its baseline.
  if(state==='conflict')expect((await page.request.put(endpoint,{headers,data:{commandId:crypto.randomUUID(),expectedRevision:'2',amountMinor:'16000',currency:'PEN'}})).status()).toBe(200);
  let writes=0;
  await page.route('**'+endpoint,async route=>{
    if(route.request().method()!=='PUT')return route.continue();writes++;
    const response=await route.fetch();expect(response.status()).toBe(state==='conflict'?409:200);
    if(state==='uncertain')await route.abort('failed');else await route.fulfill({response});
  });
  await page.getByLabel('Precio en PEN',{exact:true}).fill('140.00');await page.getByRole('button',{name:'Guardar precio',exact:true}).press('Enter');
  await expect(page.getByRole('alert')).toContainText(state==='conflict'?/conflicto/i:/incierto/i);
  const before=(await f.pool.query('SELECT "amountMinor"::text AS amount,revision::text FROM "CoursePrice" WHERE "courseId"=$1',[id])).rows[0];
  expect(writes).toBe(1);
  await navigateWithin(page,'/perfil');await expect(page.getByRole('heading',{name:'Mi perfil'})).toBeVisible();
  await page.goBack();await expect(page.getByRole('heading',{name:'Precios por curso',exact:true})).toBeVisible();
  await page.goForward();await expect(page.getByRole('heading',{name:'Mi perfil'})).toBeVisible();
  await page.goBack();await page.reload();await page.getByLabel('Curso',{exact:true}).selectOption(id);
  await expect(page.getByLabel('Precio en PEN',{exact:true})).toHaveValue(state==='conflict'?'160.00':'140.00');
  expect(writes).toBe(1);expect((await f.pool.query('SELECT "amountMinor"::text AS amount,revision::text FROM "CoursePrice" WHERE "courseId"=$1',[id])).rows[0]).toEqual(before);
  expect(f.calls).toHaveLength(0);
});
