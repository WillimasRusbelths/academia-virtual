import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import path from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { repositoryRoot } from '../../../api/src/infrastructure/config/environment.js';

/** Same isolated Vite configuration for real API journeys and transport probes. */
export async function classesVite(target:string){
  const probe=createServer();
  await new Promise<void>((resolve,reject)=>{
    probe.once('error',()=>reject(new Error('Puerto de ensayo ocupado; no reutilizar un servidor manual.')));
    probe.listen(5173,'127.0.0.1',()=>probe.close(error=>error?reject(error):resolve()));
  });
  const root=repositoryRoot();
  const child=spawn(process.execPath,[path.join(root,'node_modules/vite/bin/vite.js'),'--host','127.0.0.1','--port','5173','--strictPort'],
    {cwd:path.join(root,'apps/web'),env:{...process.env,API_PROXY_TARGET:target},stdio:'ignore'});
  const close=async()=>{if(child.pid&&child.exitCode===null&&child.signalCode===null){
    const exited=new Promise<void>(resolve=>child.once('exit',()=>resolve()));child.kill('SIGTERM');await exited;
  }};
  let failed=false;child.once('error',()=>{failed=true;});
  for(let attempt=0;attempt<100;attempt++){
    if(failed||child.exitCode!==null)break;
    try{if((await fetch('http://localhost:5173/',{signal:AbortSignal.timeout(1000)})).ok)return {close};}catch{/* bounded readiness */}
    await pause(100);
  }
  await close();throw new Error('Vite de clases no alcanzó readiness. Configuración omitida.');
}
