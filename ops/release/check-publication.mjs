import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

// No imprime coincidencias ni valores privados. Revisa también archivos nuevos.
const root=fileURLToPath(new URL('../../',import.meta.url));
const args=process.argv.slice(2);
if(args.some(a=>!['--tracked-only','--history','--report'].includes(a)))throw new Error('Opción no permitida.');
const git=(...parameters)=>execFileSync('git',parameters,{cwd:root,maxBuffer:128*1024*1024,stdio:['ignore','pipe','pipe']});
const selected=['ls-files','-z','--cached',...(!args.includes('--tracked-only')?['--others','--exclude-standard']:[])];
const files=[...new Set(git(...selected).toString('utf8').split('\0').filter(Boolean))];
const privatePath=/(?:^|\/)(?:\.git|\.cache|\.azure|\.aws|\.codex|node_modules|coverage|dist|test-results|playwright-report|artifacts|load-test-results|backups|credentials|secrets|\.secrets)(?:\/|$)|(?:^|\/)\.env(?:\.|$)|\.(?:pem|key|p12|pfx|jks|dump|backup|sqlite3?)$|(?:^|\/)(?:access\.json|accesos\.txt|acceso-revision[^/]*\.txt)$/i;
const example=p=>/(?:^|\/)(?:\.env(?:\.[^/]+)?|[^/]+\.env)(?:\.example)$/.test(p);
const coverageTool=p=>/^ops\/coverage\/(?:index\.html|serve\.mjs|summarize\.mjs)$/.test(p);
const detectors=[
  ['private-key',/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/],
  ['github-token',/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ['mercadopago-token',/\b(?:APP_USR|TEST)-[A-Za-z0-9_-]{30,}\b/],
  ['aws-access-key',/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
];
const localSecrets=new Set();
const add=value=>{
  if(typeof value!=='string'||value.length<16)return;
  localSecrets.add(value);
  if(/^postgres(?:ql)?:\/\//.test(value))try{const u=new URL(value);if(u.password.length>=16)localSecrets.add(decodeURIComponent(u.password));}catch{/* formato ajeno */}
};
for(const filename of ['.env','.env.test','.env.mercadopago.local','.cache/mercadopago-demo/private.env']){
  const absolute=path.join(root,filename);
  if(existsSync(absolute))for(const [key,value] of Object.entries(parseEnv(readFileSync(absolute,'utf8')))){
    if(/PASSWORD|TOKEN|SECRET|KEY|DATABASE_URL|MIGRATION.*URL/.test(key))add(value);
  }
}
const access=path.join(root,'.cache/mercadopago-demo/access.json');
if(existsSync(access))for(const account of JSON.parse(readFileSync(access,'utf8')).accounts??[])add(account.password);
const needles=[...localSecrets].map(value=>Buffer.from(value));
const findings=[],largeFiles=[];
function inspect(data,location){
  const source=data.toString('utf8');
  for(const [kind,pattern] of detectors)if(pattern.test(source))findings.push({location,kind});
  if(needles.some(secret=>data.includes(secret)))findings.push({location,kind:'local-private-value'});
}
for(const filename of files){
  const absolute=path.resolve(root,filename);
  if(!absolute.startsWith(root)||!existsSync(absolute))continue;
  if(privatePath.test(filename)&&!example(filename)&&!coverageTool(filename))findings.push({location:filename,kind:'private-or-generated-path'});
  const stat=lstatSync(absolute);
  if(stat.isSymbolicLink()){findings.push({location:filename,kind:'symlink-requires-review'});continue;}
  if(stat.size>2*1024*1024)largeFiles.push({path:filename,bytes:stat.size});
  if(stat.size>50*1024*1024){findings.push({location:filename,kind:'oversized-file'});continue;}
  if(stat.isFile())inspect(readFileSync(absolute),filename);
}
let historyBlobs=0,historyCommits=0;
if(args.includes('--history')){
  historyCommits=Number(git('rev-list','--count','origin/main..HEAD').toString().trim());
  const objects=git('rev-list','--objects','origin/main..HEAD').toString('utf8').trim().split('\n').filter(Boolean);
  const batch=execFileSync('git',['cat-file','--batch'],{cwd:root,maxBuffer:128*1024*1024,
    input:objects.map(entry=>entry.split(' ')[0]).join('\n')+'\n',stdio:['pipe','pipe','pipe']});
  let offset=0;
  for(const entry of objects){
    const end=batch.indexOf(10,offset),[id,type,sizeText]=batch.subarray(offset,end).toString().split(' ');
    const size=Number(sizeText),data=batch.subarray(end+1,end+1+size);offset=end+size+2;
    if(type!=='blob')continue;
    historyBlobs++;
    const filename=entry.slice(id.length+1);
    if(privatePath.test(filename)&&!example(filename)&&!coverageTool(filename))findings.push({location:'history:'+id,kind:'private-or-generated-path'});
    inspect(data,'history:'+id);
  }
}
const report={files:files.length,historyCommits,historyBlobs,
  localPrivateFilesChecked:localSecrets.size>0,findings,largeFiles};
if(args.includes('--report')){
  mkdirSync(path.join(root,'.cache'),{recursive:true});
  writeFileSync(path.join(root,'.cache/publication-scan.json'),JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify(report,null,2));
if(findings.length)process.exitCode=1;
