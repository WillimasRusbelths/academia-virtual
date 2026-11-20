import { randomUUID } from 'node:crypto';
import { test,expect } from '../support/classes-fixture';
import type { Page } from '@playwright/test';

// Real first-party API/PG; the provider is explicitly controlled. This proves
// browser integration, never real YouTube playback, account consent or quality.
async function fakeProvider(page:Page) {
  await page.route('https://www.youtube.com/iframe_api',route=>route.fulfill({contentType:'text/javascript',body:`
    window.__videoTest={plays:0,destroys:0,events:null};
    window.YT={Player:class { constructor(iframe,options){this.iframe=iframe;this.events=options.events;window.__videoTest.events=this.events;setTimeout(()=>this.events.onReady(),0);}
      playVideo(){window.__videoTest.plays++;this.events.onStateChange({data:1});}
      destroy(){window.__videoTest.destroys++;this.iframe.remove();} }};
    window.onYouTubeIframeAPIReady();
  `}));
  await page.route('https://www.youtube.com/embed/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="es"><title>Proveedor simulado</title><body>Video simulado</body></html>'}));
}
const csrf={origin:'http://localhost:5173','X-CSRF-Protection':'1'};
test.beforeEach(async({context,classes:f})=>{
  await context.addCookies([{name:f.cookieName,value:f.teacher.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
});
for(const role of ['teacher','admin'] as const)test(`CV01 ${role}: guardar y retirar referencia con teclado sin modificar revisión de clase`,async({page,context,classes:f})=>{
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f[role].secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const external:string[]=[];page.on('request',r=>{if(r.url().startsWith('https://www.youtube.com/'))external.push('provider');});
  await page.goto(`/clases/sesiones/${f.prepared.id}`);
  await expect(page.getByText('Revisión del video: 0.',{exact:true})).toBeVisible();
  await page.getByLabel('ID de video',{exact:true}).fill('https://www.youtube.com/watch?v=test_id0001');
  await page.getByRole('button',{name:'Guardar referencia de video'}).click();await expect(page.getByRole('status')).toContainText(['Usa solo el ID']);
  expect((await f.pool.query('SELECT count(*)::int AS n FROM "ClassVideoReference" WHERE "classId"=$1',[f.prepared.id])).rows[0].n).toBe(0);
  await page.getByLabel('ID de video',{exact:true}).fill('test_id0001');await page.getByRole('button',{name:'Guardar referencia de video'}).focus();await page.keyboard.press('Enter');
  await expect(page.getByText('Revisión del video: 1.',{exact:true})).toBeVisible();
  expect((await f.pool.query('SELECT revision::text FROM "ClassSession" WHERE id=$1',[f.prepared.id])).rows[0].revision).toBe('1');
  await page.getByLabel('ID de video',{exact:true}).fill('');await page.getByRole('button',{name:'Guardar referencia de video'}).click();
  await expect(page.getByText('Revisión del video: 2.',{exact:true})).toBeVisible();
  expect((await f.pool.query('SELECT "videoId",revision::text FROM "ClassVideoReference" WHERE "classId"=$1',[f.prepared.id])).rows[0]).toEqual({videoId:null,revision:'2'});
  expect(external).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('CV02 player oficial con proveedor simulado: CSP, origen, referer, sin autoplay y retirada al finalizar',async({page,context,classes:f})=>{
  await fakeProvider(page);
  expect((await page.request.put(`/api/v1/classes/sessions/${f.live.id}/video-reference`,{headers:csrf,data:{commandId:randomUUID(),expectedRevision:'0',videoId:'test_id0001'}})).status()).toBe(200);
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  const requests:string[]=[];page.on('request',r=>{if(r.url()==='https://www.youtube.com/iframe_api')requests.push(r.headers().referer??'');});
  await page.goto(`/clases/sesiones/${f.live.id}`);
  await expect(page.getByText('Reproductor preparado.',{exact:false})).toBeVisible();
  const iframe=page.locator('iframe');await expect(iframe).toHaveCount(1);
  const src=new URL((await iframe.getAttribute('src'))!);expect(src.origin).toBe('https://www.youtube.com');expect(src.pathname).toBe('/embed/test_id0001');
  expect(src.searchParams.get('origin')).toBe('http://localhost:5173');expect(src.searchParams.get('autoplay')).toBe('0');expect(src.searchParams.get('enablejsapi')).toBe('1');
  await expect(iframe).toHaveAttribute('referrerpolicy','strict-origin');expect(requests).toEqual(['http://localhost:5173/']);
  expect(await page.locator('meta[name="referrer"]').getAttribute('content')).toBe('no-referrer');
  expect(await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content')).toContain('frame-src https://www.youtube.com');
  expect(await page.evaluate(()=>Reflect.get(window,'__videoTest').plays)).toBe(0);
  const size=await iframe.boundingBox();expect(size!.width).toBeGreaterThanOrEqual(200);expect(size!.height).toBeGreaterThanOrEqual(200);
  await page.getByRole('button',{name:'Reproducir video',exact:true}).click();await expect(page.getByText('Reproduciendo video.',{exact:true})).toBeVisible();
  await f.pool.query(`WITH instant AS MATERIALIZED (SELECT clock_timestamp() AS at)
    UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=instant.at,"updatedAt"=instant.at
    FROM instant WHERE id=$1`,[f.live.id]);
  await expect(iframe).toHaveCount(0,{timeout:12000});await expect(page.getByText('La clase no está en curso.',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>Reflect.get(window,'__videoTest').destroys)).toBe(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('CV03 respuesta PUT perdida se recupera por comando sin repetir escritura',async({page,classes:f})=>{
  let writes=0;
  await page.route(`**/api/v1/classes/sessions/${f.prepared.id}/video-reference`,async route=>{
    if(route.request().method()!=='PUT'){await route.continue();return;}
    writes++;const response=await route.fetch();expect(response.status()).toBe(200);await route.abort('failed');
  });
  await page.goto(`/clases/sesiones/${f.prepared.id}`);await expect(page.getByLabel('ID de video')).toBeEnabled();
  await page.getByLabel('ID de video').fill('test_id0001');await page.getByRole('button',{name:'Guardar referencia de video'}).click();
  await expect(page.getByRole('button',{name:'Consultar comando de video pendiente'})).toBeVisible();await expect(page.getByLabel('ID de video')).toBeDisabled();
  await page.getByRole('button',{name:'Consultar comando de video pendiente'}).click();await expect(page.getByText('Revisión del video: 1.',{exact:true})).toBeVisible();
  expect(writes).toBe(1);expect((await f.pool.query(`SELECT count(*)::int AS n FROM "ClassAuditEvent" WHERE "classId"=$1 AND operation='VIDEO_REFERENCE_SET'`,[f.prepared.id])).rows[0].n).toBe(1);
});
test('CV04 cambio de referencia y pérdida de sesión retiran instancias y callbacks antiguos',async({page,context,classes:f})=>{
  await fakeProvider(page);
  await page.request.put(`/api/v1/classes/sessions/${f.live.id}/video-reference`,{headers:csrf,data:{commandId:randomUUID(),expectedRevision:'0',videoId:'test_id0001'}});
  await context.clearCookies();await context.addCookies([{name:f.cookieName,value:f.student.secret,url:'http://localhost:5173',httpOnly:true,sameSite:'Lax'}]);
  await page.goto(`/clases/sesiones/${f.live.id}`);await expect(page.getByText('Reproductor preparado.',{exact:false})).toBeVisible();
  await page.evaluate(()=>Reflect.set(window,'__oldEvents',Reflect.get(window,'__videoTest').events));
  await f.pool.query(`UPDATE "ClassVideoReference" SET "videoId"='test_id0002',revision=revision+1,"updatedAt"=clock_timestamp() WHERE "classId"=$1`,[f.live.id]);
  await expect(page.locator('iframe')).toHaveAttribute('src',/\/embed\/test_id0002\?/,{timeout:12000});
  await page.evaluate(()=>Reflect.get(window,'__oldEvents').onStateChange({data:1}));await expect(page.getByText('Reproduciendo video.',{exact:true})).toHaveCount(0);
  await f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[f.student.sessionId]);
  await expect(page.locator('iframe')).toHaveCount(0,{timeout:12000});await expect(page.getByRole('heading',{name:'Iniciar sesión'})).toBeVisible();
});
