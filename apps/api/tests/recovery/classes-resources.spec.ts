import {fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {writeFileSync,openSync,closeSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {test,expect} from 'vitest';
import {io,type Socket} from 'socket.io-client';
import {classesFixture} from '../support/classes.js';
import {financialFingerprint} from '../support/enrollment-maintenance.js';
import {within} from '../support/materials-testing.js';
import {SessionCookie} from '../../src/http/session-cookie.js';
import type {ClassChangesPage} from '../../src/modules/classes/public/classes.js';

interface Metrics {durationMs?:number;samples?:number;sql?:{calls:number;active:number;errors:number};
  queues:{admitted:number;transports:number;engineWriteBufferPackets:number;websocketBufferedBytes:number|null};
  pool:{total:number;idle:number;waiting:number};[key:string]:unknown}
async function until(check:()=>Promise<boolean>){for(let i=0;i<100;i++){if(await check())return;await delay(50);}throw Error('Resource observation deadline');}
const save=(name:string,value:unknown)=>writeFileSync('/recovery-private/'+name+'.json',JSON.stringify(value),{mode:0o600});

test('T079 corpus, real sockets/HTTP, paused TCP reader, forced backpressure and durable recovery',async()=>{
  expect(process.env.RESOURCES_ISOLATED).toBe('1');
  const f=await classesFixture();let child:ReturnType<typeof fork>|undefined,complete=false,stage='fixture';
  const sockets:Socket[]=[],cancelWaiters=new Set<()=>void>();let resume:undefined|(()=>void);
  try{
    expect((await f.pool.query("SELECT shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()")).rows[0].marker).toBe('classes-resources-isolated');
    const financial=await financialFingerprint(f.pool),classId=f.live.id;
    const footprint=async()=>{
      const rows=(await f.pool.query(`SELECT c.relname,pg_relation_size(c.oid)::text AS "dataBytes",pg_indexes_size(c.oid)::text AS "indexBytes",pg_total_relation_size(c.oid)::text AS "totalBytes"
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname=$1 AND c.relkind='r' AND c.relname LIKE 'Class%' ORDER BY c.relname`,[f.isolated.schema])).rows;
      const state=(await f.pool.query(`SELECT pg_database_size(current_database())::text AS "databaseBytes",pg_current_wal_lsn()::text AS "walLsn",
        (SELECT count(*) FROM "ClassMessage" WHERE "classId"=$1)::text AS messages,
        (SELECT sum(octet_length(text)) FROM "ClassMessage" WHERE "classId"=$1)::text AS "logicalTextBytes",
        (SELECT "lastEventSeq"::text FROM "ClassSession" WHERE id=$1) AS "lastEventSeq"`,[classId])).rows[0];
      return {...state,relations:rows};
    };
    const initial=await footprint(),corpusSize=400;
    const client=await f.pool.connect();
    try{
      await client.query('BEGIN');
      const last=(await client.query('UPDATE "ClassSession" SET "lastEventSeq"="lastEventSeq"+$2 WHERE id=$1 RETURNING "lastEventSeq"::text AS seq',[classId,corpusSize])).rows[0].seq;
      await client.query(`INSERT INTO "ClassMessage"(id,"classId","authorId","messageSeq",text,"acceptedAt")
        SELECT gen_random_uuid(),$1,$2,$3::bigint-$4::int+i,repeat('x',1000),clock_timestamp() FROM generate_series(1,$4::int) i`,[classId,f.admin.userId,last,corpusSize]);
      await client.query(`INSERT INTO "ClassChange"("classId","eventSeq",type,"actorId","messageId","occurredAt")
        SELECT "classId","messageSeq",'MESSAGE_SENT',"authorId",id,"acceptedAt" FROM "ClassMessage" WHERE "classId"=$1 AND "messageSeq">$2::bigint-$3::int`,[classId,last,corpusSize]);
      await client.query('COMMIT');
    }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
    const afterCorpus=await footprint();expect(Number(afterCorpus.messages)-Number(initial.messages)).toBe(corpusSize);
    const targets=(await f.pool.query('SELECT id FROM "ClassMessage" WHERE "classId"=$1 ORDER BY "messageSeq" LIMIT 31',[classId])).rows.map(r=>r.id as string);
    const observerLog=openSync('/recovery-private/observer.log','w',0o600);
    child=fork(fileURLToPath(new URL('../support/classes-resources.mjs',import.meta.url)),[],{stdio:['ignore',observerLog,observerLog,'ipc'],
      env:{...process.env,APP_ENV:'test',APP_ORIGIN:f.environment.appOrigin,TEST_DATABASE_URL:f.environment.databaseUrl,TEST_MIGRATION_DATABASE_URL:f.environment.migrationUrl}});
    closeSync(observerLog);
    const exited=new Promise<number|null>(resolve=>{child!.once('exit',resolve);child!.once('error',()=>resolve(null));});
    let counter=0;const pending=new Map<number,{resolve(value:Metrics):void;reject(error:Error):void}>();
    child.on('message',m=>{if(m&&typeof m==='object'&&'id'in m){const waiter=pending.get(Number(m.id));if(waiter){pending.delete(Number(m.id));if('result'in m)waiter.resolve(m.result as Metrics);else waiter.reject(Error('Resource IPC rejected'));}}});
    const url=await within(new Promise<string>((resolve,reject)=>{child!.once('error',()=>reject(Error('Resource API failed')));child!.once('exit',()=>reject(Error('Resource API exited')));
      child!.on('message',m=>{if(m&&typeof m==='object'&&'ready'in m&&typeof m.ready==='string'&&/^http:\/\/127\.0\.0\.1:\d+$/.test(m.ready))resolve(m.ready);});}),20000).catch(()=>{throw Error('Resource readiness deadline; private observer log');});
    const rpc=(operation:string,extra:Record<string,string>={})=>within(new Promise<Metrics>((resolve,reject)=>{const id=++counter;pending.set(id,{resolve,reject});child!.send({id,operation,...extra});}),10000).catch(()=>{throw Error('Resource IPC deadline: '+operation);});
    const headers=(secret:string)=>({'content-type':'application/json',origin:f.environment.appOrigin,'x-csrf-protection':'1',cookie:`${new SessionCookie(f.environment).name}=${secret}`});
    const request=(method:string,route:string,body?:unknown,secret=f.student.secret)=>fetch(url+'/api/v1/classes'+route,{method,headers:headers(secret),...(body===undefined?{}:{body:JSON.stringify(body)})});
    async function data(r:Response,status=200){expect(r.status).toBe(status);return (await r.json()).data;}
    const route=`/sessions/${classId}`,windows:Record<string,unknown>={},ackMs:number[]=[],syncMs:number[]=[],noticeCounts:number[]=[];
    const initialSample=await rpc('sample');expect(initialSample.queues.admitted).toBe(0);
    async function window<T>(name:string,work:()=>Promise<T>){const before=await footprint();await rpc('begin');const started=performance.now();const result=await work();await delay(100);
      const metrics=await rpc('end'),after=await footprint();expect(metrics.pool.total).toBeLessThanOrEqual(f.environment.poolMax);expect(metrics.pool.waiting).toBe(0);
      const walBytes=(await f.pool.query('SELECT pg_wal_lsn_diff($1::pg_lsn,$2::pg_lsn)::text AS bytes',[after.walLsn,before.walLsn])).rows[0].bytes;
      windows[name]={durationMs:performance.now()-started,metrics,before,after,walBytes};return result;}
    const sent:Array<{commandId:string;text:string;id:string}>=[];
    async function send(){const body={commandId:randomUUID(),text:'Mensaje sintético de medición'};const at=performance.now();const r=await data(await request('POST',route+'/messages',body),201);
      ackMs.push(performance.now()-at);expect(r.command.replayed).toBe(false);sent.push({...body,id:r.resource.id});return body;}
    stage='without-sockets';const first=await window('withoutSockets',send);
    async function connect(secret=f.student.secret,allowed=true){const ticket=await data(await request('POST',route+'/socket-tickets',{},secret));const index=noticeCounts.push(0)-1;
      const s=io(url+'/classes',{path:'/api/v1/classes/socket.io',transports:['websocket'],forceNew:true,reconnection:false,autoConnect:false,timeout:2500,
        extraHeaders:{Origin:f.environment.appOrigin,Cookie:headers(secret).cookie},auth:{classId,ticket:ticket.ticket}});sockets.push(s);
      s.on('sync.required',body=>{expect(body).toEqual({});noticeCounts[index]++;});
      const admitted=await within(new Promise<boolean>(resolve=>{s.once('connect',()=>resolve(true));s.once('connect_error',error=>{if(!allowed)expect(error).toMatchObject({data:{code:'RATE_LIMITED'}});resolve(false);});s.connect();}),5000);
      expect(admitted).toBe(allowed);if(!allowed)s.disconnect();return {s,index};}
    stage='admission';const admitted=[];for(let i=0;i<4;i++)admitted.push(await connect());await connect(f.student.secret,false);
    await connect(f.secondStudent.secret);await delay(200);
    expect((await rpc('sample')).queues.admitted).toBe(5);
    const beforeMissed=await data(await request('GET',route+'/messages?limit=5'));let cursor=beforeMissed.highWatermark as string;
    const slow=admitted[0],transport=slow.s.io.engine.transport as unknown as {ws:{_socket:{pause():void;resume():void}}};
    expect(typeof transport.ws?._socket?.pause).toBe('function');
    const noticeBeforePause=noticeCounts[slow.index];transport.ws._socket.pause();resume=()=>transport.ws._socket.resume();
    stage='paused-reader';await window('pausedTcpReaderAndIgnoredAdvisories',async()=>{
      for(let i=0;i<8;i++)await send();
      for(const id of targets.slice(0,30))await data(await request('POST',route+`/messages/${id}/hide`,{commandId:randomUUID()},f.teacher.secret));
      await delay(1000);expect(noticeCounts[slow.index]).toBe(noticeBeforePause);
    });
    resume();resume=undefined;await delay(200);
    const recovered:ClassChangesPage['items'][number][]=[],syncStarted=performance.now();let pages=0;
    stage='repair';await window('repairMissedNotices',async()=>{
      while(true){const at=performance.now();const page:ClassChangesPage=await data(await request('GET',route+`/changes?after=${cursor}&limit=13`));syncMs.push(performance.now()-at);pages++;
        for(const item of page.items){expect(BigInt(item.eventSeq)).toBeGreaterThan(BigInt(cursor));cursor=item.eventSeq;recovered.push(item);}
        expect(page.nextCursor).toBe(cursor);if(!page.hasMore)break;expect(pages).toBeLessThan(10);}
    });
    expect(recovered).toHaveLength(38);const hidden=recovered.filter(e=>e.type==='MESSAGE_HIDDEN');expect(hidden).toHaveLength(30);
    for(const item of hidden)if('message'in item){expect(item.message.hidden).toBe(true);expect(item.message).not.toHaveProperty('text');}
    const syncRecoveryMs=performance.now()-syncStarted;
    function disconnected(s:Socket){return within(new Promise<void>((resolve,reject)=>{const cancel=()=>reject(Error('Observation cancelled'));cancelWaiters.add(cancel);
      s.once('disconnect',()=>{cancelWaiters.delete(cancel);resolve();});}),5000);}
    const pausedReaderStillConnected=slow.s.connected;
    slow.s.disconnect();await delay(150);
    const pressureProbe=await connect(f.secondStudent.secret);await delay(150);
    const admittedBeforePressure=(await rpc('sample')).queues.admitted;
    save('pressure-preflight',{pausedReaderStillConnected,probeConnected:pressureProbe.s.connected,admittedBeforePressure});
    stage='nonwritable';await window('forcedNonwritableTransport',async()=>{
      expect(pressureProbe.s.connected).toBe(true);
      const closed=disconnected(pressureProbe.s);await rpc('nonwritable',{socketId:pressureProbe.s.id!});
      await data(await request('POST',route+`/messages/${targets[30]}/hide`,{commandId:randomUUID()},f.teacher.secret));await closed;
      await until(async()=>(await rpc('sample')).queues.admitted<=admittedBeforePressure-1);
    });
    stage='reconnect';const reconnectAt=performance.now();const reconnected=await connect(f.secondStudent.secret);const reconnectMs=performance.now()-reconnectAt;
    expect(reconnected.s.connected).toBe(true);
    const beforeReplay=await footprint();const replay=await data(await request('POST',route+'/messages',first));expect(replay.command.replayed).toBe(true);expect(replay.resource.id).toBe(sent[0].id);
    expect(await footprint().then(r=>r.messages)).toBe(beforeReplay.messages);
    stage='release';for(const socket of sockets)socket.disconnect();await until(async()=>{const q=(await rpc('sample')).queues;return q.admitted===0&&q.transports===0;});
    const finalSample=await rpc('sample'),final=await footprint();expect(Number(final.messages)).toBe(Number(initial.messages)+corpusSize+9);
    expect(finalSample.pool.waiting).toBe(0);expect((await f.pool.query("SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND state='idle in transaction'")).rows[0].count).toBe('0');
    expect(await financialFingerprint(f.pool)).toBe(financial);
    child.kill('SIGTERM');expect(await within(exited,15000)).toBe(0);child=undefined;
    const walBytes=(await f.pool.query('SELECT pg_wal_lsn_diff($1::pg_lsn,$2::pg_lsn)::text AS bytes',[final.walLsn,initial.walLsn])).rows[0].bytes;
    save('resources-summary',{schema:f.isolated.schema,corpusSize,corpusMessageCodepoints:1000,syntheticCorpusNotThroughput:true,actualNewMessages:9,hideCommands:31,maxAdmittedSockets:5,actorsWithSockets:2,
      perActorFifthDenied:true,releasedSlotReused:true,tcpPauseExercised:true,pausedReaderStillConnected,physicalBackpressureReached:false,forcedNonwritableExercised:true,missedAdvisoriesRepaired:true,
      recoveredChanges:recovered.length,pages,syncRequestsConcurrentMax:1,ackMs,syncMs,syncRecoveryMs,reconnectMs,advisoriesByConnection:noticeCounts,
      initial,afterCorpus,final,walBytes,initialSample,finalSample,windows,financesPreserved:true,allSocketsReleased:true,capacityAccepted:false,humanAcceptance:false});complete=true;
  }catch(error){throw new Error('T079 stage '+stage+': '+(error instanceof Error?error.message:'unknown'),{cause:error});}finally{
    resume?.();for(const cancel of cancelWaiters)cancel();for(const socket of sockets)socket.disconnect();
    if(child){const exited=new Promise<void>(resolve=>child!.once('exit',()=>resolve()));child.kill('SIGTERM');try{await within(exited,10000);}catch{child.kill('SIGKILL');}}
    if(complete)await f.database.close();else await f.cleanup();
  }
},180000);
