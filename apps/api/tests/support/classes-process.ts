import {fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import type {Environment} from '../../src/infrastructure/config/environment.js';
import {SessionCookie} from '../../dist/src/http/session-cookie.js';

export interface ClassProcessSample {rssBytes:number;heapUsedBytes:number;heapTotalBytes:number;
  pool:{total:number;idle:number;waiting:number};tcpConnections:number}
export async function classesProcess(environment:Environment){
  const child=fork(fileURLToPath(new URL('./classes-process.mjs',import.meta.url)),[],{
    stdio:['ignore','ignore','ignore','ipc'],env:{...process.env,APP_ENV:'test',APP_ORIGIN:environment.appOrigin,
      TEST_DATABASE_URL:environment.databaseUrl,TEST_MIGRATION_DATABASE_URL:environment.migrationUrl}});
  const exited=new Promise<number|null>(resolve=>{child.once('exit',code=>resolve(code));child.once('error',()=>resolve(null));});
  let closing:Promise<void>|undefined,counter=0;
  function close(){
    if(closing)return closing;
    closing=(async()=>{
      const timer=setTimeout(()=>child.kill('SIGKILL'),10000);
      try{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM');
        if(await exited!==0)throw new Error('Class test process did not shut down cleanly. Details omitted.');
      }finally{clearTimeout(timer);}
    })();return closing;
  }
  try{
    const url=await new Promise<string>((resolve,reject)=>{
      const cleanup=()=>{clearTimeout(timer);child.off('message',ready);child.off('exit',failed);child.off('error',failed);};
      const failed=()=>{cleanup();reject(new Error('Class process readiness unavailable. Details omitted.'));};
      const ready=(message:unknown)=>{cleanup();
        if(message&&typeof message==='object'&&'ready'in message&&typeof message.ready==='string'&&/^http:\/\/127\.0\.0\.1:\d+$/.test(message.ready))resolve(message.ready);
        else reject(new Error('Invalid class process readiness. Details omitted.'));
      };
      const timer=setTimeout(failed,20000);child.once('message',ready);child.once('exit',failed);child.once('error',failed);
    });
    if((await fetch(url+'/health/ready')).status!==200)throw new Error('Class process readiness failed.');
    const cookie=new SessionCookie(environment);
    const headers=(secret:string)=>({'content-type':'application/json',origin:environment.appOrigin,'x-csrf-protection':'1',cookie:`${cookie.name}=${secret}`});
    return {pid:child.pid,url,cookie,headers,close,
      request(method:'GET'|'POST',route:string,secret:string,body?:unknown){return fetch(url+'/api/v1/classes'+route,{
        method,headers:headers(secret),...(body===undefined?{}:{body:JSON.stringify(body)})});},
      sample():Promise<ClassProcessSample>{const id=++counter;return new Promise((resolve,reject)=>{
        const cleanup=()=>{clearTimeout(timer);child.off('message',received);};
        const received=(message:unknown)=>{
          if(!message||typeof message!=='object'||!('id'in message)||message.id!==id)return;
          cleanup();if(!('sample'in message)||!message.sample||typeof message.sample!=='object'){reject(new Error('Class process sample unavailable.'));return;}
          const sample=message.sample as ClassProcessSample;
          const values=[sample.rssBytes,sample.heapUsedBytes,sample.heapTotalBytes,sample.tcpConnections,sample.pool?.total,sample.pool?.idle,sample.pool?.waiting];
          if(values.some(n=>!Number.isSafeInteger(n)||n<0)){reject(new Error('Invalid class process sample.'));return;}resolve(sample);
        };
        const timer=setTimeout(()=>{cleanup();reject(new Error('Class process sample timed out.'));},5000);child.on('message',received);
        child.send({type:'sample',id},error=>{if(error){cleanup();reject(new Error('Class process sample interrupted.'));}});
      });},
    };
  }catch(error){try{await close();}catch{/* startup error is already sanitized */}throw error;}
}
