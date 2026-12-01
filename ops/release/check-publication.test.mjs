import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, copyFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';

function fixture(){
  const root=mkdtempSync(path.join(tmpdir(),'medix-publication-'));
  mkdirSync(path.join(root,'ops/release'),{recursive:true});
  copyFileSync(new URL('./check-publication.mjs',import.meta.url),path.join(root,'ops/release/check-publication.mjs'));
  execFileSync('git',['init','--quiet'],{cwd:root});
  writeFileSync(path.join(root,'.gitignore'),'.env\n.cache/\n');
  const check=()=>spawnSync(process.execPath,['ops/release/check-publication.mjs'],{cwd:root,encoding:'utf8'});
  return {root,check};
}
test('permite ejemplo vacío y mantiene la configuración privada fuera de publicación',()=>{
  const {root,check}=fixture();
  writeFileSync(path.join(root,'.env'),'MP_SANDBOX_ACCESS_TOKEN=local-only-value-0123456789\n');
  writeFileSync(path.join(root,'.env.example'),'MP_SANDBOX_ACCESS_TOKEN=\n');
  const result=check();assert.equal(result.status,0);assert.deepEqual(JSON.parse(result.stdout).findings,[]);
});
test('permite las herramientas de cobertura pero rechaza sus resultados generados',()=>{
  const {root,check}=fixture();
  mkdirSync(path.join(root,'ops/coverage'),{recursive:true});
  writeFileSync(path.join(root,'ops/coverage/summarize.mjs'),'export const tool = true;');
  assert.equal(check().status,0);
  writeFileSync(path.join(root,'ops/coverage/coverage-summary.json'),'{}');
  assert.equal(check().status,1);
});
test('rechaza una clave local copiada a documentación sin escribirla en el diagnóstico',()=>{
  const {root,check}=fixture(),secret='local-private-canary-0123456789';
  writeFileSync(path.join(root,'.env'),'MP_SANDBOX_ACCESS_TOKEN='+secret+'\n');
  writeFileSync(path.join(root,'README.md'),'Accidental value: '+secret);
  const result=check();assert.equal(result.status,1);
  assert.equal(result.stdout.includes(secret),false);assert.equal(result.stderr.includes(secret),false);
  assert.ok(JSON.parse(result.stdout).findings.some(f=>f.location==='README.md'&&f.kind==='local-private-value'));
});
test('rechaza clave privada y archivos de credenciales nuevos aunque todavía no estén en Git',()=>{
  const {root,check}=fixture();
  mkdirSync(path.join(root,'credentials'));
  writeFileSync(path.join(root,'credentials','operator.txt'),'-----BEGIN '+'PRIVATE KEY-----\nplaceholder');
  const result=check();assert.equal(result.status,1);
  const findings=JSON.parse(result.stdout).findings;
  assert.ok(findings.some(f=>f.kind==='private-key'));
  assert.ok(findings.some(f=>f.kind==='private-or-generated-path'));
});
