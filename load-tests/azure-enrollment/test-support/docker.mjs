#!/usr/bin/env node
// Doble de Docker, sin socket ni red, exclusivo de lifecycle.test.mjs.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const file='/tmp/medix-lifecycle-state.json',args=process.argv.slice(2);
const state=JSON.parse(readFileSync(file,'utf8'));
const id=service=>({db:'d',api:'a',web:'c'})[service].repeat(64);
let out='',code=0;
if(args[0]==='info')out=args.join(' ').includes('NCPU')?'4':'17179869184';
else if(args[0]==='ps')out=id(args.find(a=>a.startsWith('label=com.docker.compose.service=')).split('=').at(-1));
else if(args[0]==='stop'){state.stopped.push(args.at(-1));state.running[args.at(-1)]=false;}
else if(args[0]==='start'){state.started.push(args.at(-1));state.running[args.at(-1)]=true;}
else if(args[0]==='inspect')out=args.join(' ').includes('com.docker.compose.project')
  ?(process.env.FAIL_PHASE==='label'?'other-project':'academiamedix-demo')
  :(state.running[args.at(-1)]?'true healthy':'false none');
else if(args[0]==='network')out=args[1]==='ls'?'test-network':'[]';
else if(args[0]==='build'&&process.env.FAIL_PHASE==='build')code=1;
else if(args[0]==='run'&&args.join(' ').includes('subnet.mjs'))out='10.252.210.0/28';
else if(args[0]==='run'&&args.join(' ').includes('vm-config.mjs')){
  const directory=args[args.findIndex(a=>/^load-tests\/azure-(enrollment|classes)\/vm-config\.mjs$/.test(a))+1];
  mkdirSync(directory,{recursive:true});writeFileSync(directory+'/private.env','');
}else if(args[0]==='compose'){
  if(args.includes('up')&&args.at(-1)==='api'&&process.env.FAIL_PHASE==='api')code=1;
  if(args.includes('run')&&args.at(-1).includes('prepare.mjs')&&process.env.FAIL_PHASE==='seed')code=1;
  if(args.includes('down')&&process.env.FAIL_PHASE==='restore')code=1;
}
writeFileSync(file,JSON.stringify(state));
if(out)process.stdout.write(out+'\n');
process.exitCode=code;
