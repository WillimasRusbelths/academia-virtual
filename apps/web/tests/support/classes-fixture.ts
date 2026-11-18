import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { test as base,expect } from '@playwright/test';
import { classesFixture } from '../../../api/tests/support/classes.js';
import type { ClassesFixture } from '../../../api/tests/support/classes.js';
import { us1Http } from '../../../api/tests/support/us1-http.js';
import { repositoryRoot } from '../../../api/src/infrastructure/config/environment.js';
import { financialFingerprint } from '../../../api/tests/support/enrollment-maintenance.js';
import { SecurityEvents } from '../../../api/src/infrastructure/logging/security-events.js';

/** Real API, primary PG and same-origin Vite, with a fresh guarded schema per
 * case. Only sessions/data are synthetic; no permissive controller or adapter. */
export const test=base.extend<{classes:ClassesFixture & {cookieName:string}}>({
  classes:[async({browserName},use)=>{
    if(browserName!=='chromium')throw new Error('El ensayo de clases requiere Chromium.');
    const probe=createServer();
    await new Promise<void>((resolve,reject)=>{
      probe.once('error',()=>reject(new Error('Puerto de ensayo ocupado; no reutilizar un servidor manual.')));
      probe.listen(5173,'127.0.0.1',()=>probe.close(error=>error?reject(error):resolve()));
    });
    const data=await classesFixture();
    let http:Awaited<ReturnType<typeof us1Http>>|undefined,vite:ReturnType<typeof spawn>|undefined;
    let directory:string|undefined,logs:SecurityEvents|undefined;
    try {
      const financial=await financialFingerprint(data.pool);
      directory=mkdtempSync(path.join(tmpdir(),'classes-e2e-'));logs=new SecurityEvents(directory);
      http=await us1Http({context:data},data.environment.appOrigin,logs);
      const root=repositoryRoot();
      vite=spawn(process.execPath,[path.join(root,'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port','5173','--strictPort'],
        {cwd:path.join(root,'apps/web'),env:{...process.env,API_PROXY_TARGET:http.url},stdio:'ignore'});
      let failed=false,ready=false;vite.once('error',()=>{failed=true;});
      for(let attempt=0;attempt<100;attempt++){
        if(failed||vite.exitCode!==null)break;
        try{ready=(await fetch('http://localhost:5173/',{signal:AbortSignal.timeout(1000)})).ok;}catch{/* bounded readiness */}
        if(ready)break;await pause(100);
      }
      if(!ready)throw new Error('Vite de clases no alcanzó readiness. Configuración omitida.');
      expect((await fetch(http.url+'/health/ready')).status).toBe(200);
      await use({...data,cookieName:http.cookie.name});
      expect(await financialFingerprint(data.pool)).toBe(financial);
    }finally{
      try{
        if(vite?.pid&&vite.exitCode===null&&vite.signalCode===null){const exited=new Promise<void>(resolve=>vite!.once('exit',()=>resolve()));vite.kill('SIGTERM');await exited;}
      }finally{
        try{await http?.close();}finally{
          try{await data.cleanup();}finally{
            logs?.onApplicationShutdown();
            if(directory&&path.dirname(directory)===tmpdir())rmSync(directory,{recursive:true,force:true});
          }
        }
      }
    }
  },{timeout:120000}],
});
export {expect};
