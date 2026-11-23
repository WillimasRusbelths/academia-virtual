import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test as base,expect } from '@playwright/test';
import { classesFixture } from '../../../api/tests/support/classes.js';
import type { ClassesFixture } from '../../../api/tests/support/classes.js';
import { us1Http } from '../../../api/tests/support/us1-http.js';
import { financialFingerprint } from '../../../api/tests/support/enrollment-maintenance.js';
import { SecurityEvents } from '../../../api/src/infrastructure/logging/security-events.js';
import { classesVite } from './classes-vite';
import { preparePolishData } from './polish-data';
type PolishFixture=ClassesFixture & {cookieName:string;login:Awaited<ReturnType<typeof preparePolishData>>};
export const test=base.extend<{polish:PolishFixture}>({
  polish:[async({browserName},use)=>{
    if(browserName!=='chromium')throw new Error('Este ensayo requiere Chromium.');
    const data=await classesFixture();
    let http:Awaited<ReturnType<typeof us1Http>>|undefined,vite:Awaited<ReturnType<typeof classesVite>>|undefined,directory:string|undefined,logs:SecurityEvents|undefined;
    try{
      const login=await preparePolishData(data),before=await financialFingerprint(data.pool);
      directory=mkdtempSync(path.join(tmpdir(),'polish-e2e-'));logs=new SecurityEvents(directory);
      http=await us1Http({context:data},data.environment.appOrigin,logs);vite=await classesVite(http.url);
      expect((await fetch(http.url+'/health/ready')).status).toBe(200);
      await use({...data,cookieName:http.cookie.name,login});
      expect(await financialFingerprint(data.pool)).toBe(before);
    }finally{
      try{await vite?.close();}finally{try{await http?.close();}finally{try{await data.cleanup();}finally{
        logs?.onApplicationShutdown();if(directory&&path.dirname(directory)===tmpdir())rmSync(directory,{recursive:true,force:true});
      }}}
    }
  },{timeout:120000}],
});
export {expect};
