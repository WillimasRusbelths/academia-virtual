import {test,expect} from '../support/classes-fixture';
import type {WebSocket} from '@playwright/test';
import {navigateWithin} from '../support/polish-races';
import {randomUUID} from 'node:crypto';
import { openPrimaryNavigation } from '../support/accessibility';

test.beforeEach(async({context,classes:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
});

test('CHUI01 alumno y docente reciben cambios automáticamente con avisos Socket.IO vacíos',async({page,browser,classes:f})=>{
  const notices:unknown[]=[];
  page.on('websocket',socket=>{if(new URL(socket.url()).pathname!=='/api/v1/classes/socket.io/')return;
    expect(new URL(socket.url()).searchParams.has('ticket')).toBe(false);
    socket.on('framereceived',frame=>{if(typeof frame.payload==='string'&&frame.payload.startsWith('42/classes,'))notices.push(JSON.parse(frame.payload.slice('42/classes,'.length)));});
  });
  await page.goto('/clases/sesiones/'+f.live.id);
  const chat=page.getByRole('region',{name:'Chat de la clase'});await expect(chat.getByLabel('Mensaje',{exact:true})).toBeEnabled();
  await expect(page.getByText('Chat conectado. Las actualizaciones se consultan automáticamente.',{exact:true})).toBeVisible();
  const literal='<script>window.chatExecuted=true</script> https://example.invalid/';
  await chat.getByLabel('Mensaje',{exact:true}).fill(literal);await chat.getByRole('button',{name:'Enviar mensaje',exact:true}).focus();await page.keyboard.press('Enter');
  await expect(chat.getByRole('list',{name:'Mensajes confirmados'}).getByText(literal,{exact:true})).toBeVisible();expect(await page.evaluate(()=>Reflect.get(window,'chatExecuted'))).toBeUndefined();await expect(chat.locator('a')).toHaveCount(0);
  const teacher=await browser.newContext({baseURL:'http://localhost:5173',viewport:page.viewportSize()??undefined});try{
    await teacher.addCookies([{name:f.cookieName,value:f.teacher.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
    const other=await teacher.newPage();await other.goto('/clases/sesiones/'+f.live.id);const discussion=other.getByRole('region',{name:'Chat de la clase'});
    await expect(discussion.getByRole('list',{name:'Mensajes confirmados'}).getByText(literal,{exact:true})).toBeVisible();await discussion.getByLabel('Mensaje',{exact:true}).fill('Respuesta ficticia del docente');await discussion.getByRole('button',{name:'Enviar mensaje',exact:true}).click();
    await expect(discussion.getByRole('list',{name:'Mensajes confirmados'}).getByText('Respuesta ficticia del docente',{exact:true})).toBeVisible();await expect(chat.getByRole('list',{name:'Mensajes confirmados'}).getByText('Respuesta ficticia del docente',{exact:true})).toBeVisible({timeout:10000});
    expect(notices.length).toBeGreaterThan(0);for(const notice of notices)expect(notice).toEqual(['sync.required',{}]);
    // Fixture facts only: the moderation command/UI is a later block. The
    // current message projections must still remove text for both audiences.
    const message=(await f.pool.query('SELECT id FROM "ClassMessage" WHERE "classId"=$1 AND text=$2',[f.live.id,literal])).rows[0].id;
    const client=await f.pool.connect();try{
      await client.query('BEGIN');await client.query('SELECT id FROM "User" ORDER BY id FOR UPDATE');const seq=(await client.query('UPDATE "ClassSession" SET "lastEventSeq"="lastEventSeq"+1 WHERE id=$1 RETURNING "lastEventSeq"::text AS seq',[f.live.id])).rows[0].seq;
      await client.query('UPDATE "ClassMessage" SET "hiddenAt"=clock_timestamp(),"hiddenBy"=$2,"hiddenEventSeq"=$3 WHERE id=$1',[message,f.teacher.userId,seq]);
      await client.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId","messageId","occurredAt") VALUES ($1,$2,'MESSAGE_HIDDEN',$3,$4,clock_timestamp())`,[f.live.id,seq,f.teacher.userId,message]);await client.query('COMMIT');
    }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
    await chat.getByRole('button',{name:'Actualizar chat',exact:true}).click();await expect(chat.getByText(literal,{exact:true})).toHaveCount(0);await expect(chat.getByText('Mensaje ocultado.',{exact:true})).toBeVisible();
    await discussion.getByRole('button',{name:'Actualizar chat',exact:true}).click();await expect(discussion.getByText(literal,{exact:true})).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }finally{await teacher.close();}
});
test('CHUI05 logout fallido conserva la sesión pero no restaura el borrador o conexión de la generación anterior',async({page,classes:f})=>{
  const sockets=new Set<WebSocket>();let tickets=0,messages=0;
  page.on('websocket',socket=>{if(new URL(socket.url()).pathname==='/api/v1/classes/socket.io/'){sockets.add(socket);socket.on('close',()=>sockets.delete(socket));}});
  page.on('request',request=>{const path=new URL(request.url()).pathname;if(path.endsWith('/socket-tickets'))tickets++;if(request.method()==='POST'&&path.endsWith('/messages'))messages++;});
  await page.goto('/clases/sesiones/'+f.live.id);const chat=page.getByRole('region',{name:'Chat de la clase'});
  await expect(page.getByText('Chat conectado. Las actualizaciones se consultan automáticamente.',{exact:true})).toBeVisible();
  expect(sockets.size).toBe(1);
  await chat.getByLabel('Mensaje',{exact:true}).fill('Borrador anterior al cierre');
  await navigateWithin(page,'/inicio');await expect(page.getByRole('heading',{name:'Mis estudios',exact:true})).toBeVisible();await openPrimaryNavigation(page);
  await page.route('**/api/v1/auth/logout',route=>route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:{code:'TEMPORARILY_UNAVAILABLE',message:'Fallo controlado de transporte'}})}));
  await page.getByRole('button',{name:'Cerrar sesión',exact:true}).click();await expect(page.getByRole('alert')).toBeVisible();await expect(page.getByRole('region',{name:'Chat de la clase'})).toHaveCount(0);
  await expect.poll(()=>sockets.size).toBe(0);const previousTickets=tickets;
  await page.getByRole('button',{name:'Volver a comprobar sesión',exact:true}).click();await openPrimaryNavigation(page);
  expect(sockets.size).toBe(0);expect(tickets).toBe(previousTickets);
  await page.getByRole('link',{name:'Mis clases',exact:true}).click();
  await page.locator('a[href="/clases/grupos/'+f.groupId+'"]').click();await page.locator('a[href="/clases/sesiones/'+f.live.id+'"]').click();
  await expect(page.getByRole('region',{name:'Chat de la clase'}).getByLabel('Mensaje',{exact:true})).toHaveValue('');
  await expect(page.getByText('Chat conectado. Las actualizaciones se consultan automáticamente.',{exact:true})).toBeVisible();
  expect(sockets.size).toBe(1);expect(tickets).toBe(previousTickets+1);expect(messages).toBe(0);
});
test('CHUI06 Upgrade bloqueado conserva sondeo HTTP y borrador sin reenviar mensajes',async({page,classes:f})=>{
  await page.routeWebSocket('**/api/v1/classes/socket.io/**',socket=>socket.close({code:1013,reason:'Ensayo de degradación'}));
  await page.goto('/clases/sesiones/'+f.live.id);const chat=page.getByRole('region',{name:'Chat de la clase'});
  await chat.getByLabel('Mensaje',{exact:true}).fill('Borrador local sin envío');
  const response=await page.request.post('/api/v1/classes/sessions/'+f.live.id+'/messages',{
    headers:{origin:'http://localhost:5173','x-csrf-protection':'1',cookie:`${f.cookieName}=${f.teacher.secret}`},
    data:{commandId:randomUUID(),text:'Mensaje durante degradación'}});
  expect(response.status()).toBe(201);
  await expect(chat.getByRole('list',{name:'Mensajes confirmados'}).getByText('Mensaje durante degradación',{exact:true})).toBeVisible({timeout:12000});
  await expect(chat.getByLabel('Mensaje',{exact:true})).toHaveValue('Borrador local sin envío');
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassMessage" WHERE "classId"=$1 AND text=$2',[f.live.id,'Borrador local sin envío'])).rows[0].n).toBe(0);
});

test('CHUI02 respuesta perdida tras commit real se recupera sin otro POST',async({page,classes:f})=>{
  let writes=0;
  await page.route('**/api/v1/classes/sessions/'+f.live.id+'/messages',async route=>{
    if(route.request().method()!=='POST'){await route.continue();return;}
    writes++;const response=await route.fetch();expect(response.status()).toBe(201);await route.abort('failed');
  });
  await page.goto('/clases/sesiones/'+f.live.id);const chat=page.getByRole('region',{name:'Chat de la clase'});
  await chat.getByLabel('Mensaje',{exact:true}).fill('Envío con respuesta perdida');await chat.getByRole('button',{name:'Enviar mensaje',exact:true}).click();
  await expect(chat.getByText('Resultado incierto.',{exact:true})).toBeVisible();await expect(chat.getByRole('button',{name:'Enviar mensaje',exact:true})).toBeDisabled();
  // The committed projection can arrive by delta while this command's response
  // is uncertain. Only command lookup resolves that local intention.
  await expect(chat.getByRole('list',{name:'Mensajes confirmados'}).getByText('Envío con respuesta perdida',{exact:true})).toBeVisible({timeout:10000});
  await expect(chat.getByText('Resultado incierto.',{exact:true})).toBeVisible();
  await chat.getByRole('button',{name:'Consultar envío',exact:true}).click();await expect(chat.getByRole('list',{name:'Mensajes confirmados'}).getByText('Envío con respuesta perdida',{exact:true})).toBeVisible();expect(writes).toBe(1);
  expect(Number((await f.pool.query('SELECT count(*)::text AS n FROM "ClassMessage" WHERE "classId"=$1 AND text=$2',[f.live.id,'Envío con respuesta perdida'])).rows[0].n)).toBe(1);
});

test('CHUI03 finalizada solo lectura y revocación retira chat y borrador',async({page,classes:f})=>{
  await page.goto('/clases/sesiones/'+f.finished.id);let chat=page.getByRole('region',{name:'Chat de la clase'});
  await expect(chat.getByText(/Historial de solo lectura/)).toBeVisible();await expect(chat.getByLabel('Mensaje',{exact:true})).toBeDisabled();
  await page.goto('/clases/sesiones/'+f.live.id);chat=page.getByRole('region',{name:'Chat de la clase'});await chat.getByLabel('Mensaje',{exact:true}).fill('Borrador que debe desaparecer');
  await f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[f.student.sessionId]);
  await expect(page.getByRole('region',{name:'Chat de la clase'})).toHaveCount(0,{timeout:10000});await expect(page.getByText('Borrador que debe desaparecer')).toHaveCount(0);
});

test('CHUI04 historial anterior conserva foco y no provoca desbordamiento',async({page,classes:f})=>{
  for(let i=0;i<51;i++)await f.seedMessage(f.live.id);
  await page.goto('/clases/sesiones/'+f.live.id);const chat=page.getByRole('region',{name:'Chat de la clase'}),messages=chat.getByRole('list',{name:'Mensajes confirmados'});
  await expect(messages.locator('li')).toHaveCount(50);const older=chat.getByRole('button',{name:'Cargar mensajes anteriores',exact:true});await older.focus();await page.keyboard.press('Enter');
  await expect(messages.locator('li')).toHaveCount(53);await expect(messages).toBeFocused();await expect(chat.getByRole('button',{name:'Actualizar chat',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
