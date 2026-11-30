import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const sources=['App.tsx','enrollment-routes.tsx','materials-routes.tsx','classes-routes.tsx'];
const routes=new Set(sources.flatMap(file=>[...readFileSync(new URL(`../../apps/web/src/app/${file}`,import.meta.url),'utf8').matchAll(/path:\s*'([^']+)'/g)].map(match=>match[1])));
const base=new URL('../../specs/006-pulido-aplicacion/',import.meta.url);
const inventory=readFileSync(new URL('route-coverage.md',base),'utf8');
const tasks=readFileSync(new URL('tasks.md',base),'utf8');
const ids=new Set([...tasks.matchAll(/^- \[[ xX]\] (T\d{3}) /gm)].map(match=>match[1]));
const rows=inventory.split('\n').filter(line=>line.startsWith('| `/'));
const documented=new Set(rows.map(line=>line.match(/^\| `([^`]+)`/)[1]));
assert.equal(routes.size,32);
assert.deepEqual([...documented].sort(),[...routes].sort(),'Inventario distinto del router real');
for(const row of rows){
  const cells=row.split('|');assert.match(cells[3],/T\d{3}/,'Destino sin tarea de implementación');assert.match(cells[4],/T\d{3}/,'Destino sin validación');
  for(const id of row.match(/T\d{3}/g)??[])assert.ok(ids.has(id),`Tarea inexistente: ${id}`);
}
for(const path of ['/inicio','/materiales','/materiales/grupos/:groupId','/clases','/clases/grupos/:groupId','/clases/sesiones/:classId']){
  const variants=rows.filter(row=>row.startsWith(`| \`${path}\` |`)).join('\n');
  assert.match(variants,/Alumno/);assert.match(variants,/Docente/);assert.match(variants,/admin/i);
}
console.log(JSON.stringify({patterns:routes.size,documentedVariants:rows.length,roles:['STUDENT','TEACHER','ADMIN'],missingRoutes:0,missingTaskReferences:0,acceptance:'El inventario no acredita ejecución de recorridos'}));
