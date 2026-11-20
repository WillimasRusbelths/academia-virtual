import { afterAll,afterEach,beforeAll,beforeEach,expect,test } from 'vitest';
import { classesChatFixture,type ClassesChatFixture } from '../support/classes-chat-fixture.js';
import type { ClassChangesPage,ClassChatSnapshot } from '../../src/modules/classes/public/classes.js';
import { createClassesFoundation } from '../../src/app.module.js';
import { PostgresSessionStore } from '../../src/modules/identity/infrastructure/session-store.js';

let fixture:ClassesChatFixture,classId:string;
beforeAll(async()=>{fixture=await classesChatFixture('sync');expect((await fixture.request('GET','/groups',undefined,fixture.f.admin.secret)).status).toBe(200);},120000);
beforeEach(async()=>{
  classId=await fixture.freshClass();
  expect((await get('messages')).status,'T048 pending: real GET messages must exist before sync assertions').toBe(200);
  expect((await get('changes','after=0')).status,'T048 pending: real GET changes must exist before sync assertions').toBe(200);
});
afterEach(async()=>{await fixture?.restore();});
afterAll(async()=>{await fixture?.cleanup();});
const get=(kind:'messages'|'changes',query='',secret=fixture.f.student.secret,id=classId)=>fixture.request('GET',`/sessions/${id}/${kind}${query?'?'+query:''}`,undefined,secret);
async function value<T>(response:globalThis.Response):Promise<T>{
  expect(response.status).toBe(200);expect(response.headers.get('cache-control')).toContain('no-store');
  const body=await response.json();expect(Object.keys(body)).toEqual(['data']);return body.data;
}
const snapshot=async(query='',secret=fixture.f.student.secret)=>value<ClassChatSnapshot>(await get('messages',query,secret));
const delta=async(after='0',limit=50,secret=fixture.f.student.secret)=>value<ClassChangesPage>(await get('changes',`after=${after}&limit=${limit}`,secret));
const message=()=>fixture.f.seedMessage(classId);
async function denied(response:globalThis.Response,status:number,code:string){expect(response.status).toBe(status);const body=await response.json();expect(body).not.toHaveProperty('data');expect(body.error.code).toBe(code);}

test('SY01 empty snapshot and delta have exact closed shapes and a zero watermark',async()=>{
  const s=await snapshot();expect(Object.keys(s).sort()).toEqual(['hasOlder','highWatermark','items','nextBeforeSeq','ownRestriction','session']);
  expect(s).toMatchObject({items:[],highWatermark:'0',nextBeforeSeq:null,hasOlder:false,ownRestriction:null,session:{id:classId,state:'LIVE'}});
  expect(await delta()).toEqual({items:[],nextCursor:'0',highWatermark:'0',hasMore:false});
});
test('SY02 newest page is ascending and beforeSeq walks older pages without duplication',async()=>{
  const rows=[];for(let i=0;i<5;i++)rows.push(await message());
  const latest=await snapshot('limit=2');expect(latest.items.map(r=>r.id)).toEqual(rows.slice(3).map(r=>r.id));
  expect(latest).toMatchObject({highWatermark:'5',nextBeforeSeq:'4',hasOlder:true});
  const older=await snapshot('beforeSeq=4&limit=2');expect(older.items.map(r=>r.id)).toEqual(rows.slice(1,3).map(r=>r.id));expect(older).toMatchObject({nextBeforeSeq:'2',hasOlder:true});
  const oldest=await snapshot('beforeSeq=2&limit=2');expect(oldest.items.map(r=>r.id)).toEqual([rows[0].id]);expect(oldest).toMatchObject({nextBeforeSeq:null,hasOlder:false});
});
test('SY03 default page size is fifty; a valid maximum limit remains one hundred',async()=>{
  for(let i=0;i<51;i++)await message();expect((await snapshot()).items).toHaveLength(50);expect((await snapshot('limit=100')).items).toHaveLength(51);
});
test('SY04 holes from non-message events never require contiguous messageSeq',async()=>{
  const first=await message();await fixture.mute(classId,fixture.f.secondStudent.userId);const last=await message();
  expect((await snapshot()).items.map(r=>r.messageSeq)).toEqual([first.messageSeq,last.messageSeq]);expect(last.messageSeq).toBe('3');
});
test('SY05 snapshot H followed by delta after H recovers a message committed in between',async()=>{
  await message();const s=await snapshot(),later=await message(),d=await delta(s.highWatermark);
  expect(d.items).toHaveLength(1);expect(d.items[0]).toMatchObject({type:'MESSAGE_SENT',message:{id:later.id}});expect(d).toMatchObject({nextCursor:'2',highWatermark:'2',hasMore:false});
});
test('SY06 delta pagination advances only through the processed interval, never directly to H',async()=>{
  for(let i=0;i<5;i++)await message();const a=await delta('0',2);expect(a.items.map(r=>r.eventSeq)).toEqual(['1','2']);expect(a).toMatchObject({nextCursor:'2',highWatermark:'5',hasMore:true});
  const b=await delta(a.nextCursor,2);expect(b.items.map(r=>r.eventSeq)).toEqual(['3','4']);expect(b).toMatchObject({nextCursor:'4',hasMore:true});
  const c=await delta(b.nextCursor,2);expect(c.items.map(r=>r.eventSeq)).toEqual(['5']);expect(c).toMatchObject({nextCursor:'5',hasMore:false});
});
test('SY07 hide after the last SEND is still delivered, without any later message',async()=>{
  const row=await message(),s=await snapshot();await fixture.hide(classId,row.id);const d=await delta(s.highWatermark);
  expect(d.items).toHaveLength(1);expect(d.items[0]).toMatchObject({eventSeq:'2',type:'MESSAGE_HIDDEN',message:{id:row.id,hidden:true,viewVersion:'2'}});
  if(d.items[0].type!=='MESSAGE_HIDDEN')throw new Error('Missing hide event');expect(d.items[0].message).not.toHaveProperty('text');
});
test.each(['student','teacher','admin'] as const)('SY08 %s sees current tombstones even for old SEND events',async role=>{
  const row=await message();await fixture.hide(classId,row.id);const secret=fixture.f[role].secret;
  const s=await snapshot('',secret),d=await delta('0',50,secret);expect(s.items[0]).toMatchObject({hidden:true,viewVersion:'2'});expect(s.items[0]).not.toHaveProperty('text');
  for(const change of d.items){if(change.type==='MESSAGE_SENT'||change.type==='MESSAGE_HIDDEN'){expect(change.message.hidden).toBe(true);expect(change.message).not.toHaveProperty('text');}}
  expect(JSON.stringify(d)).not.toContain('Pregunta ficticia sin datos personales');
});
test('SY09 reading older history never replaces the cursor from the initial snapshot',async()=>{
  await message();await message();const initial=await snapshot('limit=1');await message();const older=await snapshot(`beforeSeq=${initial.items[0].messageSeq}&limit=1`);
  expect(older.highWatermark).toBe('3');const d=await delta(initial.highWatermark);expect(d.items.map(r=>r.eventSeq)).toEqual(['3']);
  // The server supplies both watermarks; T049 must preserve the client cursor
  // when applying an older-history page instead of silently adopting its H.
});
test('SY10 a filtered restriction consumes cursor position without revealing another student',async()=>{
  await message();await fixture.mute(classId,fixture.f.secondStudent.userId);await message();
  const d=await delta('1',1);expect(d).toEqual({items:[],nextCursor:'2',highWatermark:'3',hasMore:true});
  expect(JSON.stringify(d)).not.toContain(fixture.f.secondStudent.userId);expect((await delta(d.nextCursor)).items[0]).toMatchObject({eventSeq:'3',type:'MESSAGE_SENT'});
});
test('SY11 own restriction is visible; another restriction is only projected to a manager',async()=>{
  await message();await fixture.mute(classId,fixture.f.student.userId);await fixture.mute(classId,fixture.f.secondStudent.userId);
  const own=await snapshot();expect(own.ownRestriction).toMatchObject({studentId:fixture.f.student.userId,muted:true});expect(own).not.toHaveProperty('restrictions');
  expect(JSON.stringify(own)).not.toContain(fixture.f.secondStudent.userId);
  const manager=await snapshot('',fixture.f.teacher.secret);expect(manager.restrictions?.map(r=>r.studentId).sort()).toEqual([fixture.f.student.userId,fixture.f.secondStudent.userId].sort());
});
test.each(['after=-1','after=01','after=1.0','after=1e2','after=+1','after=9223372036854775808','after=0&after=1','limit=0&after=0','limit=101&after=0','after=0&unknown=1',''])('SY12 invalid delta query %s is rejected',async query=>{
  await denied(await get('changes',query),400,'VALIDATION_ERROR');
});
test.each(['limit=0','limit=101','limit=01','beforeSeq=-1','beforeSeq=1.0','beforeSeq=01','beforeSeq=1&beforeSeq=2','unknown=1'])('SY13 invalid history query %s is rejected',async query=>{
  await denied(await get('messages',query),400,'VALIDATION_ERROR');
});
test('SY14 a future global cursor requests explicit resynchronization, never an empty apparent success',async()=>{
  await denied(await get('changes','after=1'),409,'CHAT_SYNC_REQUIRED');
});
test('SY15 FINISHED retains authorized history, while PREPARED has no conversation',async()=>{
  const row=await message();await fixture.f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE id=$1`,[classId]);
  expect((await snapshot()).items.map(r=>r.id)).toEqual([row.id]);await denied(await get('messages','',fixture.f.student.secret,fixture.f.prepared.id),409,'CLASS_STATE_CONFLICT');
});
test.each(['otherStudent','unEnrolledStudent','reservationStudent','otherTeacher'] as const)('SY16 %s has no foreign history or cursor metadata',async role=>{
  await message();await denied(await get('messages','',fixture.f[role].secret),404,'NOT_FOUND');await denied(await get('changes','after=0',fixture.f[role].secret),404,'NOT_FOUND');
});
test('SY17 original enrollment expiry denies snapshot and delta at the exact boundary',async()=>{
  await message();expect((await snapshot('',fixture.f.temporalStudent.secret)).items).toHaveLength(1);await fixture.f.set(fixture.f.validUntil);
  await denied(await get('messages','',fixture.f.temporalStudent.secret),404,'NOT_FOUND');await denied(await get('changes','after=0',fixture.f.temporalStudent.secret),404,'NOT_FOUND');
});
test('SY18 passive delta does not renew idle or absolute expiration',async()=>{
  const activity=async()=>(await fixture.f.pool.query('SELECT "lastAcceptedAt"::text,"absoluteExpiresAt"::text FROM "Session" WHERE id=$1',[fixture.f.student.sessionId])).rows[0];
  const before=await activity();for(let i=0;i<3;i++)expect((await delta()).highWatermark).toBe('0');expect(await activity()).toEqual(before);
});
test('SY19 snapshot SHARE lock holds projection and H together before a waiting writer commits',async()=>{
  await message();const actor=(await new PostgresSessionStore(fixture.f.pool).lookup(fixture.f.student.secret))!;
  let release!:()=>void,entered!:()=>void,readerPid=0;const gate=new Promise<void>(r=>{release=r;}),inside=new Promise<void>(r=>{entered=r;});
  let writer:ReturnType<typeof message>|undefined;
  const reader=createClassesFoundation(fixture.f.environment,fixture.f.pool).run(actor,'classes:participate-enrolled',{kind:'CLASS',id:classId},'READ',async c=>{
    // The coordinator has already acquired its class SHARE lock. Query its PID
    // through the fixture pool only via pg_locks below; no permissive adapter.
    const s=await c.chat.history(classId,{limit:50});entered();await gate;return s;
  });
  try{
    await Promise.race([inside,reader.then(()=>{throw new Error('Snapshot did not reach its barrier.');})]);writer=message();
    for(let i=0;i<100;i++){
      const blocked=(await fixture.f.pool.query<{pid:number}>(`SELECT l.pid FROM pg_locks l WHERE l.relation='"ClassSession"'::regclass AND l.mode='RowShareLock' AND l.granted AND EXISTS (SELECT 1 FROM pg_stat_activity a WHERE cardinality(pg_blocking_pids(a.pid))>0 AND l.pid=ANY(pg_blocking_pids(a.pid)))`)).rows[0];
      if(blocked){readerPid=blocked.pid;break;}await new Promise(r=>setTimeout(r,10));
    }
    expect(readerPid,'Writer must wait for the real snapshot transaction').toBeGreaterThan(0);release();const s=await reader;await writer;
    expect(s.highWatermark).toBe('1');const d=await delta(s.highWatermark);expect(d.items.map(r=>r.eventSeq)).toEqual(['2']);
  }finally{release();await Promise.allSettled([reader,...(writer?[writer]:[])]);}
});
test('SY20 sequence and cursor values above Number.MAX_SAFE_INTEGER retain exact decimal strings',async()=>{
  const base='9007199254741000';await fixture.f.pool.query('UPDATE "ClassSession" SET "lastEventSeq"=$2 WHERE id=$1',[classId,base]);
  const row=await message(),s=await snapshot(),d=await delta(base);
  expect(row.messageSeq).toBe('9007199254741001');expect(s.highWatermark).toBe(row.messageSeq);expect(s.items[0].messageSeq).toBe(row.messageSeq);
  expect(d.nextCursor).toBe(row.messageSeq);expect(d.items[0].eventSeq).toBe(row.messageSeq);
});

test('SY21 snapshots and old SEND events project the current minimal author',async()=>{
  await message();const original=(await fixture.f.pool.query('SELECT name FROM "User" WHERE id=$1',[fixture.f.student.userId])).rows[0].name;
  try{
    await fixture.f.pool.query('UPDATE "User" SET name=$2 WHERE id=$1',[fixture.f.student.userId,'Autor actualizado ficticio']);
    const s=await snapshot(),d=await delta();
    expect(s.items[0].author).toEqual({id:fixture.f.student.userId,name:'Autor actualizado ficticio',role:'STUDENT'});
    expect(d.items[0]).toMatchObject({type:'MESSAGE_SENT',message:{author:s.items[0].author}});
    expect(Object.keys(s.items[0].author).sort()).toEqual(['id','name','role']);
  }finally{await fixture.f.pool.query('UPDATE "User" SET name=$2 WHERE id=$1',[fixture.f.student.userId,original]);}
});

test('SY22 old mute events use the current restriction and a final filtered page still advances to H',async()=>{
  await fixture.mute(classId,fixture.f.student.userId);
  await fixture.f.pool.query('UPDATE "ClassSession" SET "lastEventSeq"=2 WHERE id=$1',[classId]);
  await fixture.f.pool.query(`UPDATE "ClassStudentRestriction" SET muted=false,revision=2,"lastEventSeq"=2,"updatedAt"=clock_timestamp() WHERE "classId"=$1 AND "studentId"=$2`,[classId,fixture.f.student.userId]);
  await fixture.f.pool.query(`INSERT INTO "ClassChange" ("classId","eventSeq",type,"actorId","targetStudentId",revision,"occurredAt") VALUES ($1,2,'STUDENT_UNMUTED',$2,$3,2,clock_timestamp())`,[classId,fixture.f.teacher.userId,fixture.f.student.userId]);
  const d=await delta();expect(d.items).toHaveLength(2);
  for(const item of d.items)expect(item).toMatchObject({restriction:{muted:false,revision:'2',viewVersion:'2'}});
  await fixture.mute(classId,fixture.f.secondStudent.userId);
  expect(await delta('2',1)).toEqual({items:[],nextCursor:'3',highWatermark:'3',hasMore:false});
});

test('SY23 old video change events expose only the current reference revision, never its ID',async()=>{
  const actor=(await new PostgresSessionStore(fixture.f.pool).lookup(fixture.f.teacher.secret))!;
  const api=createClassesFoundation(fixture.f.environment,fixture.f.pool);
  const {randomUUID}=await import('node:crypto');
  await api.video.setReference(actor,classId,{commandId:randomUUID(),expectedRevision:'0',videoId:'abcdefghijk'});
  await api.video.setReference(actor,classId,{commandId:randomUUID(),expectedRevision:'1',videoId:null});
  const d=await delta();expect(d.items).toHaveLength(2);
  for(const item of d.items)expect(item).toMatchObject({type:'VIDEO_REFERENCE_CHANGED',revision:'2'});
  expect(JSON.stringify(d)).not.toContain('abcdefghijk');
});

test('SY24 history orders bigint columns numerically across digit boundaries on every page',async()=>{
  const rows=[];for(let i=0;i<12;i++)rows.push(await message());
  const recent=await snapshot('limit=4');expect(recent.items.map(m=>m.id)).toEqual(rows.slice(8).map(m=>m.id));
  expect(recent.nextBeforeSeq).toBe('9');
  const older=await snapshot(`limit=4&beforeSeq=${recent.nextBeforeSeq}`);
  expect(older.items.map(m=>m.id)).toEqual(rows.slice(4,8).map(m=>m.id));expect(older.nextBeforeSeq).toBe('5');
});

test('SY25 delta orders bigint event columns numerically without omitting events after pagination',async()=>{
  for(let i=0;i<12;i++)await message();
  const first=await delta('0',10);expect(first.items.map(m=>m.eventSeq)).toEqual(Array.from({length:10},(_,i)=>(i+1).toString()));
  expect(first).toMatchObject({nextCursor:'10',highWatermark:'12',hasMore:true});
  const rest=await delta(first.nextCursor,10);expect(rest.items.map(m=>m.eventSeq)).toEqual(['11','12']);expect(rest.hasMore).toBe(false);
});
