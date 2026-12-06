import http from 'k6/http';
import exec from 'k6/execution';
import { sleep, check } from 'k6';
import { Counter, Rate, Trend } from 'k6/metrics';
import { SharedArray } from 'k6/data';
import { targetOrigin } from '../azure-public/checks.mjs';
import { publicMetrics } from './metrics.mjs';
import { PAUSES, arrivalAt, pause, scenarioName } from './arrival.mjs';

const config = JSON.parse(open('/load-private/config.json'));
const accounts = new SharedArray('external-enrollment', () => JSON.parse(open('/load-private/fixtures.json')).accounts);
const users = config.count, origin = targetOrigin(config.origin), scenario = scenarioName(config.scenario);
if (![2,50,100,250,500,1000,1500,2000,2500].includes(users) || accounts.length !== users) throw new Error('Poblacion no preparada.');
const errors = new Rate('unexpected_errors');
const logged = new Counter('users_authenticated'), confirmed = new Counter('users_confirmed'), replayed = new Counter('idempotent_replays');
const loginMs = new Trend('login_ms',true), readMs = new Trend('read_ms',true), admissionMs = new Trend('admission_ms',true), confirmationMs = new Trend('confirmation_ms',true);
const reference = expression => [{threshold:expression,abortOnFail:true,delayAbortEval:'60s'}];
// Estrés: rampa escalonada y consulta en bucle (mide el límite). Realista: una iteración por
// alumno, llegada escalonada, pausas humanas y permanencia activa hasta el final.
const realistic = scenario === 'realista';
const schedule = config.schedule;
if (realistic && !(schedule?.arrivalSeconds > 0 && schedule?.holdSeconds > 0)) throw new Error('Calendario realista no preparado.');
export const options = {
  scenarios:{reservations:realistic
    ?{executor:'per-vu-iterations',vus:users,iterations:1,maxDuration:`${schedule.arrivalSeconds+schedule.holdSeconds+180}s`,gracefulStop:'30s'}
    :{executor:'ramping-vus',startVUs:0,stages:config.stages,gracefulRampDown:'15s',gracefulStop:'15s'}},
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
function login(a){
  logged.add(0);confirmed.add(0);replayed.add(0);
  const response=request('POST','/auth/login',{email:a.email,password:a.password},'login',d=>d?.id===a.id&&d.role==='STUDENT');
  loginMs.add(response.response.timings.duration);logged.add(1);
}
function offerings(a){
  const offer=request('GET','/enrollment/offerings?page=1&pageSize=50',null,'offerings',d=>d?.items?.some(g=>g.groupId===a.groupId));
  readMs.add(offer.response.timings.duration);
}
function preview(a){
  const result=request('POST','/enrollment/selection-preview',{groupIds:[a.groupId]},'preview',d=>d?.items?.length===1&&d.items[0].groupId===a.groupId&&d.totalMinor==='12500');
  readMs.add(result.response.timings.duration);
}
/** Reserva, espera de decisión si quedara admitida y repetición idempotente (doble clic). */
function reserve(a){
  const body={intentionId:a.intentionId,groupIds:[a.groupId]},start=Date.now();
  const admission=request('POST','/enrollment/reservation-requests',body,'admission',d=>d?.intentionId===a.intentionId&&['ADMITTED','CONFIRMED'].includes(d.state));
  admissionMs.add(admission.response.timings.duration);let state=admission.data;
  while(state.state==='ADMITTED'&&Date.now()-start<30000){sleep(1);state=request('GET','/enrollment/reservation-requests/'+a.intentionId,null,'request-status',d=>d?.intentionId===a.intentionId&&['ADMITTED','CONFIRMED'].includes(d.state)).data;}
  if(!check(state,{'reservation-confirmed':d=>d.state==='CONFIRMED'&&typeof d.orderId==='string'}))exec.test.abort('Reserva no confirmada en plazo.');
  confirmationMs.add(Date.now()-start);confirmed.add(1);orderId=state.orderId;
  request('POST','/enrollment/reservation-requests',body,'idempotency-replay',d=>d?.state==='CONFIRMED'&&d.orderId===orderId);
  replayed.add(1);
}
function ownOrder(a){
  const order=request('GET','/enrollment/orders/'+orderId,null,'own-order',d=>d?.id===orderId&&d.state==='RESERVED'&&d.totalMinor==='12500'&&d.items?.length===1&&d.items[0].groupId===a.groupId);
  readMs.add(order.response.timings.duration);
}
function ownOrders(){
  const list=request('GET','/enrollment/orders?page=1&pageSize=20',null,'own-orders',d=>Array.isArray(d?.items)&&d.items.some(o=>o.id===orderId));
  readMs.add(list.response.timings.duration);
}
function stress(a){
  if(!started){login(a);offerings(a);preview(a);reserve(a);started=true;}
  ownOrder(a);sleep(2+Math.random()*2);
}
function person(a){
  const index=exec.vu.idInTest-1,end=exec.scenario.startTime+(schedule.arrivalSeconds+schedule.holdSeconds)*1000;
  sleep(arrivalAt(index,users,schedule.arrivalSeconds));
  login(a);sleep(pause(PAUSES.afterLogin));
  offerings(a);sleep(pause(PAUSES.readOffer));
  if(index%2===1){
    // La mitad mira otra página antes de decidir.
    const other=request('GET','/enrollment/offerings?page=2&pageSize=20',null,'offerings-browse',d=>Array.isArray(d?.items));
    readMs.add(other.response.timings.duration);sleep(pause(PAUSES.browse));
  }
  preview(a);sleep(pause(PAUSES.reviewPreview));
  reserve(a);sleep(pause(PAUSES.afterReplay));
  ownOrder(a);
  // Permanece conectado: vuelve cada 30-60 s a su orden o a su lista hasta el final.
  for(let visit=0;;visit++){
    const wait=pause(PAUSES.revisit);
    if(Date.now()+wait*1000>end)break;
    sleep(wait);
    if(visit%2===0)ownOrders();else ownOrder(a);
  }
}
export default function(){
  const a=accounts[exec.vu.idInTest-1];if(!a)exec.test.abort('VU sin cuenta exclusiva.');
  if(realistic)person(a);else stress(a);
}
export function handleSummary(data){
  const metrics=publicMetrics(data);
  return {'/results/k6-summary.json':JSON.stringify({users,runId:config.runId,scenario,durationMs:data.state?.testRunDurationMs,metrics}),
    stdout:'Reservas externas terminadas. Revisar umbrales, actividad real e invariantes SQL. No acredita pagos ni clases.\n'};
}
