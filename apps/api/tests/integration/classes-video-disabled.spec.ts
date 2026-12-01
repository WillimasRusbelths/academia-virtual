import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { classesTemporalFixture, type ClassesTemporalFixture } from '../support/classes-temporal.js';
import { us1Http } from '../support/us1-http.js';
import { financialFingerprint } from '../support/enrollment-maintenance.js';
import { SecurityEvents } from '../../src/infrastructure/logging/security-events.js';

let f: ClassesTemporalFixture, http: Awaited<ReturnType<typeof us1Http>>, fingerprint: string;
let directory: string | undefined, logs: SecurityEvents | undefined;
beforeAll(async () => {
  f = await classesTemporalFixture(); fingerprint = await financialFingerprint(f.pool);
  directory = mkdtempSync(path.join(tmpdir(), 'classes-video-disabled-')); logs = new SecurityEvents(directory);
  http = await us1Http({ context: f, clock: f.clock }, f.environment.appOrigin, logs);
}, 120000);
afterAll(async () => {
  try { if (f) expect(await financialFingerprint(f.pool)).toBe(fingerprint); }
  finally {
    try { await http?.close(); } finally {
      try { await f?.cleanup(); } finally {
        logs?.onApplicationShutdown();
        if (directory && path.dirname(directory) === tmpdir()) rmSync(directory, { recursive: true, force: true });
      }
    }
  }
});
function get(route: string, secret = f.student.secret) {
  return fetch(http.url + '/api/v1/classes' + route, { headers: http.headers(secret) });
}
async function data(route: string, secret = f.student.secret) {
  const response = await get(route, secret); expect(response.status, route).toBe(200);
  expect(response.headers.get('cache-control')).toContain('no-store');
  const body = await response.json(); expect(Object.keys(body)).toEqual(['data']); return body.data;
}
async function denied(route: string, secret: string, status = 404, code = 'NOT_FOUND') {
  const response = await get(route, secret); expect(response.status, route).toBe(status);
  const body = await response.json(); expect(body).not.toHaveProperty('data');
  expect(body.error).toMatchObject({ code, message: expect.any(String), requestId: expect.any(String) });
  return body.error.message;
}
beforeEach(async () => {
  await f.set(f.confirmedAt + 1n);
  expect((await get('/groups', f.admin.secret)).status, 'Read handlers must exist before testing denials').toBe(200);
});

const video=()=>`/sessions/${f.live.id}/video`;
test.each(['student','teacher','admin'] as const)('%s gets only NOT_CONFIGURED from an authorized LIVE class',async actor=>{
  expect(await data(video(),f[actor].secret)).toEqual({status:'NOT_CONFIGURED'});
});
test.each(['prepared','finished'] as const)('%s returns CLASS_NOT_LIVE without a reference',async state=>{
  expect(await data(`/sessions/${f[state].id}/video`)).toEqual({status:'CLASS_NOT_LIVE'});
});
test('passive reads never change activity or renew the cookie',async()=>{
  const activity=async()=>(await f.pool.query('SELECT "lastAcceptedAt"::text,"absoluteExpiresAt"::text FROM "Session" WHERE id=$1',[f.student.sessionId])).rows[0];
  const before=await activity();
  for(let n=0;n<3;n++) {const response=await get(video());expect(response.status).toBe(200);expect(response.headers.get('set-cookie')).toBeNull();expect(await response.json()).toEqual({data:{status:'NOT_CONFIGURED'}});}
  expect(await activity()).toEqual(before);
});
test.each([-1n,0n,1n])('video respects the original exclusive end boundary %+s microseconds',async delta=>{
  await f.set(f.validUntil+delta);
  if(delta<0n)expect(await data(video(),f.temporalStudent.secret)).toEqual({status:'NOT_CONFIGURED'});
  else await denied(video(),f.temporalStudent.secret);
});
test.each(['otherStudent','unEnrolledStudent','historicalStudent','previousTeacher'] as const)('%s gets no video reference or distinguishing data',async actor=>{
  await denied(video(),f[actor].secret);
});
test('cancelled, foreign and unknown video references have the same safe response',async()=>{
  const messages=[];
  for(const id of [f.cancelled.id,f.otherLive.id,'00000000-0000-4000-8000-000000000000'])messages.push(await denied(`/sessions/${id}/video`,f.student.secret));
  expect(new Set(messages).size).toBe(1);
});
test('previous authorization is not reused after session revocation',async()=>{
  await data(video(),f.secondStudent.secret);
  await f.pool.query('UPDATE "Session" SET "revokedAt"=clock_timestamp() WHERE id=$1',[f.secondStudent.sessionId]);
  try {await denied(video(),f.secondStudent.secret,401,'AUTH_REQUIRED');}
  finally {await f.pool.query('UPDATE "Session" SET "revokedAt"=NULL WHERE id=$1',[f.secondStudent.sessionId]);}
});
