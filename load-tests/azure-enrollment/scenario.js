import http from 'k6/http';
import exec from 'k6/execution';
import { sleep, check } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { SharedArray } from 'k6/data';
import { targetOrigin } from '../azure-public/checks.mjs';
import { publicMetrics } from './metrics.mjs';

const config = JSON.parse(open('/load-private/config.json'));
const accounts = new SharedArray('external-enrollment', () => JSON.parse(open('/load-private/fixtures.json')).accounts);
const users = config.count, origin = targetOrigin(config.origin);
if (![2,50,100,250,500,1000,1500,2000,2500].includes(users) || accounts.length !== users) throw new Error('Poblacion no preparada.');
const errors = new Rate('unexpected_errors');
const logged = new Counter('users_authenticated'), confirmed = new Counter('users_confirmed'), replayed = new Counter('idempotent_replays');
const loginMs = new Trend('login_ms',true), readMs = new Trend('read_ms',true), admissionMs = new Trend('admission_ms',true), confirmationMs = new Trend('confirmation_ms',true);
const reference = expression => [{threshold:expression,abortOnFail:true,delayAbortEval:'60s'}];
export const options = {
  scenarios:{reservations:{executor:'ramping-vus',startVUs:0,stages:config.stages,gracefulRampDown:'15s',gracefulStop:'15s'}},
  noCookiesReset:true, systemTags:['status','method','name','scenario','expected_response'],
  summaryTrendStats:['avg','med','p(95)','p(99)','max'],
  thresholds:{checks:['rate==1'],unexpected_errors:['rate==0'],http_req_failed:['rate==0'],
    users_authenticated:[`count==${users}`],users_confirmed:[`count==${users}`],idempotent_replays:[`count==${users}`],
    login_ms:reference('p(95)<3000'),read_ms:reference('p(95)<1000'),admission_ms:reference('p(95)<3000'),confirmation_ms:reference('p(95)<10000')},
};
export function setup(){
  const response=http.get(origin+'/health/load',{headers:{'X-Load-Token':config.token},redirects:0,timeout:'10s',tags:{name:'isolated-target'}});
  let marker;try{marker=response.json();}catch{ /* Fallar antes de enviar credenciales o escrituras. */ }
  if(response.status!==200||marker?.profile!=='external-reservations-v1'||marker.runId!==config.runId||marker.users!==users||marker.sourceSha!==config.sourceSha)
    exec.test.abort('Destino aislado o revision no confirmados; no iniciar reservas.');
}
let started=false,orderId=null;
function request(method,route,body,name,valid){
  const account=accounts[exec.vu.idInTest-1];
  const response=http.request(method,origin+'/api/v1'+route,body===null?null:JSON.stringify(body),{
    headers:{'Content-Type':'application/json',Origin:origin,'X-CSRF-Protection':'1','X-Load-Token':config.token,'X-Load-Client':account.clientIp},
    redirects:0,timeout:'10s',tags:{name}});
  let data;try{data=response.json('data');}catch{ /* Sin cuerpos ni cuentas en logs. */ }
  const ok=check(response,{[name]:r=>r.status===200&&valid(data)});errors.add(!ok);
  if(!ok)exec.test.abort('Fallo en '+name+'; conservar el intento como fallido.');
  return {data,response};
}
export default function(){
  const a=accounts[exec.vu.idInTest-1];if(!a)exec.test.abort('VU sin cuenta exclusiva.');
  if(!started){
    logged.add(0);confirmed.add(0);replayed.add(0);
    const login=request('POST','/auth/login',{email:a.email,password:a.password},'login',d=>d?.id===a.id&&d.role==='STUDENT');
    loginMs.add(login.response.timings.duration);logged.add(1);
    const offer=request('GET','/enrollment/offerings?page=1&pageSize=50',null,'offerings',d=>d?.items?.some(g=>g.groupId===a.groupId));
    readMs.add(offer.response.timings.duration);
    const preview=request('POST','/enrollment/selection-preview',{groupIds:[a.groupId]},'preview',d=>d?.items?.length===1&&d.items[0].groupId===a.groupId&&d.totalMinor==='12500');
    readMs.add(preview.response.timings.duration);
    const body={intentionId:a.intentionId,groupIds:[a.groupId]},start=Date.now();
    const admission=request('POST','/enrollment/reservation-requests',body,'admission',d=>d?.intentionId===a.intentionId&&['ADMITTED','CONFIRMED'].includes(d.state));
    admissionMs.add(admission.response.timings.duration);let state=admission.data;
    while(state.state==='ADMITTED'&&Date.now()-start<30000){sleep(1);state=request('GET','/enrollment/reservation-requests/'+a.intentionId,null,'request-status',d=>d?.intentionId===a.intentionId&&['ADMITTED','CONFIRMED'].includes(d.state)).data;}
    if(!check(state,{'reservation-confirmed':d=>d.state==='CONFIRMED'&&typeof d.orderId==='string'}))exec.test.abort('Reserva no confirmada en plazo.');
    confirmationMs.add(Date.now()-start);confirmed.add(1);orderId=state.orderId;
    request('POST','/enrollment/reservation-requests',body,'idempotency-replay',d=>d?.state==='CONFIRMED'&&d.orderId===orderId);
    replayed.add(1);started=true;
  }
  const order=request('GET','/enrollment/orders/'+orderId,null,'own-order',d=>d?.id===orderId&&d.state==='RESERVED'&&d.totalMinor==='12500'&&d.items?.length===1&&d.items[0].groupId===a.groupId);
  readMs.add(order.response.timings.duration);sleep(2+Math.random()*2);
}
export function handleSummary(data){
  const metrics=publicMetrics(data);
  return {'/results/k6-summary.json':JSON.stringify({users,runId:config.runId,durationMs:data.state?.testRunDurationMs,metrics}),
    stdout:'Reservas externas terminadas. Revisar umbrales, actividad real e invariantes SQL. No acredita pagos ni clases.\n'};
}
