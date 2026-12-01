import 'reflect-metadata';
import process from 'node:process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Test} from '@nestjs/testing';
import {loadEnvironment} from '../../dist/src/infrastructure/config/environment.js';
import {createDatabase} from '../../dist/src/infrastructure/database/database.js';
import {AppModule,RESERVATION_DISPATCH_LIFECYCLE} from '../../dist/src/app.module.js';
import {RESERVATION_EXPIRATION_LIFECYCLE} from '../../dist/src/modules/enrollment/enrollment.module.js';
import {configureTransport} from '../../dist/src/http/transport.js';
import {SecurityEvents} from '../../dist/src/infrastructure/logging/security-events.js';

// Same class composition and real HTTP/socket lifecycle in a separate process.
// Unrelated workers are paused as in us1Http; no permissive handler/authority.
const environment=loadEnvironment();
const recovery=process.env.RECOVERY_ISOLATED==='1'&&/^t_classes_recovery_[a-f0-9]+$/.test(environment.databaseSchema);
if(environment.appEnv!=='test'||!(/^t_classes_fixture_[a-f0-9]+$/.test(environment.databaseSchema)||recovery))process.exit(1);
const directory=mkdtempSync(path.join(tmpdir(),'classes-process-')),logs=new SecurityEvents(directory);
const database=createDatabase(environment);
database.pool.options.options=`-c search_path=${environment.databaseSchema},pg_catalog -c timezone=UTC`;
let app,stopping;
function close(){
  if(stopping)return stopping;
  stopping=(async()=>{try{await app?.close();}finally{try{await database.close();}finally{
    logs.onApplicationShutdown();if(path.dirname(directory)===tmpdir())rmSync(directory,{recursive:true,force:true});
  }}})();return stopping;
}
try{
  if(recovery){
    const marker=await database.pool.query("SELECT shobj_description(oid,'pg_database') AS marker FROM pg_database WHERE datname=current_database()");
    if(marker.rows[0]?.marker!=='classes-recovery-isolated')throw new Error('Recovery database marker required.');
  }
  const builder=Test.createTestingModule({imports:[AppModule.forRoot(environment,database)]});
  for(const token of [RESERVATION_DISPATCH_LIFECYCLE,RESERVATION_EXPIRATION_LIFECYCLE,'MAIL_DELIVERY_SCHEDULER'])builder.overrideProvider(token).useValue({});
  const module=await builder.compile();app=module.createNestApplication({logger:false,bodyParser:false});
  configureTransport(app,environment,logs);await app.init();await app.listen(0,'127.0.0.1');
  process.on('message',message=>{
    if(!message||message.type!=='sample'||!Number.isSafeInteger(message.id))return;
    app.getHttpServer().getConnections((error,tcpConnections)=>{
      if(error){process.send?.({id:message.id,error:'SAMPLE_FAILED'});return;}
      const {rss,heapUsed,heapTotal}=process.memoryUsage();
      process.send?.({id:message.id,sample:{rssBytes:rss,heapUsedBytes:heapUsed,heapTotalBytes:heapTotal,
        pool:{total:database.pool.totalCount,idle:database.pool.idleCount,waiting:database.pool.waitingCount},tcpConnections}});
    });
  });
  process.send?.({ready:await app.getUrl()});
}catch{await close();process.exit(1);}
process.once('SIGTERM',async()=>{try{await close();process.exit(0);}catch{process.exit(1);}});
