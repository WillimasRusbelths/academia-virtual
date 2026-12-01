// Test-only observer. Real application/auth/SQL/socket composition; no HTTP probe routes.
import 'reflect-metadata';
import process from 'node:process';
import {Buffer} from 'node:buffer';
import {performance} from 'node:perf_hooks';
import {setInterval,clearInterval,setTimeout} from 'node:timers';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Test} from '@nestjs/testing';
import {Server as SocketServer} from 'socket.io';
import {loadEnvironment} from '../../dist/src/infrastructure/config/environment.js';
import {createDatabase} from '../../dist/src/infrastructure/database/database.js';
import {AppModule,RESERVATION_DISPATCH_LIFECYCLE} from '../../dist/src/app.module.js';
import {RESERVATION_EXPIRATION_LIFECYCLE} from '../../dist/src/modules/enrollment/enrollment.module.js';
import {configureTransport} from '../../dist/src/http/transport.js';
import {SecurityEvents} from '../../dist/src/infrastructure/logging/security-events.js';

const environment=loadEnvironment();
if(environment.appEnv!=='test'||process.env.RESOURCES_ISOLATED!=='1'||!/^t_classes_fixture_[a-f0-9]+$/.test(environment.databaseSchema))process.exit(1);
const database=createDatabase(environment);
database.pool.options.options=`-c search_path=${environment.databaseSchema},pg_catalog -c timezone=UTC`;
const directory=mkdtempSync(path.join(tmpdir(),'classes-resources-')),logs=new SecurityEvents(directory);
let app,namespace,window,closing;
const restorations=new Set();
const memory=()=>{const {rss,heapUsed,external,arrayBuffers}=process.memoryUsage();return {rss,heapUsed,external,arrayBuffers};};
const queues=()=>{
  const clients=namespace?Object.values(namespace.server.engine.clients):[];
  const buffers=clients.map(c=>c.transport?.socket?.bufferedAmount).filter(n=>typeof n==='number');
  return {admitted:namespace?.sockets.size??0,transports:clients.length,
    engineWriteBufferPackets:clients.reduce((n,c)=>n+(c.writeBuffer?.length??0),0),
    websocketBufferedBytes:buffers.length===clients.length?buffers.reduce((a,b)=>a+b,0):null};
};
function sample(){
  if(!window)return;
  window.samples++;const m=memory(),q=queues();
  for(const key of Object.keys(m))window.peak[key]=Math.max(window.peak[key],m[key]);
  for(const key of ['admitted','transports','engineWriteBufferPackets'])window.queuePeak[key]=Math.max(window.queuePeak[key],q[key]);
  if(q.websocketBufferedBytes!==null)window.queuePeak.websocketBufferedBytes=Math.max(window.queuePeak.websocketBufferedBytes??0,q.websocketBufferedBytes);
  window.poolPeak.total=Math.max(window.poolPeak.total,database.pool.totalCount);
  window.poolPeak.waiting=Math.max(window.poolPeak.waiting,database.pool.waitingCount);
}
// Capture the real namespace without replacing admission or notifier behavior.
const originalOf=SocketServer.prototype.of;
SocketServer.prototype.of=function(...args){
  const result=Reflect.apply(originalOf,this,args);
  if(args[0]==='/classes'&&namespace!==result){
    namespace=result;
    result.on('connection',socket=>{
      const original=socket.emit;
      socket.emit=function(event,...values){
        if(event==='sync.required'&&window){window.advisories++;window.advisoryBytes+=Buffer.byteLength(JSON.stringify(values));sample();}
        return Reflect.apply(original,this,[event,...values]);
      };
    });
  }return result;
};
// Count each client query once, including pool.query's callback path. Never store SQL/parameters/results.
const seen=new WeakSet();
function attach(client){
  if(seen.has(client))return;seen.add(client);const original=client.query;
  client.query=function(...args){
    const observed=window,at=performance.now();
    if(observed){observed.sql.calls++;observed.sql.active++;observed.sql.maxActive=Math.max(observed.sql.maxActive,observed.sql.active);}
    let done=false;
    const finish=error=>{if(done)return;done=true;if(observed){observed.sql.active--;observed.sql.durationMs+=performance.now()-at;if(error)observed.sql.errors++;}sample();};
    const callback=args.at(-1);
    if(typeof callback==='function')args[args.length-1]=function(...values){finish(values[0]);return Reflect.apply(callback,this,values);};
    try{
      const result=Reflect.apply(original,this,args);
      if(result&&typeof result.then==='function')return result.then(value=>{finish();return value;},error=>{finish(error);throw error;});
      return result;
    }catch(error){finish(error);throw error;}
  };
}
database.pool.on('connect',attach);
const timer=setInterval(sample,25);timer.unref();
function snapshot(){
  sample();return {...window,current:memory(),queues:queues(),pool:{total:database.pool.totalCount,idle:database.pool.idleCount,waiting:database.pool.waitingCount},
    ...(window?{durationMs:performance.now()-window.started,cpuMicroseconds:process.cpuUsage(window.cpuStarted)}:{})};
}
process.on('message',message=>{
  if(!message||typeof message!=='object'||!Number.isSafeInteger(message.id))return;
  if(!['begin','sample','end','nonwritable'].includes(message.operation))return;
  if(message.operation==='begin'){
    const initial=memory();window={baseline:initial,peak:{...initial},samples:0,started:performance.now(),cpuStarted:process.cpuUsage(),
      queuePeak:{admitted:0,transports:0,engineWriteBufferPackets:0,websocketBufferedBytes:null},poolPeak:{total:0,waiting:0},
      advisories:0,advisoryBytes:0,sql:{calls:0,active:0,maxActive:0,durationMs:0,errors:0}};
  }
  if(message.operation==='nonwritable'){
    const socket=typeof message.socketId==='string'?namespace?.sockets.get(message.socketId):undefined;
    if(!socket){process.send?.({id:message.id,error:'SOCKET_NOT_FOUND'});return;}
    const transport=socket.conn.transport,descriptor=Object.getOwnPropertyDescriptor(transport,'writable');let current=transport.writable,restored=false;
    const restore=()=>{if(restored)return;restored=true;
      if(descriptor)Object.defineProperty(transport,'writable',descriptor);else{delete transport.writable;transport.writable=current;}
      restorations.delete(restore);
      // The artificial stall has no actual in-flight write callback. Model its
      // completion using Engine.IO's WebSocket completion events. `ready`
      // flushes the pending disconnect packet; drain alone does not flush it.
      if(transport.readyState==='open'){transport.emit('drain');transport.emit('ready');}
    };
    Object.defineProperty(transport,'writable',{configurable:true,get:()=>false,set:value=>{current=value;}});
    restorations.add(restore);const expiry=setTimeout(restore,2000);expiry.unref();
  }
  process.send?.({id:message.id,result:snapshot()});if(message.operation==='end')window=undefined;
});
async function close(){
  if(closing)return closing;
  closing=(async()=>{clearInterval(timer);for(const restore of [...restorations])restore();
    try{await app?.close();}finally{await database.close();logs.onApplicationShutdown();
      if(path.dirname(directory)===tmpdir())rmSync(directory,{recursive:true,force:true});
      SocketServer.prototype.of=originalOf;
    }
  })();return closing;
}
try{
  const marker=await database.pool.query("SELECT shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()");
  if(marker.rows[0]?.marker!=='classes-resources-isolated')throw Error('Wrong resource destination');
  const builder=Test.createTestingModule({imports:[AppModule.forRoot(environment,database)]});
  for(const token of [RESERVATION_DISPATCH_LIFECYCLE,RESERVATION_EXPIRATION_LIFECYCLE,'MAIL_DELIVERY_SCHEDULER'])builder.overrideProvider(token).useValue({});
  const module=await builder.compile();app=module.createNestApplication({logger:false,bodyParser:false});
  configureTransport(app,environment,logs);await app.init();await app.listen(0,'127.0.0.1');
  process.send?.({ready:await app.getUrl()});
}catch{await close();process.exit(1);}
process.once('SIGTERM',async()=>{try{await close();process.exit(0);}catch{process.exit(1);}});
