import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,cpSync,readdirSync} from 'node:fs';
import {test,expect} from 'vitest';
import {io,type Socket} from 'socket.io-client';
import {loadEnvironment} from '../../src/infrastructure/config/environment.js';
import {createDatabase} from '../../src/infrastructure/database/database.js';
import {createIsolatedTestEnvironment} from '../support/test-environment.js';
import {createIdentityFixtures,readFixtureManifest} from '../support/identity-fixtures.js';
import {seedEnrollmentGraph} from '../support/enrollment-migration.js';
import {sessionFixture} from '../support/session-fixture.js';
import {financialFingerprint,seedCommitment} from '../support/enrollment-maintenance.js';
import {materialFileCase} from '../support/materials-files.js';
import {us1Http} from '../support/us1-http.js';
import {classesProcess} from '../support/classes-process.js';
import {runRestoredStateCli} from '../../src/cli/invalidate-restored-state.js';
import {recoverySnapshot} from './academic-snapshot.js';

const dir='/recovery-private';
const save=(name:string,value:unknown)=>writeFileSync(`${dir}/${name}.json`,JSON.stringify(value),{mode:0o600});
const saved=<T>(name:string):T=>JSON.parse(readFileSync(`${dir}/${name}.json`,'utf8'));
type Snapshot=Awaited<ReturnType<typeof recoverySnapshot>>;
type Actor={userId:string;sessionId:string;secret:string;email:string;password:string};
type Body=Record<string,string|null>;
type Host={url:string;headers(secret:string):Record<string,string>};
interface Handoff {schema:string;courseId:string;groupId:string;actors:Record<string,Actor>;financial:string;
  legacy:Snapshot;before?:Snapshot;ids:Record<string,string>;commands:Record<string,Body>;oldTicket?:string}
const classTables=['ClassSession','ClassMessage','ClassStudentRestriction','ClassCommand','ClassChange','ClassAuditEvent','ClassVideoReference'];
const action=(expectedRevision:string):Body=>({commandId:randomUUID(),expectedRevision});
function inputFor(schema:string){
  expect(schema).toMatch(/^t_classes_recovery_[a-f0-9]+$/);
  const input:NodeJS.ProcessEnv={...process.env,APP_ENV:'test'};
  for(const key of ['TEST_DATABASE_URL','TEST_MIGRATION_DATABASE_URL'] as const){const url=new URL(process.env[key]!);url.searchParams.set('schema',schema);input[key]=url.toString();}
  return input;
}
function deploy(input:NodeJS.ProcessEnv,config?:string){
  const args=config?['../../node_modules/prisma/build/index.js','migrate','deploy','--config',config]:['scripts/database.mjs','deploy'];
  expect(spawnSync(process.execPath,args,{env:input,encoding:'utf8',timeout:120000}).status,'Deploy aislado; detalles privados').toBe(0);
}
async function guard(database:ReturnType<typeof createDatabase>){
  expect(process.env.RECOVERY_ISOLATED).toBe('1');
  expect((await database.pool.query("SELECT shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()")).rows[0].marker).toBe('classes-recovery-isolated');
}
const request=(host:Host,method:string,route:string,secret:string,body?:unknown)=>fetch(host.url+'/api/v1/classes'+route,{method,headers:host.headers(secret),...(body===undefined?{}:{body:JSON.stringify(body)})});
async function data(response:Response,status=200){expect(response.status).toBe(status);return (await response.json()).data;}
async function denied(response:Response,status:number,code:string){expect(response.status).toBe(status);expect((await response.json()).error.code).toBe(code);}
async function start(environment:ReturnType<typeof loadEnvironment>){
  const http=await us1Http({context:{environment}});
  await http.app.get<{beforeApplicationShutdown():Promise<void>}>('MAIL_DELIVERY_SCHEDULER').beforeApplicationShutdown();return http;
}
async function connect(host:Host,h:Handoff,secret:string,value?:string,allowed=true){
  const ticket=value??(await data(await request(host,'POST',`/sessions/${h.ids.live}/socket-tickets`,secret,{}))).ticket;
  const socket=io(host.url+'/classes',{path:'/api/v1/classes/socket.io',transports:['websocket'],forceNew:true,reconnection:false,autoConnect:false,timeout:2500,
    extraHeaders:{Origin:loadEnvironment(inputFor(h.schema)).appOrigin,Cookie:host.headers(secret).cookie},auth:{classId:h.ids.live,ticket}});
  try{
    const admitted=await new Promise<boolean>((resolve,reject)=>{
      const cleanup=()=>{clearTimeout(timer);socket.off('connect',yes);socket.off('connect_error',no);};
      const yes=()=>{cleanup();resolve(true);},no=()=>{cleanup();resolve(false);};
      const timer=setTimeout(()=>{cleanup();reject(new Error('Recovery socket admission timed out.'));},5000);
      socket.once('connect',yes);socket.once('connect_error',no);socket.connect();
    });expect(admitted).toBe(allowed);return socket;
  }catch(error){socket.disconnect();throw error;}
}
async function constraints(database:ReturnType<typeof createDatabase>,h:Handoff){
  await expect(database.pool.query('CREATE TABLE "ForbiddenRecoveryDdl"(id int)')).rejects.toMatchObject({code:'42501'});
  await expect(database.pool.query('UPDATE "ClassSession" SET "lastEventSeq"="lastEventSeq"-1 WHERE id=$1',[h.ids.live])).rejects.toMatchObject({code:'23514'});
  await expect(database.pool.query(`UPDATE "ClassSession" SET state='PREPARED' WHERE id=$1`,[h.ids.finished])).rejects.toMatchObject({code:'23514'});
  await expect(database.pool.query('UPDATE "ClassMessage" SET text=$2 WHERE id=$1',[h.ids.hidden,'Texto alterado'])).rejects.toMatchObject({code:'23514'});
  await expect(database.pool.query('DELETE FROM "ClassCommand" WHERE "commandId"=$1',[h.commands.send.commandId])).rejects.toMatchObject({code:'23514'});
  // Transition itself is valid; the partial unique index must reject a second LIVE.
  await expect(database.pool.query(`UPDATE "ClassSession" SET state='LIVE',revision=revision+1,"startedAt"=clock_timestamp(),"updatedAt"=clock_timestamp() WHERE id=$1`,[h.ids.prepared])).rejects.toMatchObject({code:'23505'});
}
async function order(database:ReturnType<typeof createDatabase>){
  const rows=await database.pool.query(`SELECT s.id,s."lastEventSeq"::text AS seq,count(c."eventSeq")::text AS changes,
    min(c."eventSeq")::text AS first,max(c."eventSeq")::text AS last FROM "ClassSession" s
    LEFT JOIN "ClassChange" c ON c."classId"=s.id GROUP BY s.id ORDER BY s.id`);
  expect(rows.rows).toHaveLength(4);
  for(const row of rows.rows){expect(row.changes).toBe(row.seq);expect(row.first).toBe('1');expect(row.last).toBe(row.seq);}
  expect((await database.pool.query(`SELECT count(*) FROM "ClassMessage" m LEFT JOIN "ClassChange" c
    ON c."classId"=m."classId" AND c."eventSeq"=m."messageSeq" AND c."messageId"=m.id AND c.type='MESSAGE_SENT'
    WHERE c."eventSeq" IS NULL`)).rows[0].count).toBe('0');
}
async function projection(host:Host,h:Handoff,cookies=Object.fromEntries(Object.entries(h.actors).map(([k,a])=>[k,a.secret]))){
  const route=`/sessions/${h.ids.live}/messages`;
  for(const kind of ['admin','teacher','student','muted']){
    const history=await data(await request(host,'GET',route,cookies[kind]));expect(history.session.state).toBe('LIVE');
    const hidden=history.items.find((m:{id:string})=>m.id===h.ids.hidden);expect(hidden).toMatchObject({hidden:true});expect(hidden).not.toHaveProperty('text');
    expect(history.items.find((m:{id:string})=>m.id===h.ids.visible)).toHaveProperty('text',h.commands.send.text);
    const delta=await data(await request(host,'GET',`/sessions/${h.ids.live}/changes?after=0&limit=100`,cookies[kind]));
    expect(JSON.stringify(delta)).not.toContain('Texto oculto ficticio');
    expect(delta.items.map((e:{eventSeq:string})=>BigInt(e.eventSeq))).toEqual([...delta.items.map((e:{eventSeq:string})=>BigInt(e.eventSeq))].sort((a:bigint,b:bigint)=>a<b?-1:a>b?1:0));
  }
  for(const kind of ['foreign','expired'])await denied(await request(host,'GET',route,cookies[kind]),404,'NOT_FOUND');
  const muted=await data(await request(host,'GET',route,cookies.muted));expect(muted.ownRestriction).toMatchObject({muted:true,revision:'1'});
  await denied(await request(host,'POST',route,cookies.muted,{commandId:randomUUID(),text:'Bloqueado en ensayo'}),409,'CHAT_MUTED');
  for(const state of ['finished','cancelled'])await denied(await request(host,'POST',`/sessions/${h.ids[state]}/start`,cookies.teacher,action(state==='finished'?'3':'2')),409,'CLASS_STATE_CONFLICT');
  const video=await data(await request(host,'GET',`/sessions/${h.ids.live}/video-reference`,cookies.teacher));expect(video).toMatchObject({videoId:'test_id0001',revision:'1'});
  expect((await request(host,'GET',`/sessions/${h.ids.live}/video`,cookies.student)).status).toBe(200);
}

test(`T077/T078 clases: ${process.env.RECOVERY_PHASE??'fase requerida'}`,async()=>{
  const phase=process.env.RECOVERY_PHASE;expect(['legacy','upgrade','restart','postbackup','restore']).toContain(phase);
  const initial=createDatabase(loadEnvironment());try{await guard(initial);}finally{await initial.close();}
  if(phase==='legacy'){
    const isolated=await createIsolatedTestEnvironment('classes_recovery'),input=inputFor(isolated.schema);
    const temporary=mkdtempSync('/tmp/classes-legacy-');mkdirSync(`${temporary}/migrations`);
    cpSync('prisma/schema.prisma',`${temporary}/schema.prisma`);cpSync('prisma/migrations/migration_lock.toml',`${temporary}/migrations/migration_lock.toml`);
    const names=readdirSync('prisma/migrations').filter(n=>/^000[1-9]_/.test(n)).sort();expect(names).toHaveLength(9);
    for(const name of names)cpSync(`prisma/migrations/${name}`,`${temporary}/migrations/${name}`,{recursive:true});
    writeFileSync('recovery-legacy.config.ts',`import {defineConfig} from 'prisma/config';import {loadEnvironment} from './src/infrastructure/config/environment.ts';export default defineConfig({schema:'${temporary}/schema.prisma',migrations:{path:'${temporary}/migrations'},datasource:{url:loadEnvironment().migrationUrl}});`);
    deploy(input,'recovery-legacy.config.ts');const environment=loadEnvironment(input),database=createDatabase(environment);
    try{
      const fixtureDir=mkdtempSync('/tmp/classes-fixtures-'),created=await createIdentityFixtures(environment,database.pool,fixtureDir),manifest=readFixtureManifest(environment,created.runId,fixtureDir);
      const actors:Record<string,Actor>={};
      for(const role of ['ADMIN','TEACHER','STUDENT'] as const){const a=manifest.accounts.find(a=>a.role===role&&a.variant==='ENABLED')!;actors[role.toLowerCase()]={userId:a.id,sessionId:a.sessions[0].id,secret:a.sessions[0].secret,email:a.email,password:a.password};}
      const context={isolated,environment,database,async cleanup(){throw Error('El destino aislado se conserva.');}};
      for(const kind of ['muted','foreign','expired']){
        const extra=await sessionFixture(context),base=actors.student;
        await database.pool.query('UPDATE "User" SET "passwordHash"=(SELECT "passwordHash" FROM "User" WHERE id=$2) WHERE id=$1',[extra.userId,base.userId]);
        const email=(await database.pool.query('SELECT email FROM "User" WHERE id=$1',[extra.userId])).rows[0].email;actors[kind]={...extra,email,password:base.password};
      }
      await database.pool.query('UPDATE "SystemState" SET "bootstrapCompletedAt"=clock_timestamp(),"firstAdminUserId"=$1 WHERE id=1',[actors.admin.userId]);
      const courseId=randomUUID(),groupId=randomUUID();
      await database.pool.query(`INSERT INTO "AcademicCourse"(id,name,description) VALUES($1,'Curso ficticio de recuperación','Snapshot real 0009')`,[courseId]);
      await database.pool.query(`INSERT INTO "AcademicGroup"(id,"courseId",name,capacity,"periodStart","periodEnd","teacherUserId") VALUES($1,$2,'Grupo previo ficticio',50,'2030-01-07','2030-01-31',$3)`,[groupId,courseId,actors.teacher.userId]);
      await seedEnrollmentGraph({database,courseId,groupId,admin:actors.admin,student:actors.student});
      await seedCommitment({database,courseId,groupId,student:actors.muted},'ENROLLED',database.pool,'2');
      await seedCommitment({database,courseId,groupId,student:actors.expired},'FINISHED',database.pool,'3');
      const http=await start(environment);
      try{
        const file=materialFileCase('pdf-valid');
        const registered=await http.post(`/materials/groups/${groupId}/uploads`,{intentionId:randomUUID(),title:'PDF previo ficticio',description:null,downloadName:file.name,mediaType:file.mediaType,byteSize:file.byteSize,sha256:file.sha256},actors.teacher.secret);
        const uploadId=(await data(registered,201)).uploadId;
        const completed=await fetch(http.url+`/api/v1/materials/uploads/${uploadId}/content`,{method:'PUT',headers:{...http.headers(actors.teacher.secret),'content-type':'application/octet-stream'},body:new Uint8Array(file.bytes)});
        const material=(await data(completed,201)).resource;
        await data(await http.post(`/materials/items/${material.id}/publish`,action('1'),actors.teacher.secret));
      }finally{await http.close();}
      const legacy=await recoverySnapshot(database,isolated.schema);
      expect(legacy.counts._prisma_migrations).toBe('9');expect(legacy.counts.Material).toBe('1');expect(legacy.counts.ClassSession).toBeUndefined();
      save('handoff',{schema:isolated.schema,courseId,groupId,actors,legacy,financial:await financialFingerprint(database.pool),ids:{},commands:{}} satisfies Handoff);
      save('legacy-summary',{migrations:9,classTablesAbsent:true,identityAcademicFinancialAndPdfRecorded:true});
    }finally{await database.close();}return;
  }
  const h=saved<Handoff>('handoff'),input=inputFor(h.schema),environment=loadEnvironment(input),database=createDatabase(environment);
  try{
    if(phase==='upgrade'){
      deploy(input);const upgraded=await recoverySnapshot(database,h.schema);expect(upgraded.counts._prisma_migrations).toBe('10');
      for(const table of Object.keys(h.legacy.data).filter(t=>t!=='_prisma_migrations'))expect(upgraded.data[table],table).toBe(h.legacy.data[table]);
      for(const table of classTables)expect(upgraded.counts[table]).toBe('0');
      const host=await start(environment),teacher=h.actors.teacher.secret,student=h.actors.student.secret;
      try{
        for(const state of ['finished','live','prepared','cancelled']){
          const created=await data(await request(host,'POST',`/groups/${h.groupId}/sessions`,teacher,{commandId:randomUUID(),title:'Clase ficticia '+state,description:null}),201);
          const id=created.resource.id;h.ids[state]=id;
          if(['finished','live'].includes(state)){
            await data(await request(host,'POST',`/sessions/${id}/start`,teacher,action('1')));
            if(state==='finished'){
              await data(await request(host,'POST',`/sessions/${id}/messages`,student,{commandId:randomUUID(),text:'Historia terminal ficticia'}),201);
              await data(await request(host,'POST',`/sessions/${id}/finish`,teacher,action('2')));
            }
          }else if(state==='cancelled')await data(await request(host,'POST',`/sessions/${id}/cancel`,teacher,action('1')));
        }
        const route=`/sessions/${h.ids.live}`;
        h.commands.video={...action('0'),videoId:'test_id0001'};
        await data(await request(host,'PUT',route+'/video-reference',teacher,h.commands.video));
        for(const kind of ['hidden','visible']){
          const body={commandId:randomUUID(),text:kind==='hidden'?'Texto oculto ficticio':'Texto visible ficticio'};
          h.commands[kind==='visible'?'send':'hiddenSend']=body;
          h.ids[kind]=(await data(await request(host,'POST',route+'/messages',student,body),201)).resource.id;
        }
        h.commands.hide={commandId:randomUUID()};h.commands.mute=action('0');
        await data(await request(host,'POST',route+`/messages/${h.ids.hidden}/hide`,teacher,h.commands.hide));
        await data(await request(host,'POST',route+`/students/${h.actors.muted.userId}/mute`,teacher,h.commands.mute));
        await projection(host,h);
      }finally{await host.close();}
      await constraints(database,h);await order(database);expect(await financialFingerprint(database.pool)).toBe(h.financial);
      h.before=await recoverySnapshot(database,h.schema);save('handoff',h);
      save('upgrade-summary',{migrations:10,legacyAllTablesPreserved:true,financialAndPdfPreserved:true,states:4,classTables:7,constraintsChecked:6,realHttpCommands:true});return;
    }
    if(phase==='restart'){
      const before=await recoverySnapshot(database,h.schema),first=await classesProcess(environment),firstPid=first.pid;const sockets:Socket[]=[];
      try{
        sockets.push(await connect(first,h,h.actors.student.secret));
        h.oldTicket=(await data(await request(first,'POST',`/sessions/${h.ids.live}/socket-tickets`,h.actors.student.secret,{}))).ticket;
        const disconnected=new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Socket did not close on restart.')),15000);sockets[0].once('disconnect',()=>{clearTimeout(timer);resolve();});});
        await first.close();await disconnected;
        const second=await classesProcess(environment);
        try{
          expect(second.pid).not.toBe(firstPid);expect(await recoverySnapshot(database,h.schema)).toEqual(before);
          sockets.push(await connect(second,h,h.actors.student.secret,h.oldTicket,false));
          sockets.push(await connect(second,h,h.actors.student.secret));await projection(second,h);
          const replay=await data(await request(second,'POST',`/sessions/${h.ids.live}/messages`,h.actors.student.secret,h.commands.send));
          expect(replay.command.replayed).toBe(true);expect(replay.resource.id).toBe(h.ids.visible);
          const hidden=await data(await request(second,'POST',`/sessions/${h.ids.live}/messages`,h.actors.student.secret,h.commands.hiddenSend));
          expect(hidden.command.replayed).toBe(true);expect(hidden.resource.hidden).toBe(true);expect(hidden.resource).not.toHaveProperty('text');
        }finally{for(const socket of sockets)socket.disconnect();await second.close();}
      }finally{for(const socket of sockets)socket.disconnect();await first.close();}
      await order(database);const after=await recoverySnapshot(database,h.schema);for(const table of classTables)expect(after.data[table]).toBe(before.data[table]);
      expect(await financialFingerprint(database.pool)).toBe(h.financial);h.before=after;save('handoff',h);
      save('restart-summary',{distinctProcesses:true,connectedSocketClosed:true,oldTicketDenied:true,newTicketAdmitted:true,statesMessagesModerationOrderReceiptsAndVideoUnchanged:true,replayedSendNotDuplicated:true,noPlayerOrExternalVideo:true});return;
    }
    if(phase==='postbackup'){
      const host=await start(environment),secret=h.actors.teacher.secret,route=`/sessions/${h.ids.live}`;
      const decisions=[
        {method:'POST',route:route+`/messages/${h.ids.visible}/hide`,body:{commandId:randomUUID()},review:'reapply'},
        {method:'POST',route:route+`/students/${h.actors.muted.userId}/unmute`,body:action('1'),review:'discard-keep-muted'},
        {method:'PUT',route:route+'/video-reference',body:{...action('1'),videoId:null},review:'reapply'},
        {method:'POST',route:route+'/finish',body:action('2'),review:'reapply'},
        {method:'POST',route:`/sessions/${h.ids.prepared}/cancel`,body:action('1'),review:'reapply'},
      ];
      try{for(const decision of decisions)await data(await request(host,decision.method,decision.route,secret,decision.body));}finally{await host.close();}
      save('postbackup-private',decisions);save('postbackup-summary',{knownLostChanges:5,hideUnmuteVideoWithdrawalFinishAndCancel:true,reviewPlan:'Four explicit reapplies; discard unmute and retain silence; laboratory decisions only'});return;
    }
    expect(new URL(environment.databaseUrl).pathname).toMatch(/^\/recovery_[a-z0-9_]+_test$/);
    const restored=await recoverySnapshot(database,h.schema);expect(restored).toEqual(h.before);
    deploy(input);expect(await recoverySnapshot(database,h.schema)).toEqual(restored);await constraints(database,h);await order(database);
    const receipt=await runRestoredStateCli(['--operator-ref','classes-t078','--schema',h.schema,'--maintenance-confirmed'],input);expect(receipt.counts.sessions).toBeGreaterThan(0);
    expect((await database.pool.query('SELECT count(*) FROM "ActionToken" WHERE "consumedAt" IS NULL AND "revokedAt" IS NULL')).rows[0].count).toBe('0');
    expect((await database.pool.query(`SELECT count(*) FROM "MailDelivery" WHERE status IN ('PENDING','SENDING')`)).rows[0].count).toBe('0');
    const invalidated=await recoverySnapshot(database,h.schema);
    for(const table of Object.keys(restored.data).filter(t=>!['Session','ActionToken','MailDelivery'].includes(t)))expect(invalidated.data[table],table).toBe(restored.data[table]);
    const host=await start(environment),cookies:Record<string,string>={};
    try{
      for(const [kind,a] of Object.entries(h.actors)){
        expect((await host.get('/me',a.secret)).status).toBe(401);
        const login=await host.post('/auth/login',{email:a.email,password:a.password});expect(login.status).toBe(200);cookies[kind]=login.headers.get('set-cookie')!.split(';')[0].split('=')[1];
      }
      await denied(await request(host,'GET',`/sessions/${h.ids.live}/messages`,h.actors.student.secret),401,'AUTH_REQUIRED');
      await projection(host,h,cookies);const old=await connect(host,h,cookies.student,h.oldTicket,false);old.disconnect();const fresh=await connect(host,h,cookies.student);fresh.disconnect();
      const beforeReplay=await recoverySnapshot(database,h.schema);
      for(const [key,method,route,kind] of [
        ['send','POST',`/sessions/${h.ids.live}/messages`,'student'],
        ['hide','POST',`/sessions/${h.ids.live}/messages/${h.ids.hidden}/hide`,'teacher'],
        ['mute','POST',`/sessions/${h.ids.live}/students/${h.actors.muted.userId}/mute`,'teacher'],
        ['video','PUT',`/sessions/${h.ids.live}/video-reference`,'teacher'],
      ])expect((await data(await request(host,method,route,cookies[kind],h.commands[key]))).command.replayed).toBe(true);
      const afterReplay=await recoverySnapshot(database,h.schema);for(const table of classTables)expect(afterReplay.data[table]).toBe(beforeReplay.data[table]);
      const lost=saved<Array<{method:string;route:string;body:Body;review:string}>>('postbackup-private');expect(lost).toHaveLength(5);
      expect((await database.pool.query('SELECT count(*) FROM "ClassCommand" WHERE "commandId"=ANY($1::uuid[])',[lost.map(d=>d.body.commandId)])).rows[0].count).toBe('0');
      // Explicit, predetermined laboratory review. No consumer replays these on boot.
      for(const decision of lost.filter(d=>d.review==='reapply')){
        expect((await data(await request(host,decision.method,decision.route,cookies.teacher,decision.body))).command.replayed).toBe(false);
        expect((await data(await request(host,decision.method,decision.route,cookies.teacher,decision.body))).command.replayed).toBe(true);
      }
      const history=await data(await request(host,'GET',`/sessions/${h.ids.live}/messages`,cookies.student));
      expect(history.session.state).toBe('FINISHED');for(const item of history.items){expect(item.hidden).toBe(true);expect(item).not.toHaveProperty('text');}
      expect((await data(await request(host,'GET',`/sessions/${h.ids.prepared}`,cookies.teacher))).state).toBe('CANCELLED');
      expect((await data(await request(host,'GET',`/sessions/${h.ids.live}/video-reference`,cookies.teacher))).videoId).toBeNull();
      expect((await database.pool.query('SELECT muted FROM "ClassStudentRestriction" WHERE "classId"=$1 AND "studentId"=$2',[h.ids.live,h.actors.muted.userId])).rows[0].muted).toBe(true);
      await denied(await request(host,'POST',`/sessions/${h.ids.live}/messages`,cookies.student,{commandId:randomUUID(),text:'Sin envío automático'}),409,'CLASS_STATE_CONFLICT');
      const final=await recoverySnapshot(database,h.schema);expect(final.counts.ClassMessage).toBe(restored.counts.ClassMessage);
      expect(Number(final.counts.ClassCommand)).toBe(Number(restored.counts.ClassCommand)+4);
      expect(await financialFingerprint(database.pool)).toBe(h.financial);
      for(const table of Object.keys(h.legacy.data).filter(t=>!['Session','ActionToken','MailDelivery','RateBucket','RateEvent','_prisma_migrations'].includes(t)))expect(final.data[table],table).toBe(restored.data[table]);
    }finally{await host.close();}
    save('restore-summary',{snapshotAndCatalogAndAclEqualBeforeInvalidation:true,constraintsChecked:6,allSevenClassTablesPreserved:true,oldSessionsDenied:true,tokensAndPendingMailInvalidated:true,
      freshLoginPermissionsChecked:true,expiredAndForeignDenied:true,oldSocketTicketDenied:true,freshSocketAdmitted:true,receiptsReplayedWithoutEffects:4,knownLostChanges:5,reviewed:5,reappliedExplicitly:4,discardedUnmute:1,
      noDuplicateMessages:true,noAutomaticStartSendOrVideo:true,financialAndPdfPreserved:true,trafficOpened:false,counts:restored.counts});
  }finally{await database.close();}
},180000);
