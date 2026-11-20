import {test,expect} from '../support/classes-fixture';

test.beforeEach(async({context,classes:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
});

test('CHUI01 alumno y docente intercambian mensajes confirmados con actualización manual',async({page,browser,classes:f})=>{
  await page.goto('/clases/sesiones/'+f.live.id);
  const chat=page.getByRole('region',{name:'Chat de la clase'});await expect(chat.getByLabel('Mensaje',{exact:true})).toBeEnabled();
  const literal='<script>window.chatExecuted=true</script> https://example.invalid/';
  await chat.getByLabel('Mensaje',{exact:true}).fill(literal);await chat.getByRole('button',{name:'Enviar mensaje',exact:true}).focus();await page.keyboard.press('Enter');
  await expect(chat.getByRole('list',{name:'Mensajes confirmados'}).getByText(literal,{exact:true})).toBeVisible();expect(await page.evaluate(()=>Reflect.get(window,'chatExecuted'))).toBeUndefined();await expect(chat.locator('a')).toHaveCount(0);
  const teacher=await browser.newContext({baseURL:'http://localhost:5173',viewport:page.viewportSize()??undefined});try{
    await teacher.addCookies([{name:f.cookieName,value:f.teacher.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
    const other=await teacher.newPage();await other.goto('/clases/sesiones/'+f.live.id);const discussion=other.getByRole('region',{name:'Chat de la clase'});
    await expect(discussion.getByRole('list',{name:'Mensajes confirmados'}).getByText(literal,{exact:true})).toBeVisible();await discussion.getByLabel('Mensaje',{exact:true}).fill('Respuesta ficticia del docente');await discussion.getByRole('button',{name:'Enviar mensaje',exact:true}).click();
    await expect(discussion.getByRole('list',{name:'Mensajes confirmados'}).getByText('Respuesta ficticia del docente',{exact:true})).toBeVisible();await chat.getByRole('button',{name:'Actualizar chat',exact:true}).click();await expect(chat.getByRole('list',{name:'Mensajes confirmados'}).getByText('Respuesta ficticia del docente',{exact:true})).toBeVisible();
    // Fixture facts only: the moderation command/UI is a later block. The
    // current message projections must still remove text for both audiences.
    const message=(await f.pool.query('SELECT id FROM "ClassMessage" WHERE "classId"=$1 AND text=$2',[f.live.id,literal])).rows[0].id;
    const client=await f.pool.connect();try{
      await client.query('BEGIN');const seq=(await client.query('UPDATE "ClassSession" SET "lastEventSeq"="lastEventSeq"+1 WHERE id=$1 RETURNING "lastEventSeq"::text AS seq',[f.live.id])).rows[0].seq;
      await client.query('UPDATE "ClassMessage" SET "hiddenAt"=clock_timestamp(),"hiddenBy"=$2,"hiddenEventSeq"=$3 WHERE id=$1',[message,f.teacher.userId,seq]);
      await client.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId","messageId","occurredAt") VALUES ($1,$2,'MESSAGE_HIDDEN',$3,$4,clock_timestamp())`,[f.live.id,seq,f.teacher.userId,message]);await client.query('COMMIT');
    }catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
    await chat.getByRole('button',{name:'Actualizar chat',exact:true}).click();await expect(chat.getByText(literal,{exact:true})).toHaveCount(0);await expect(chat.getByText('Mensaje ocultado.',{exact:true})).toBeVisible();
    await discussion.getByRole('button',{name:'Actualizar chat',exact:true}).click();await expect(discussion.getByText(literal,{exact:true})).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  }finally{await teacher.close();}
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
  await expect(chat.getByRole('list',{name:'Mensajes confirmados'}).getByText('Envío con respuesta perdida',{exact:true})).toHaveCount(0);
  await chat.getByRole('button',{name:'Consultar envío',exact:true}).click();await expect(chat.getByRole('list',{name:'Mensajes confirmados'}).getByText('Envío con respuesta perdida',{exact:true})).toBeVisible();expect(writes).toBe(1);
  expect(Number((await f.pool.query('SELECT count(*)::text AS n FROM "ClassMessage" WHERE "classId"=$1 AND text=$2',[f.live.id,'Envío con respuesta perdida'])).rows[0].n)).toBe(1);
});

test('CHUI03 finalizada solo lectura y revocación retira chat y borrador',async({page,classes:f})=>{
  await page.goto('/clases/sesiones/'+f.finished.id);let chat=page.getByRole('region',{name:'Chat de la clase'});
  await expect(chat.getByText(/Historial de solo lectura/)).toBeVisible();await expect(chat.getByLabel('Mensaje',{exact:true})).toBeDisabled();
  await page.goto('/clases/sesiones/'+f.live.id);chat=page.getByRole('region',{name:'Chat de la clase'});await chat.getByLabel('Mensaje',{exact:true}).fill('Borrador que debe desaparecer');
  await f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[f.student.sessionId]);await chat.getByRole('button',{name:'Actualizar chat',exact:true}).click();
  await expect(page.getByRole('region',{name:'Chat de la clase'})).toHaveCount(0);await expect(page.getByText('Borrador que debe desaparecer')).toHaveCount(0);
});

test('CHUI04 historial anterior conserva foco y no provoca desbordamiento',async({page,classes:f})=>{
  for(let i=0;i<51;i++)await f.seedMessage(f.live.id);
  await page.goto('/clases/sesiones/'+f.live.id);const chat=page.getByRole('region',{name:'Chat de la clase'}),messages=chat.getByRole('list',{name:'Mensajes confirmados'});
  await expect(messages.locator('li')).toHaveCount(50);const older=chat.getByRole('button',{name:'Cargar mensajes anteriores',exact:true});await older.focus();await page.keyboard.press('Enter');
  await expect(messages.locator('li')).toHaveCount(53);await expect(messages).toBeFocused();await expect(chat.getByRole('button',{name:'Actualizar chat',exact:true})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
