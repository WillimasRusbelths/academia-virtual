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
  const r=candidates[0];
  return {ok:r[field]===true,phase:phases.has(r.phase)?r.phase:'unknown',
    recovery:['succeeded','failed','not_required'].includes(r.recovery)?r.recovery:'unknown'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const action=process.argv[2],result=commandStatus(JSON.parse(readFileSync(process.argv[3],'utf8')),action);
    if(!result.ok)throw new Error(`Operacion ${action} no completada. Fase: ${result.phase}. Recuperacion: ${result.recovery}. Detalles privados omitidos.`);
    console.log(action==='prepare'?'Servidor aislado preparado.':'Presentacion restaurada.');
  }catch(error){console.error(error.message);process.exitCode=1;}
}
