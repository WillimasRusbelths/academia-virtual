import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const phases=new Set(['source-bootstrap','preflight','build','subnet','configuration','compose','timer','snapshot',
  'maintenance','gateway','database','fixtures','api','monitor','restore']);
export function commandStatus(payload,action){
  const field=action==='prepare'?'prepared':action==='restore'?'restored':null;
  if(!field)throw new Error('Accion de diagnostico no permitida.');
  const candidates=(payload?.value??[]).flatMap(v=>String(v.message??'').split('\n')).flatMap(line=>{
    try{const r=JSON.parse(line);return typeof r?.[field]==='boolean'?[r]:[];}catch{return [];}
  });
  if(candidates.length!==1)return {ok:false,phase:'unknown',recovery:'unknown'};
  const r=candidates[0],status={ok:r[field]===true,phase:phases.has(r.phase)?r.phase:'unknown',
    recovery:['succeeded','failed','not_required'].includes(r.recovery)?r.recovery:'unknown'};
  const host=hostDiagnostics(r.host);
  return host?{...status,host}:status;
}
const dbStates=new Set(['absent','created','running','restarting','exited','dead','paused','removing','unknown']);
const dbHealths=new Set(['none','starting','healthy','unhealthy','unknown']);
/** Solo cifras y estados de una lista cerrada; cualquier otro valor se descarta. */
export function hostDiagnostics(raw){
  if(!raw||typeof raw!=='object')return null;
  const count=v=>Number.isSafeInteger(v)&&v>=-1?v:-1;
  return {diskFreeMb:count(raw.diskFreeMb),diskUsedPct:Math.min(count(raw.diskUsedPct),100),
    dbState:dbStates.has(raw.dbState)?raw.dbState:'unknown',dbHealth:dbHealths.has(raw.dbHealth)?raw.dbHealth:'unknown',
    loadVolumes:count(raw.loadVolumes)};
}
export function describeHost(host){
  return host?` Host: disco libre ${host.diskFreeMb} MB (${host.diskUsedPct} % usado), db ${host.dbState}/${host.dbHealth}, volumenes de ensayos ${host.loadVolumes}.`:'';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const action=process.argv[2],result=commandStatus(JSON.parse(readFileSync(process.argv[3],'utf8')),action);
    if(!result.ok)throw new Error(`Operacion ${action} no completada. Fase: ${result.phase}. Recuperacion: ${result.recovery}. Detalles privados omitidos.${describeHost(result.host)}`);
    console.log(action==='prepare'?'Servidor aislado preparado.':'Presentacion restaurada.');
  }catch(error){console.error(error.message);process.exitCode=1;}
}
