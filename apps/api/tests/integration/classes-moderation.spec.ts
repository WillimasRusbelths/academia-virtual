import {randomUUID} from 'node:crypto';
import {afterAll,afterEach,beforeAll,beforeEach,expect,test} from 'vitest';
import {classesChatFixture,type ClassesChatFixture} from '../support/classes-chat-fixture.js';

// T063: real AppModule + PostgreSQL, no test moderation controller/SQL effects.
// All three positive route gates precede every denial assertion. A missing
// handler must remain red, never masquerade as a successful NOT_FOUND test.
let s:ClassesChatFixture,classId:string,messageId:string;
const command=()=>({commandId:randomUUID()});
const messages=()=>`/sessions/${classId}/messages`;
const hide=(id=messageId)=>`${messages()}/${id}/hide`;
const restriction=(action:'mute'|'unmute',studentId=s.f.student.userId)=>`/sessions/${classId}/students/${studentId}/${action}`;
const request=(method:'GET'|'POST',route:string,body?:unknown,secret=s.f.teacher.secret,headers:Record<string,string|undefined>={})=>s.request(method,route,body,secret,headers);
async function data(response:Response,status=200){
  expect(response.status).toBe(status);expect(response.headers.get('cache-control')).toContain('no-store');
  const body=await response.json();expect(Object.keys(body)).toEqual(['data']);return body.data;
}
async function rejected(response:Response,status:number,code:string){
  expect(response.status).toBe(status);const body=await response.json();expect(body).not.toHaveProperty('data');expect(body.error.code).toBe(code);
}
async function seed(){classId=await s.freshClass();messageId=(await data(await request('POST',messages(),{...command(),text:'Original ficticio T063'},s.f.student.secret),201)).resource.id;}
beforeAll(async()=>{s=await classesChatFixture('sync');},120000);
beforeEach(async()=>{
  await seed();
  for(const [route,body] of [[hide(),command()],[restriction('mute'),{...command(),expectedRevision:'0'}],[restriction('unmute'),{...command(),expectedRevision:'1'}]] as const){
    const response=await request('POST',route,body);
    expect(response.status,'T069 pending: real HIDE/MUTE/UNMUTE routes must exist before testing denials').toBe(200);
  }
  await seed();
});
afterEach(async()=>{if(s)await s.restore();});
afterAll(async()=>{await s?.cleanup();});
async function effects(){
  const rows:Record<string,number>={};
  for(const table of ['ClassMessage','ClassStudentRestriction','ClassChange','ClassCommand','ClassAuditEvent'])rows[table]=(await s.f.pool.query(`SELECT count(*)::int AS n FROM "${table}" WHERE "classId"=$1`,[classId])).rows[0].n;
  return rows;
}
async function finish(){await s.f.pool.query(`UPDATE "ClassSession" SET state='FINISHED',revision=revision+1,"finishedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE id=$1`,[classId]);}
async function assertHidden(){
  for(const actor of [s.f.student,s.f.teacher,s.f.admin]){
    const snapshot=await data(await request('GET',messages(),undefined,actor.secret));
    expect(snapshot.items.find((m:{id:string})=>m.id===messageId)).toMatchObject({hidden:true});expect(JSON.stringify(snapshot)).not.toContain('Original ficticio T063');
    const delta=await data(await request('GET',`/sessions/${classId}/changes?after=0&limit=100`,undefined,actor.secret));expect(JSON.stringify(delta)).not.toContain('Original ficticio T063');
  }
}
test.each(['teacher','admin'] as const)('MH01 %s HIDE atomically persists attribution, event, receipt and audit without original in any projection',async actor=>{
  const before=await effects(),input=command(),r=await data(await request('POST',hide(),input,s.f[actor].secret));
  expect(r.resource).toMatchObject({id:messageId,hidden:true});expect(r.resource).not.toHaveProperty('text');expect(r.command).toMatchObject({id:input.commandId,result:'APPLIED',replayed:false});
  expect(await effects()).toEqual({...before,ClassChange:before.ClassChange+1,ClassCommand:before.ClassCommand+1,ClassAuditEvent:before.ClassAuditEvent+1});
  const row=(await s.f.pool.query('SELECT text,"hiddenAt","hiddenBy","hiddenEventSeq"::text FROM "ClassMessage" WHERE id=$1',[messageId])).rows[0];
  expect(row).toMatchObject({text:'Original ficticio T063',hiddenBy:s.f[actor].userId,hiddenEventSeq:r.command.appliedEventSeq});expect(row.hiddenAt).not.toBeNull();await assertHidden();
  const stable=await effects(),replay=await data(await request('POST',hide(),input,s.f[actor].secret));expect(replay.command.replayed).toBe(true);expect(replay.resource).not.toHaveProperty('text');expect(await effects()).toEqual(stable);
  const lookup=await data(await request('GET',`/commands/${input.commandId}`,undefined,s.f[actor].secret));expect(JSON.stringify(lookup)).not.toContain('Original ficticio T063');
});
test('MH02 repeated HIDE with a fresh intention is NO_CHANGE without another event',async()=>{
  await data(await request('POST',hide(),command()));const before=await effects();
  const r=await data(await request('POST',hide(),command(),s.f.admin.secret));expect(r.command.result).toBe('NO_CHANGE');expect(r.resource).not.toHaveProperty('text');
  expect(await effects()).toEqual({...before,ClassCommand:before.ClassCommand+1,ClassAuditEvent:before.ClassAuditEvent+1});
});
test('MH03 FINISHED permits hiding while rejecting new restriction changes',async()=>{
  await finish();await data(await request('POST',hide(),command()));await assertHidden();
  for(const action of ['mute','unmute'] as const)await rejected(await request('POST',restriction(action),{...command(),expectedRevision:'0'}),409,'CLASS_STATE_CONFLICT');
});
test('MH04 original SEND replay after HIDE reprojects a tombstone instead of the stored original',async()=>{
  const input={...command(),text:'Segundo original ficticio'};const sent=await data(await request('POST',messages(),input,s.f.student.secret),201);
  await data(await request('POST',hide(sent.resource.id),command()));const replay=await data(await request('POST',messages(),input,s.f.student.secret));
  expect(replay.resource).toMatchObject({hidden:true});expect(replay.resource).not.toHaveProperty('text');expect(replay.command.replayed).toBe(true);
});
test('MH05 mute/unmute use restriction revisions, persist NO_CHANGE and never modify class metadata or financial facts',async()=>{
  const before=(await s.f.pool.query('SELECT revision::text,"updatedAt"::text FROM "ClassSession" WHERE id=$1',[classId])).rows[0];
  const muted=await data(await request('POST',restriction('mute'),{...command(),expectedRevision:'0'}));expect(muted.resource).toEqual({studentId:s.f.student.userId,muted:true,revision:'1',viewVersion:muted.command.appliedEventSeq});
  const stable=await effects();const noop=await data(await request('POST',restriction('mute'),{...command(),expectedRevision:'1'}));expect(noop.command.result).toBe('NO_CHANGE');
  expect(await effects()).toEqual({...stable,ClassCommand:stable.ClassCommand+1,ClassAuditEvent:stable.ClassAuditEvent+1});
  await rejected(await request('POST',restriction('mute'),{...command(),expectedRevision:'0'}),409,'CLASS_VERSION_CONFLICT');
  const unmuted=await data(await request('POST',restriction('unmute'),{...command(),expectedRevision:'1'}));expect(unmuted.resource).toMatchObject({muted:false,revision:'2'});
  expect((await s.f.pool.query('SELECT revision::text,"updatedAt"::text FROM "ClassSession" WHERE id=$1',[classId])).rows[0]).toEqual(before);
  await data(await request('POST',messages(),{...command(),text:'Ya puedo escribir'},s.f.student.secret),201);
});
test('MH06 absent UNMUTE stays virtual zero and persists only receipt/audit',async()=>{
  const before=await effects(),r=await data(await request('POST',restriction('unmute'),{...command(),expectedRevision:'0'}));
  expect(r.resource).toEqual({studentId:s.f.student.userId,muted:false,revision:'0',viewVersion:'0'});expect(r.command).toMatchObject({result:'NO_CHANGE',appliedRevision:null,appliedEventSeq:null});
  expect(await effects()).toEqual({...before,ClassCommand:before.ClassCommand+1,ClassAuditEvent:before.ClassAuditEvent+1});
});
test('MH07 muted student keeps reads, sees only own restriction, cannot send; another class does not inherit silence',async()=>{
  await data(await request('POST',restriction('mute'),{...command(),expectedRevision:'0'}));
  const snapshot=await data(await request('GET',messages(),undefined,s.f.student.secret));expect(snapshot.ownRestriction).toMatchObject({muted:true,revision:'1'});expect(snapshot).not.toHaveProperty('restrictions');
  await rejected(await request('POST',messages(),{...command(),text:'Bloqueado'},s.f.student.secret),409,'CHAT_MUTED');
  const another=await data(await request('GET',messages(),undefined,s.f.secondStudent.secret));expect(another.ownRestriction).toBeNull();expect(another).not.toHaveProperty('restrictions');
  classId=await s.freshClass();await data(await request('POST',messages(),{...command(),text:'Otra clase'},s.f.student.secret),201);
});
test.each(['student','previousTeacher','otherTeacher'] as const)('MH08 %s cannot moderate visible or foreign resources',async actor=>{
  const status=actor==='student'?403:404,code=actor==='student'?'FORBIDDEN':'NOT_FOUND';
  await rejected(await request('POST',hide(),command(),s.f[actor].secret),status,code);
  await rejected(await request('POST',restriction('mute'),{...command(),expectedRevision:'0'},s.f[actor].secret),status,code);
});
test.each(['teacher','admin','unEnrolledStudent','disabledStudent'] as const)('MH09 target %s cannot be muted or rehabilitated as a current student',async actor=>{
  for(const action of ['mute','unmute'] as const)await rejected(await request('POST',restriction(action,s.f[actor].userId),{...command(),expectedRevision:'0'}),404,'NOT_FOUND');
});
test('MH10 current responsibility is revalidated even for an old confirmed command',async()=>{
  const input=command();await data(await request('POST',hide(),input));
  await s.f.pool.query('UPDATE "AcademicGroup" SET "teacherUserId"=$2 WHERE id=$1',[s.f.groupId,s.f.otherTeacher.userId]);
  await rejected(await request('POST',hide(),input),404,'NOT_FOUND');await rejected(await request('GET',`/commands/${input.commandId}`),404,'NOT_FOUND');
  await data(await request('POST',hide(),command(),s.f.admin.secret));
});
test('MH11 cross-class message and a reused intention for another operation are rejected',async()=>{
  const input=command();await data(await request('POST',hide(),input));
  await rejected(await request('POST',restriction('mute'),{...input,expectedRevision:'0'}),409,'IDEMPOTENCY_CONFLICT');
  const prior=messageId;classId=await s.freshClass();await rejected(await request('POST',hide(prior),command()),404,'NOT_FOUND');
});
test('MH12 closed bodies and CSRF/Origin checks precede effects',async()=>{
  await rejected(await request('POST',hide(),{...command(),text:'No admitir original'}),400,'VALIDATION_ERROR');
  await rejected(await request('POST',restriction('mute'),{...command(),expectedRevision:0}),400,'VALIDATION_ERROR');
  await rejected(await request('POST',hide(),command(),s.f.teacher.secret,{origin:'https://foreign.invalid'}),403,'REQUEST_NOT_ALLOWED');
  await rejected(await request('POST',hide(),command(),s.f.teacher.secret,{'x-csrf-protection':undefined}),403,'REQUEST_NOT_ALLOWED');
});
