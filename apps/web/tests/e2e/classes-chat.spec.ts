import type {Browser,Page,WebSocketRoute} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {test,expect} from '../support/classes-fixture';
import type {ClassesFixture} from '../../../api/tests/support/classes.js';

const chat=(page:Page)=>page.getByRole('region',{name:'Chat de la clase'});
const messages=(page:Page)=>chat(page).getByRole('list',{name:'Mensajes confirmados'});
const connected=(page:Page)=>expect(page.getByText('Chat conectado. Las actualizaciones se consultan automáticamente.',{exact:true})).toBeVisible();
async function second(browser:Browser,page:Page,f:ClassesFixture&{cookieName:string},actor:ClassesFixture['student']){
  const context=await browser.newContext({baseURL:'http://localhost:5173',viewport:page.viewportSize()??undefined});
  try{await context.addCookies([{name:f.cookieName,value:actor.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);return {context,page:await context.newPage()};}
  catch{await context.close();throw new Error('No se pudo preparar la segunda conexión sintética. Valores omitidos.');}
}
async function enterSend(page:Page,text:string){
  await chat(page).getByLabel('Mensaje',{exact:true}).fill(text);await chat(page).getByRole('button',{name:'Enviar mensaje',exact:true}).focus();await page.keyboard.press('Enter');
  await expect(messages(page).getByText(text,{exact:true})).toBeVisible();
}
test.beforeEach(async({context,classes:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
});

test('CH59A dos grupos con conexiones reales no comparten mensajes ni acceso directo',async({page,browser,classes:f})=>{
  const other=await second(browser,page,f,f.otherStudent);
  try{
    await page.goto('/clases/sesiones/'+f.live.id);await other.page.goto('/clases/sesiones/'+f.otherLive.id);
    await connected(page);await connected(other.page);
    await enterSend(page,'Pregunta exclusiva del primer grupo');await enterSend(other.page,'Pregunta exclusiva del segundo grupo');
    for(const p of [page,other.page])await chat(p).getByRole('button',{name:'Actualizar chat',exact:true}).click();
    await expect(messages(page).getByText('Pregunta exclusiva del segundo grupo',{exact:true})).toHaveCount(0);
    await expect(messages(other.page).getByText('Pregunta exclusiva del primer grupo',{exact:true})).toHaveCount(0);
    const denied=await page.request.get('/api/v1/classes/sessions/'+f.otherLive.id+'/messages');expect(denied.status()).toBe(404);
    expect(Object.keys(await denied.json())).toEqual(['error']);
    await other.page.goto('/clases/sesiones/'+f.live.id);await expect(other.page.getByRole('alert')).toContainText('ya no está disponible');
    await expect(chat(other.page)).toHaveCount(0);
    expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage" WHERE "classId"=$1 AND text=$2',[f.otherLive.id,'Pregunta exclusiva del primer grupo'])).rows[0].n).toBe(0);
  }finally{await other.context.close();}
});

test('CH59B dos alumnos conservan una sola intención incierta y el historial finalizado queda de solo lectura',async({page,browser,classes:f})=>{
  const other=await second(browser,page,f,f.secondStudent);let writes=0;
  try{
    await page.route('**/api/v1/classes/sessions/'+f.live.id+'/messages',async route=>{
      if(route.request().method()!=='POST'){await route.continue();return;}
      writes++;const response=await route.fetch();expect(response.status()).toBe(201);await route.abort('failed');
    });
    await page.goto('/clases/sesiones/'+f.live.id);await other.page.goto('/clases/sesiones/'+f.live.id);await connected(page);await connected(other.page);
    await enterSend(page,'Una intención confirmada aunque se pierda la respuesta');
    await expect(chat(page).getByText('Resultado incierto.',{exact:true})).toBeVisible();
    await expect(messages(other.page).getByText('Una intención confirmada aunque se pierda la respuesta',{exact:true})).toBeVisible({timeout:10000});
    await chat(page).getByRole('button',{name:'Consultar envío',exact:true}).focus();await page.keyboard.press('Enter');
    await expect(chat(page).getByText('Envío confirmado.',{exact:true})).toBeVisible();expect(writes).toBe(1);
    const response=await page.request.post('/api/v1/classes/sessions/'+f.live.id+'/finish',{headers:{origin:'http://localhost:5173','x-csrf-protection':'1',cookie:`${f.cookieName}=${f.teacher.secret}`},data:{commandId:randomUUID(),expectedRevision:'2'}});
    expect(response.status()).toBe(200);
    for(const p of [page,other.page]){
      await expect(chat(p).getByText(/Historial de solo lectura/)).toBeVisible({timeout:10000});await expect(chat(p).getByLabel('Mensaje',{exact:true})).toBeDisabled();
      await expect(messages(p).getByText('Una intención confirmada aunque se pierda la respuesta',{exact:true})).toBeVisible();
    }
    await other.page.reload();await expect(chat(other.page).getByText(/Historial de solo lectura/)).toBeVisible();
    await expect(chat(other.page).getByRole('button',{name:'Enviar mensaje',exact:true})).toBeDisabled();
    expect(writes).toBe(1);expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage" WHERE "classId"=$1 AND text=$2',[f.live.id,'Una intención confirmada aunque se pierda la respuesta'])).rows[0].n).toBe(1);
  }finally{await other.context.close();}
});

test('CH59C aviso perdido y corte de socket real recuperan por delta con ticket nuevo, sin snapshot o envío automático',async({page,classes:f})=>{
  const links:WebSocketRoute[]=[];let drop=false,lost=0,tickets=0,snapshots=0,writes=0;
  page.on('request',request=>{const url=new URL(request.url());if(url.pathname.endsWith('/socket-tickets'))tickets++;
    if(url.pathname.endsWith('/messages')){if(request.method()==='POST')writes++;else snapshots++;}});
  await page.routeWebSocket('**/api/v1/classes/socket.io/**',route=>{
    const upstream=route.connectToServer();links.push(route);
    upstream.onMessage(message=>{if(drop&&typeof message==='string'&&message.startsWith('42/classes,')){lost++;return;}route.send(message);});
  });
  await page.goto('/clases/sesiones/'+f.live.id);await connected(page);
  const editor=chat(page).getByLabel('Mensaje',{exact:true});await editor.fill('Borrador que no debe enviarse');await editor.focus();
  const publish=async(text:string)=>{const response=await page.request.post('/api/v1/classes/sessions/'+f.live.id+'/messages',{
    headers:{origin:'http://localhost:5173','x-csrf-protection':'1',cookie:`${f.cookieName}=${f.teacher.secret}`},data:{commandId:randomUUID(),text}});expect(response.status()).toBe(201);};
  drop=true;await publish('Mensaje recuperado sin recibir su aviso');
  // Sin aviso, el sondeo de respaldo con socket conectado (CHAT_CONNECTED_POLL_MS=30 s) lo recupera.
  await expect(messages(page).getByText('Mensaje recuperado sin recibir su aviso',{exact:true})).toBeVisible({timeout:35000});
  expect(lost).toBeGreaterThan(0);await expect(editor).toBeFocused();
  drop=false;const before=tickets;await links[0].close({code:1013,reason:'Corte controlado del ensayo'});
  await publish('Mensaje después del corte');await expect.poll(()=>links.length,{timeout:10000}).toBeGreaterThan(1);await connected(page);
  await expect(messages(page).getByText('Mensaje después del corte',{exact:true})).toBeVisible({timeout:10000});
  expect(tickets).toBeGreaterThan(before);expect(snapshots).toBe(1);expect(writes).toBe(0);
  await expect(editor).toHaveValue('Borrador que no debe enviarse');await expect(editor).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
