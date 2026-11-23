import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {extractRequirementReferences} from './task-references.mjs';
const options=process.argv.slice(2);
if(options.some(option=>option!=='--write')||options.length>1)throw Error('Opción admitida: --write');
const base=new URL('../../specs/006-pulido-aplicacion/',import.meta.url);
const source=readFileSync(new URL('tasks.md',base),'utf8').replaceAll('\r\n','\n');
const spec=readFileSync(new URL('spec.md',base),'utf8');
const requirements=[...spec.matchAll(/^- \*\*((?:FR|SC)-\d{3})\*\*:/gm)].map(match=>match[1]);
const tasks=[...source.matchAll(/^- \[([ xX])\] (T\d{3}) (.+)$/gm)];
assert.equal(requirements.length,28);assert.equal(tasks.length,55);
const byRequirement=Object.fromEntries(requirements.map(id=>[id,[]])),byTask={};
for(const [index,match] of tasks.entries()){
  const id=match[2];assert.equal(id,`T${String(index+1).padStart(3,'0')}`);
  const refs=extractRequirementReferences(match[3]);assert.ok(refs.length,`${id} sin referencias`);byTask[id]=refs;
  for(const ref of refs){assert.ok(byRequirement[ref],`${id}: ${ref} desconocido`);byRequirement[ref].push(id);}
}
assert.ok(Object.values(byRequirement).every(ids=>ids.length));
const file=new URL('evidence/tasks-coverage.json',base),current=JSON.parse(readFileSync(file,'utf8'));
const updated={...current,status:'SEGUIMIENTO_DE_IMPLEMENTACION',totalTasks:tasks.length,completedTasks:tasks.filter(match=>match[1].toLowerCase()==='x').length,byRequirement,byTask,
  tasksSha256:createHash('sha256').update(source).digest('hex'),productTestsExecuted:true,analysis:'Asociación y avance declarado; no acredita aceptación integral',generator:'node ops/specs/update-006-coverage.mjs --write'};
if(options.includes('--write'))writeFileSync(file,JSON.stringify(updated,null,2)+'\n');
else for(const key of ['totalTasks','completedTasks','byRequirement','byTask','tasksSha256'])assert.deepEqual(current[key],updated[key],`Índice desactualizado: ${key}`);
console.log(JSON.stringify({totalTasks:updated.totalTasks,completedTasks:updated.completedTasks,requirements:requirements.length,acceptance:'No inferida desde el índice'}));
