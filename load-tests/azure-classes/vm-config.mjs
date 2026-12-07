import { randomBytes } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { fixtures, externalTarget, profile } from './contract.mjs';
// Igual que azure-enrollment/vm-config.mjs con el contrato de clases (población y perfil propios).
const [directory,LOAD_RUN_ID,LOAD_USERS,APP_ORIGIN,LOAD_SEED,LOAD_SOURCE_SHA,LOAD_SUBNET]=process.argv.slice(2);
const input={LOAD_RUN_ID,LOAD_USERS,APP_ORIGIN,LOAD_SEED};
externalTarget(input);const data=fixtures(input);
if(directory!=='/opt/academiamedix-load/runs/'+LOAD_RUN_ID||!/^[a-f0-9]{40}$/.test(LOAD_SOURCE_SHA??'')
  ||!/^10\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\/28$/.test(LOAD_SUBNET??''))throw new Error('Configuracion de VM invalida.');
const demo=parseEnv(readFileSync('/etc/academiamedix/compose.env','utf8')),email=demo.ACME_EMAIL;
if(demo.MEDIX_HOST!==APP_ORIGIN.slice(8))throw new Error('Hostname distinto del despliegue de presentacion.');
if(!/^[a-zA-Z0-9._+%-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email??''))throw new Error('Correo ACME no disponible.');
const parts=LOAD_SUBNET.split('/')[0].split('.').map(Number);
if(parts.some(x=>x>255)||parts[3]%16)throw new Error('Subred invalida.');
parts[3]+=2;
// Reparto por núcleos: 4 vCPU = 2 API/2 BD (base medida); con más núcleos la BD, que
// fue el cuello (pool en espera, CPU al tope), recibe la mayor parte y el pool crece con ella.
const cores=availableParallelism(),apiCpus=cores>=8?Math.floor(cores*3/8):2,dbCpus=cores-apiCpus-(cores>=8?1:0);
const values={...input,LOAD_SOURCE_SHA,LOAD_SUBNET,LOAD_PROFILE:profile,LOAD_HOST:APP_ORIGIN.slice(8),LOAD_GATE_TOKEN:data.token,
  LOAD_PROXY_IP:parts.join('.'),LOAD_API_CPUS:apiCpus,LOAD_DB_CPUS:dbCpus,LOAD_DB_POOL:dbCpus*5,LOAD_PRIVATE:directory,LOAD_ENV_FILE:directory+'/private.env',ACME_EMAIL:email,
  POSTGRES_PASSWORD:randomBytes(32).toString('hex'),PROBE_OWNER_PASSWORD:randomBytes(32).toString('hex'),PROBE_RUNTIME_PASSWORD:randomBytes(32).toString('hex'),
  TEST_MAIL_PAYLOAD_KEY:randomBytes(32).toString('base64'),TEST_RATE_HMAC_KEY:randomBytes(32).toString('base64')};
// URLs completas solo en el env-file privado del intento (compose no lleva credenciales).
const database=(user,password)=>`postgresql://${user}:${password}@db:5432/academia_v00_test?schema=t_load_classes`;
values.TEST_DATABASE_URL=database('academia_v00_runtime',values.PROBE_RUNTIME_PASSWORD);
values.TEST_MIGRATION_DATABASE_URL=database('academia_v00_owner',values.PROBE_OWNER_PASSWORD);
mkdirSync(directory,{recursive:true,mode:0o700});
writeFileSync(directory+'/private.env',Object.entries(values).map(([k,v])=>k+'='+v).join('\n')+'\n',{mode:0o600,flag:'wx'});
writeFileSync(directory+'/marker.json',JSON.stringify({profile,runId:LOAD_RUN_ID,users:data.count,sourceSha:LOAD_SOURCE_SHA}),{mode:0o600,flag:'wx'});
