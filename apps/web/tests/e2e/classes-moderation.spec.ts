import { openPrimaryNavigation } from '../support/accessibility';
import {randomUUID} from 'node:crypto';
import type {Browser,Page,WebSocketRoute} from '@playwright/test';
import {test,expect} from '../support/classes-fixture';
import type {ClassesFixture} from '../../../api/tests/support/classes';

type Fixture=ClassesFixture&{cookieName:string};
const chat=(p:Page)=>p.getByRole('region',{name:'Chat de la clase'});
const editor=(p:Page)=>chat(p).getByLabel('Mensaje',{exact:true});
const item=(p:Page,id:string)=>p.locator(`[data-message-id="${id}"]`);
const connected=(p:Page)=>expect(p.getByText('Chat conectado. Las actualizaciones se consultan automáticamente.',{exact:true})).toBeVisible();
const latch=()=>{let open!:()=>void;const wait=new Promise<void>(resolve=>{open=resolve;});return {open,wait};};
async function as(browser:Browser,page:Page,f:Fixture,actor:Fixture['student']){
  const context=await browser.newContext({baseURL:'http://localhost:5173',viewport:page.viewportSize()??undefined});
  try{await context.addCookies([{name:f.cookieName,value:actor.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);return {context,page:await context.newPage()};}
  catch{await context.close();throw new Error('Synthetic moderation context unavailable; values omitted.');}
}
async function confirm(page:Page,title:string){
  const dialog=page.getByRole('dialog',{name:title,exact:true}),cancel=dialog.getByRole('button',{name:'Cancelar',exact:true}),submit=dialog.getByRole('button',{name:'Confirmar moderación',exact:true});
  await expect(dialog).toBeVisible();await expect(cancel).toBeFocused();await page.keyboard.press('Tab');await expect(submit).toBeFocused();
  await page.keyboard.press('Tab');await expect(cancel).toBeFocused();await page.keyboard.press('Shift+Tab');await expect(submit).toBeFocused();
  await page.keyboard.press('Enter');await expect(dialog).toHaveCount(0);
}
const headers=(f:Fixture,actor=f.teacher)=>({origin:'http://localhost:5173','x-csrf-protection':'1',cookie:`${f.cookieName}=${actor.secret}`});
test.beforeEach(async({context,classes:f})=>{await context.addCookies([{name:f.cookieName,value:f.teacher.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);});

test('MR72A dos conexiones del alumno recuperan ocultación y silencio tras reconectar; rehabilitar conserva lectura y borrador',async({page,browser,classes:f})=>{
  test.setTimeout(60000);const a=await as(browser,page,f,f.student),b=await as(browser,page,f,f.student),links:WebSocketRoute[]=[];let tickets=0,writes=0;
  try{
    a.page.on('request',r=>{if(new URL(r.url()).pathname.endsWith('/socket-tickets'))tickets++;if(r.method()==='POST'&&new URL(r.url()).pathname.endsWith('/messages'))writes++;});
    await a.page.routeWebSocket('**/api/v1/classes/socket.io/**',route=>{route.connectToServer();links.push(route);});
    await page.goto('/clases/sesiones/'+f.live.id);await a.page.goto('/clases/sesiones/'+f.live.id);await b.page.goto('/clases/sesiones/'+f.live.id);
    for(const p of [page,a.page,b.page])await connected(p);
    await editor(a.page).fill('Borrador conservado durante silencio');const before=tickets;await links[0].close({code:1013,reason:'Corte controlado de moderación'});
    await item(page,f.message.id).getByRole('button',{name:/Ocultar mensaje de/}).click();await confirm(page,'Ocultar mensaje');
    await item(page,f.message.id).getByRole('button',{name:/Silenciar a/}).click();await confirm(page,'Silenciar alumno');
    for(const p of [a.page,b.page]){
      await expect(item(p,f.message.id).getByText('Mensaje ocultado.',{exact:true})).toBeVisible({timeout:12000});await expect(editor(p)).toBeDisabled({timeout:12000});
      const denied=await p.request.post('/api/v1/classes/sessions/'+f.live.id+'/messages',{headers:{origin:'http://localhost:5173','x-csrf-protection':'1'},data:{commandId:randomUUID(),text:'No debe persistir'}});expect(denied.status()).toBe(409);expect((await denied.json()).error.code).toBe('CHAT_MUTED');
      expect((await p.request.get('/api/v1/classes/sessions/'+f.live.id+'/video')).status()).toBe(200);
    }
    await expect.poll(()=>tickets,{timeout:12000}).toBeGreaterThan(before);await connected(a.page);expect(writes).toBe(0);await expect(editor(a.page)).toHaveValue('Borrador conservado durante silencio');
    await item(page,f.message.id).getByRole('button',{name:/Rehabilitar a/}).click();await confirm(page,'Rehabilitar alumno');
    for(const p of [a.page,b.page])await expect(editor(p)).toBeEnabled({timeout:10000});
    await editor(a.page).focus();await chat(a.page).getByRole('button',{name:'Enviar mensaje',exact:true}).focus();await a.page.keyboard.press('Enter');
    for(const p of [a.page,b.page])await expect(chat(p).getByText('Borrador conservado durante silencio',{exact:true})).toBeVisible({timeout:10000});
    expect(writes).toBe(1);await expect(page.getByRole('button',{name:/Rehabilitar a/})).toHaveCount(0);
    expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage" WHERE "classId"=$1 AND text=$2',[f.live.id,'Borrador conservado durante silencio'])).rows[0].n).toBe(1);
  }finally{await a.context.close();await b.context.close();}
});

test('MR72B FINISHED permite ocultar, conserva silencio propio y otra clase del mismo grupo empieza sin restricción',async({page,browser,classes:f})=>{
  test.setTimeout(60000);const student=await as(browser,page,f,f.student);
  try{
    await page.goto('/clases/sesiones/'+f.live.id);await student.page.goto('/clases/sesiones/'+f.live.id);
    await item(page,f.message.id).getByRole('button',{name:/Silenciar a/}).click();await confirm(page,'Silenciar alumno');await expect(editor(student.page)).toBeDisabled({timeout:10000});
    const finished=await page.request.post('/api/v1/classes/sessions/'+f.live.id+'/finish',{headers:headers(f),data:{commandId:randomUUID(),expectedRevision:'2'}});expect(finished.status()).toBe(200);
    await expect(chat(student.page).getByText(/Historial de solo lectura/)).toBeVisible({timeout:10000});
    await page.reload();await expect(page.getByRole('button',{name:/Silenciar a|Rehabilitar a/})).toHaveCount(0);
    await item(page,f.message.id).getByRole('button',{name:/Ocultar mensaje de/}).focus();await page.keyboard.press('Enter');await confirm(page,'Ocultar mensaje');
    await expect(item(student.page,f.message.id).getByText('Mensaje ocultado.',{exact:true})).toBeVisible({timeout:10000});await student.page.reload();await expect(editor(student.page)).toBeDisabled();
    await expect(item(student.page,f.message.id).getByText('Mensaje ocultado.',{exact:true})).toBeVisible();
    const started=await page.request.post('/api/v1/classes/sessions/'+f.prepared.id+'/start',{headers:headers(f),data:{commandId:randomUUID(),expectedRevision:'1'}});expect(started.status()).toBe(200);
    await student.page.goto('/clases/sesiones/'+f.prepared.id);await expect(editor(student.page)).toBeEnabled();await editor(student.page).fill('Mensaje permitido en otra clase');await chat(student.page).getByRole('button',{name:'Enviar mensaje',exact:true}).click();
    await expect(chat(student.page).getByText('Mensaje permitido en otra clase',{exact:true})).toBeVisible();
    expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassStudentRestriction" WHERE "classId"=$1',[f.prepared.id])).rows[0].n).toBe(0);
    expect((await f.pool.query('SELECT muted FROM "ClassStudentRestriction" WHERE "classId"=$1 AND "studentId"=$2',[f.live.id,f.student.userId])).rows[0].muted).toBe(true);
    expect(await student.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }finally{await student.context.close();}
});

test('MR72C alumno, docente ajeno/anterior y responsable recién reasignado no pueden moderar por UI o URL',async({page,browser,classes:f})=>{
  test.setTimeout(60000);
  for(const actor of [f.student,f.otherTeacher,f.previousTeacher]){
    const other=await as(browser,page,f,actor);try{
      await other.page.goto('/clases/sesiones/'+f.live.id);if(actor===f.student)await expect(editor(other.page)).toBeEnabled();else await expect(other.page.getByRole('alert')).toBeVisible();
      await expect(other.page.getByRole('button',{name:/Ocultar mensaje de|Silenciar a|Rehabilitar a/})).toHaveCount(0);
      for(const [suffix,body] of [[`messages/${f.message.id}/hide`,{commandId:randomUUID()}],[`students/${f.student.userId}/mute`,{commandId:randomUUID(),expectedRevision:'0'}],[`students/${f.student.userId}/unmute`,{commandId:randomUUID(),expectedRevision:'0'}]] as const){
        const r=await other.page.request.post(`/api/v1/classes/sessions/${f.live.id}/${suffix}`,{headers:{origin:'http://localhost:5173','x-csrf-protection':'1'},data:body});expect(r.status()).toBe(actor===f.student?403:404);expect(Object.keys(await r.json())).toEqual(['error']);
      }
    }finally{await other.context.close();}
  }
  const posted=latch(),release=latch(),denied=latch();let intercepted=false;
  await page.route(`**/api/v1/classes/sessions/${f.live.id}/messages/${f.message.id}/hide`,async route=>{
    intercepted=true;posted.open();await release.wait;const response=await route.fetch();expect(response.status()).toBe(404);denied.open();
    try{await route.fulfill({response});}catch{/* Passive reauthorization may already have retired this request. */}
  });
  try{
    await page.goto('/clases/sesiones/'+f.live.id);await item(page,f.message.id).getByRole('button',{name:/Ocultar mensaje de/}).click();
    await page.getByRole('dialog').getByRole('button',{name:'Confirmar moderación',exact:true}).click();await posted.wait;
    await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.otherTeacher.userId]);release.open();
    await denied.wait;await expect(chat(page)).toHaveCount(0,{timeout:10000});await expect(page.getByRole('dialog')).toHaveCount(0);expect(intercepted).toBe(true);
  }finally{release.open();}
  expect((await f.pool.query('SELECT "hiddenAt" FROM "ClassMessage" WHERE id=$1',[f.message.id])).rows[0].hiddenAt).toBeNull();
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassCommand" WHERE "classId"=$1',[f.live.id])).rows[0].n).toBe(0);
});

test('MR72D respuesta moderadora tardía tras logout y cambio de cuenta no restaura controles, intención o borrador',async({page,context,classes:f})=>{
  test.setTimeout(60000);const committed=latch(),release=latch(),done=latch();let writes=0;
  await page.route(`**/api/v1/classes/sessions/${f.live.id}/messages/${f.message.id}/hide`,async route=>{
    writes++;try{const response=await route.fetch();expect(response.status()).toBe(200);committed.open();await release.wait;try{await route.fulfill({response});}catch{/* The former generation aborts its request. */}}finally{done.open();}
  });
  try{
    await page.goto('/clases/sesiones/'+f.live.id);await editor(page).fill('Borrador del responsable anterior');
    await item(page,f.message.id).getByRole('button',{name:/Ocultar mensaje de/}).click();await page.getByRole('dialog').getByRole('button',{name:'Confirmar moderación',exact:true}).click();await committed.wait;
    await page.locator('main').getByRole('link',{name:'Inicio',exact:true}).click();await openPrimaryNavigation(page);const logout=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/auth/logout');await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();expect((await logout).status()).toBe(204);
    await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);await page.goto('/clases/sesiones/'+f.live.id);await expect(editor(page)).toHaveValue('');
    release.open();await done.wait;await expect(item(page,f.message.id).getByText('Mensaje ocultado.',{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:/Ocultar mensaje de|Silenciar a|Rehabilitar a|Consultar moderación pendiente/})).toHaveCount(0);await expect(page.getByText('Moderación confirmada.',{exact:true})).toHaveCount(0);expect(writes).toBe(1);
    await expect(editor(page)).toBeEnabled();await expect(page.getByRole('dialog')).toHaveCount(0);
  }finally{release.open();if(writes)await done.wait;}
});

test('MR72E acuse SEND anterior no restaura el texto ocultado por moderación real mientras estaba en vuelo',async({page,browser,classes:f})=>{
  test.setTimeout(60000);const student=await as(browser,page,f,f.student),committed=latch(),release=latch(),done=latch(),deltaStarted=latch(),readRelease=latch();let writes=0,heldDelta=false;
  const text='Original ficticio retenido en respuesta T072';
  // Start this passive read before SEND, then let it query the real server
  // after HIDE. It can update the projection while the older SEND ack waits.
  await student.page.route(`**/api/v1/classes/sessions/${f.live.id}/changes**`,async route=>{
    if(heldDelta){await route.continue();return;}heldDelta=true;deltaStarted.open();await readRelease.wait;const response=await route.fetch();await route.fulfill({response});
  });
  await student.page.route(`**/api/v1/classes/sessions/${f.live.id}/messages`,async route=>{
    if(route.request().method()!=='POST'){await route.continue();return;}writes++;
    try{const response=await route.fetch();expect(response.status()).toBe(201);committed.open();await release.wait;await route.fulfill({response});}finally{done.open();}
  });
  try{
    await page.goto('/clases/sesiones/'+f.live.id);await student.page.goto('/clases/sesiones/'+f.live.id);await deltaStarted.wait;
    await editor(student.page).fill(text);await chat(student.page).getByRole('button',{name:'Enviar mensaje',exact:true}).click();await committed.wait;
    const row=(await f.pool.query('SELECT id FROM "ClassMessage" WHERE "classId"=$1 AND text=$2',[f.live.id,text])).rows[0];
    await expect(item(page,row.id).getByText(text,{exact:true})).toBeVisible({timeout:10000});await item(page,row.id).getByRole('button',{name:/Ocultar mensaje de/}).click();await confirm(page,'Ocultar mensaje');
    await expect(item(page,row.id).getByText('Mensaje ocultado.',{exact:true})).toBeVisible();readRelease.open();
    await expect(item(student.page,row.id).getByText('Mensaje ocultado.',{exact:true})).toBeVisible({timeout:10000});
    release.open();await done.wait;await expect(chat(student.page).getByText('Envío confirmado.',{exact:true})).toBeVisible();
    await expect(item(student.page,row.id).getByText('Mensaje ocultado.',{exact:true})).toBeVisible();await expect(chat(student.page).getByText(text,{exact:true})).toHaveCount(0);expect(writes).toBe(1);
    await student.page.reload();await expect(item(student.page,row.id).getByText('Mensaje ocultado.',{exact:true})).toBeVisible();await expect(chat(student.page).getByText(text,{exact:true})).toHaveCount(0);
  }finally{readRelease.open();release.open();if(writes)await done.wait;await student.context.close();}
});
