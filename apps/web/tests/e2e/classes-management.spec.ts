import { randomUUID } from 'node:crypto';
import { test,expect } from '../support/classes-fixture';
import {contrastCheckpoint} from '../support/polish-contrast';
import {checkSemantics} from '../support/polish-semantics';

test.beforeEach(async({context,classes:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.teacher.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
});
const csrf={origin:'http://localhost:5173','X-CSRF-Protection':'1'};
for(const role of ['teacher','admin'] as const)test(`CM01 ${role}: preparar, corregir, iniciar y finalizar con persistencia y teclado`,async({page,context,classes:f})=>{
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f[role].secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const groupId=await f.seedGroup(role==='admin'?f.otherTeacher.userId:f.teacher.userId);
  await page.goto(`/clases/grupos/${groupId}`);await page.getByLabel('Título',{exact:true}).fill('Clase E2E ficticia');
  await page.getByLabel('Descripción opcional').fill('Texto de ensayo');
  await page.getByRole('button',{name:'Preparar clase',exact:true}).focus();await page.keyboard.press('Enter');
  await expect(page.getByText('Estado: Preparada. Revisión 1.',{exact:true})).toBeVisible();
  await expect(page.getByText('1 resultado. Página 1.',{exact:true})).toBeVisible();
  const row=(await f.pool.query('SELECT id,state,"createdBy","startedAt" FROM "ClassSession" WHERE "groupId"=$1',[groupId])).rows[0];
  expect(row).toMatchObject({state:'PREPARED',createdBy:f[role].userId,startedAt:null});
  await page.getByLabel('Título',{exact:true}).fill('Corrección E2E');await page.getByRole('button',{name:'Guardar corrección'}).click();
  await expect(page.getByText('Estado: Preparada. Revisión 2.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Iniciar clase',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Confirmar inicio'})).toBeVisible();await page.keyboard.press('Tab');
  await expect(page.getByRole('button',{name:'Volver sin cambios'})).toBeFocused();await page.keyboard.press('Enter');
  await expect(page.getByLabel('Título',{exact:true})).toBeFocused();
  expect((await f.pool.query('SELECT state FROM "ClassSession" WHERE id=$1',[row.id])).rows[0].state).toBe('PREPARED');
  await page.getByRole('button',{name:'Iniciar clase',exact:true}).click();await page.getByRole('button',{name:'Confirmar cambio de estado'}).click();
  await expect(page.getByText('Estado: En curso. Revisión 3.',{exact:true})).toBeVisible();
  await expect(page.getByText('El estado de la clase no confirma una señal de video.',{exact:false})).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.getByRole('button',{name:'Finalizar clase',exact:true}).click();await page.getByRole('button',{name:'Confirmar cambio de estado'}).click();
  await expect(page.getByText('Estado: Finalizada. Revisión 4.',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Iniciar clase',exact:true})).toHaveCount(0);
  const stored=(await f.pool.query('SELECT state,revision::text,"lastEventSeq"::text,"createdBy","finishedAt" IS NOT NULL AS finished FROM "ClassSession" WHERE id=$1',[row.id])).rows[0];
  expect(stored).toEqual({state:'FINISHED',revision:'4',lastEventSeq:'4',createdBy:f[role].userId,finished:true});
  for(const table of ['ClassChange','ClassCommand','ClassAuditEvent'])expect((await f.pool.query(`SELECT count(*)::int AS n FROM "${table}" WHERE "classId"=$1`,[row.id])).rows[0].n).toBe(4);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('CM02 ajeno, alumno y visitante se deniegan con rutas reales',async({page,context,classes:f})=>{
  expect((await page.request.get(`/api/v1/classes/groups/${f.groupId}`)).status()).toBe(200);
  expect((await page.request.get(`/api/v1/classes/groups/${f.otherGroupId}`)).status()).toBe(404);
  await page.goto(`/clases/grupos/${f.otherGroupId}`);await expect(page.getByText('Recurso no encontrado.',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Título',{exact:true})).toHaveCount(0);
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  expect((await page.request.post(`/api/v1/classes/groups/${f.groupId}/sessions`,{headers:csrf,data:{commandId:randomUUID(),title:'No autorizado',description:null}})).status()).toBe(403);
  await page.goto('/clases');await expect(page.getByRole('heading',{name:'Mis clases'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Preparar clase',exact:true})).toHaveCount(0);
  await context.clearCookies();expect((await page.request.get(`/api/v1/classes/sessions/${f.prepared.id}`)).status()).toBe(401);
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassSession" WHERE title=$1',['No autorizado'])).rows[0].n).toBe(0);
});

test('CM03 revisión obsoleta conserva borrador y exige comparación/adopción explícita',async({page,classes:f})=>{
  await page.goto(`/clases/sesiones/${f.prepared.id}`);await page.getByLabel('Título',{exact:true}).fill('Mi borrador');
  const remote=await page.request.patch(`/api/v1/classes/sessions/${f.prepared.id}`,{headers:csrf,data:{commandId:randomUUID(),expectedRevision:'1',title:'Cambio remoto',description:'Servidor'}});expect(remote.status()).toBe(200);
  await page.getByRole('button',{name:'Guardar corrección'}).click();await expect(page.getByRole('heading',{name:'Revisar conflicto'})).toBeVisible();
  await expect(page.getByLabel('Título',{exact:true})).toHaveValue('Mi borrador');
  await page.getByRole('button',{name:'Consultar versión actual'}).click();await expect(page.getByText('Servidor: Cambio remoto; Servidor. Preparada, revisión 2.',{exact:true})).toBeVisible();
  await contrastCheckpoint(page,'classes:conflict');
  await checkSemantics(page,'classes:conflict');
  await page.getByRole('button',{name:'Adoptar revisión actual y conservar mi borrador'}).click();await page.getByRole('button',{name:'Guardar corrección'}).click();
  await expect(page.getByText('Estado: Preparada. Revisión 3.',{exact:true})).toBeVisible();
  expect((await f.pool.query('SELECT title,revision::text,"createdBy" FROM "ClassSession" WHERE id=$1',[f.prepared.id])).rows[0]).toEqual({title:'Mi borrador',revision:'3',createdBy:f.previousTeacher.userId});
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassCommand" WHERE "classId"=$1',[f.prepared.id])).rows[0].n).toBe(2);
});

test('CM04 respuesta perdida tras COMMIT real recupera la clase y replay no duplica efectos',async({page,classes:f})=>{
  let posts=0,payload:Record<string,unknown>|undefined;
  const groupId=await f.seedGroup();
  await page.route(`**/api/v1/classes/groups/${groupId}/sessions`,async route=>{
    if(route.request().method()!=='POST')return route.continue();posts++;payload=route.request().postDataJSON();
    const actual=await route.fetch();expect(actual.status()).toBe(201);await route.abort('failed');
  });
  await page.goto(`/clases/grupos/${groupId}`);await page.getByLabel('Título',{exact:true}).fill('Respuesta perdida');await page.getByRole('button',{name:'Preparar clase',exact:true}).click();
  await expect(page.getByRole('button',{name:'Consultar comando pendiente'})).toBeVisible();
  await contrastCheckpoint(page,'classes:uncertain');
  await checkSemantics(page,'classes:uncertain');
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassSession" WHERE "groupId"=$1',[groupId])).rows[0].n).toBe(1);
  await page.getByRole('button',{name:'Consultar comando pendiente'}).click();await expect(page.getByText('Estado: Preparada. Revisión 1.',{exact:true})).toBeVisible();expect(posts).toBe(1);
  const replay=await page.request.post(`/api/v1/classes/groups/${groupId}/sessions`,{headers:csrf,data:payload});expect(replay.status()).toBe(200);expect((await replay.json()).data.command.replayed).toBe(true);
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassCommand" WHERE "groupId"=$1',[groupId])).rows[0].n).toBe(1);
});

test('CM05 petición sin COMMIT requiere consulta y reintento manual de la misma intención',async({page,classes:f})=>{
  const groupId=await f.seedGroup(),payloads:unknown[]=[];
  await page.route(`**/api/v1/classes/groups/${groupId}/sessions`,async route=>{
    if(route.request().method()!=='POST')return route.continue();payloads.push(route.request().postDataJSON());
    if(payloads.length===1)return route.abort('failed');await route.continue();
  });
  await page.goto(`/clases/grupos/${groupId}`);await page.getByLabel('Título',{exact:true}).fill('Reintento manual');await page.getByRole('button',{name:'Preparar clase',exact:true}).click();
  await expect(page.getByRole('button',{name:'Consultar comando pendiente'})).toBeVisible();
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassSession" WHERE "groupId"=$1',[groupId])).rows[0].n).toBe(0);
  await page.getByRole('button',{name:'Consultar comando pendiente'}).click();await expect(page.getByRole('button',{name:'Reintentar la misma intención'})).toBeVisible();expect(payloads).toHaveLength(1);
  await page.getByRole('button',{name:'Reintentar la misma intención'}).click();await expect(page.getByText('Estado: Preparada. Revisión 1.',{exact:true})).toBeVisible();
  expect(payloads).toHaveLength(2);expect(payloads[1]).toEqual(payloads[0]);
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassCommand" WHERE "groupId"=$1',[groupId])).rows[0].n).toBe(1);
});

test('CM06 pérdida de asignación retira recurso/borrador sin persistir el intento',async({page,classes:f})=>{
  await page.goto(`/clases/sesiones/${f.prepared.id}`);await page.getByLabel('Título',{exact:true}).fill('Borrador privado');
  await f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[f.groupId,f.otherTeacher.userId]);
  await page.getByRole('button',{name:'Guardar corrección'}).click();await expect(page.getByText('El recurso ya no está disponible para esta sesión.',{exact:true})).toBeVisible();
  await expect(page.getByLabel('Título',{exact:true})).toHaveCount(0);await expect(page.getByText('Borrador privado',{exact:true})).toHaveCount(0);
  expect((await f.pool.query('SELECT title,revision::text FROM "ClassSession" WHERE id=$1',[f.prepared.id])).rows[0]).toEqual({title:'Clase ficticia',revision:'1'});
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassCommand" WHERE "classId"=$1',[f.prepared.id])).rows[0].n).toBe(0);
});

test('CM07 cancelar es terminal, mantiene edición histórica y no deja iniciar después',async({page,classes:f})=>{
  await page.goto(`/clases/sesiones/${f.prepared.id}`);await expect(page.getByLabel('Título',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Cancelar clase',exact:true}).click();await page.getByRole('button',{name:'Confirmar cambio de estado'}).click();
  await expect(page.getByText('Estado: Cancelada. Revisión 2.',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Iniciar clase',exact:true})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Guardar corrección'})).toBeVisible();
  const denied=await page.request.post(`/api/v1/classes/sessions/${f.prepared.id}/start`,{headers:csrf,data:{commandId:randomUUID(),expectedRevision:'2'}});expect(denied.status()).toBe(409);
  expect((await denied.json()).error.code).toBe('CLASS_STATE_CONFLICT');
  expect((await f.pool.query('SELECT state,"startedAt","cancelledAt" IS NOT NULL AS cancelled FROM "ClassSession" WHERE id=$1',[f.prepared.id])).rows[0]).toEqual({state:'CANCELLED',startedAt:null,cancelled:true});
  expect((await f.pool.query('SELECT type FROM "ClassChange" WHERE "classId"=$1',[f.prepared.id])).rows).toEqual([{type:'CANCELLED'}]);
});

test('CM08 textos HTML permanecen inertes y grupo/creador no cambian al corregir',async({page,classes:f})=>{
  const title='<img src=x onerror=window.classesXss=1>',description='<script>window.classesXss=2</script>';
  const before=(await f.pool.query('SELECT "groupId","createdBy","createdAt"::text FROM "ClassSession" WHERE id=$1',[f.prepared.id])).rows[0];
  await page.goto(`/clases/sesiones/${f.prepared.id}`);await page.getByLabel('Título',{exact:true}).fill(title);await page.getByLabel('Descripción opcional').fill(description);
  await page.getByRole('button',{name:'Guardar corrección'}).click();await expect(page.getByText('Estado: Preparada. Revisión 2.',{exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();await expect(page.getByLabel('Descripción opcional')).toHaveValue(description);
  await expect(page.locator('img')).toHaveCount(0);expect(await page.evaluate(()=>Reflect.get(window,'classesXss'))).toBeUndefined();
  expect((await f.pool.query('SELECT "groupId","createdBy","createdAt"::text FROM "ClassSession" WHERE id=$1',[f.prepared.id])).rows[0]).toEqual(before);
  const denied=await page.request.patch(`/api/v1/classes/sessions/${f.prepared.id}`,{headers:csrf,data:{commandId:randomUUID(),expectedRevision:'2',title:'No cambiar grupo',description:null,groupId:f.otherGroupId}});
  expect(denied.status()).toBe(400);expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassCommand" WHERE "classId"=$1',[f.prepared.id])).rows[0].n).toBe(1);
});
