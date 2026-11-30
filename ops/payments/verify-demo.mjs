import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';

// Una sola compra de prueba desde la API local. Nunca recibe tarjeta ni claves MP.
const directory=new URL('../../.cache/mercadopago-demo/',import.meta.url);
const access=JSON.parse(readFileSync(new URL('access.json',directory),'utf8'));
const student=access.accounts.find(a=>a.email==='laboratorio-mp@example.test');
if(!student)throw new Error('Falta alumno de laboratorio.');
const stateFile=new URL('smoke-private.json',directory);
const state=existsSync(stateFile)?JSON.parse(readFileSync(stateFile,'utf8')):{intentionId:randomUUID(),initiationId:randomUUID()};
const save=()=>writeFileSync(stateFile,JSON.stringify(state,null,2),{mode:0o600});
save();let cookie='';
async function api(route,body){
  const response=await fetch('http://localhost:3005/api/v1/'+route,{method:body?'POST':'GET',redirect:'error',
    headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json',Origin:'http://localhost:5175','x-csrf-protection':'1'}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(35000)});
  const session=response.headers.getSetCookie().find(v=>v.includes('='));
  if(session)cookie=session.split(';')[0];
  if(!response.ok)throw new Error('Respuesta local HTTP '+response.status+' en '+route.split('/')[0]+'. Detalles privados omitidos.');
  return (await response.json()).data;
}
try{
  await api('auth/login',{email:student.email,password:student.password});
  let order=await api('enrollment/orders/current');
  if(!order&&!state.orderId){
    await api('enrollment/selection-preview',{groupIds:[access.groupId]});
    let reservation=await api('enrollment/reservation-requests',{intentionId:state.intentionId,groupIds:[access.groupId]});
    for(let n=0;reservation.state==='ADMITTED'&&n<30;n++){
      await pause(1000);reservation=await api('enrollment/reservation-requests/'+state.intentionId);
    }
    if(reservation.state!=='CONFIRMED')throw new Error('La reserva de prueba no se confirmó.');
    state.orderId=reservation.orderId;save();
  }else if(order){state.orderId=order.id;save();}
  order=await api('enrollment/orders/'+state.orderId);
  if(order.state==='RESERVED'){
    const attempt=await api('enrollment/orders/'+state.orderId+'/payment-attempts',{initiationId:state.initiationId});
    state.attemptId=attempt.id;state.attemptState=attempt.state;state.checkoutUrl=attempt.checkoutUrl;save();
    if(attempt.state!=='PENDING'||!attempt.checkoutUrl)throw new Error('Checkout todavía no disponible; se conserva el mismo intento para consulta.');
    const again=await api('enrollment/orders/'+state.orderId+'/payment-attempts',{initiationId:state.initiationId});
    if(again.id!==attempt.id||again.checkoutUrl!==attempt.checkoutUrl)throw new Error('No se confirmó recuperación del mismo intento.');
  }
  console.log(JSON.stringify({login:true,reservation:true,attempt:state.attemptState,
    checkoutAvailable:Boolean(state.checkoutUrl),sameAttemptReplayed:true,orderState:order.state,
    page:'http://localhost:5175/mis-ordenes/'+state.orderId}));
}catch(error){console.error(error instanceof Error?error.message:'Verificación local no completada.');process.exitCode=1;}
