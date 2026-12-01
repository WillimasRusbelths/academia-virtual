import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test as base,expect } from '@playwright/test';
import { classesFixture } from '../../../api/tests/support/classes.js';
import type { ClassesFixture } from '../../../api/tests/support/classes.js';
import { us1Http } from '../../../api/tests/support/us1-http.js';
import { classesVite } from './classes-vite';
import { financialFingerprint } from '../../../api/tests/support/enrollment-maintenance.js';
import { SecurityEvents } from '../../../api/src/infrastructure/logging/security-events.js';

/** Real API, primary PG and same-origin Vite, with a fresh guarded schema per
 * case. Only sessions/data are synthetic; no permissive controller or adapter. */
export const test=base.extend<{classes:ClassesFixture & {cookieName:string}}>({
  classes:[async({browserName},use)=>{
    if(browserName!=='chromium')throw new Error('El ensayo de clases requiere Chromium.');
    const data=await classesFixture();
    let http:Awaited<ReturnType<typeof us1Http>>|undefined,vite:Awaited<ReturnType<typeof classesVite>>|undefined;
    let directory:string|undefined,logs:SecurityEvents|undefined;
    try {
      const financial=await financialFingerprint(data.pool);
      directory=mkdtempSync(path.join(tmpdir(),'classes-e2e-'));logs=new SecurityEvents(directory);
      http=await us1Http({context:data},data.environment.appOrigin,logs);
      vite=await classesVite(http.url);
      expect((await fetch(http.url+'/health/ready')).status).toBe(200);
      await use({...data,cookieName:http.cookie.name});
      expect(await financialFingerprint(data.pool)).toBe(financial);
    }finally{
      try{
        await vite?.close();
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
