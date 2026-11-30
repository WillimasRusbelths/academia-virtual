import type { MercadoPagoSandboxConfiguration } from '../../../infrastructure/config/mercadopago.js';
import type { GatewayAttempt,GatewayObservation,PaymentGateway } from '../public/payments.js';

type Json=Record<string,unknown>;
const object=(v:unknown):Json=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Json:{};
const orderId=(v:unknown):v is string=>typeof v==='string'&&/^ORDTST[A-Z0-9]{15,60}$/.test(v);
const reference=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v);
function money(value:unknown):bigint|undefined {
  if(typeof value!=='string'||!/^\d{1,15}(?:\.\d{1,2})?$/.test(value))return;
  const [whole,fraction='']=value.split('.');return BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
}
export function sandboxCheckoutUrl(value:unknown,id?:string):string|undefined {
  if(typeof value!=='string')return;
  let u:URL;try{u=new URL(value);}catch{return;}
  if(u.origin!=='https://www.mercadopago.com.pe'||u.pathname!=='/checkout/v1/redirect'||u.username||u.password||u.hash)return;
  const selected=u.searchParams.get('order_id');
  const pref=u.searchParams.get('pref_id');
  if(!orderId(selected)||(id!==undefined&&selected!==id)||u.searchParams.getAll('order_id').length!==1
    ||u.searchParams.getAll('pref_id').length>1||(pref!==null&&!/^[A-Za-z0-9_-]{1,160}$/.test(pref))
    ||[...u.searchParams.keys()].some(k=>!['order_id','pref_id'].includes(k)))return;
  return u.toString();
}
/** Solo Orders de sandbox. La cuenta test_user se verifica antes de enviar POST.
 * No se persiste client_token, tarjeta, cuerpo de respuesta o URL en la BD. */
export function createMercadoPagoGateway(config:MercadoPagoSandboxConfiguration,send:typeof fetch=fetch):PaymentGateway {
  let accountCheckedUntil=0;
  const unresolved=():GatewayObservation=>({state:'UNRESOLVED'});
  async function request(route:string,body?:Json,key?:string):Promise<Json>{
    const response=await send('https://api.mercadopago.com'+route,{method:body?'POST':'GET',redirect:'error',
      headers:{Authorization:'Bearer '+config.accessToken,...(body?{'Content-Type':'application/json','X-Idempotency-Key':key!}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error('Proveedor temporalmente no disponible.');
    const reader=response.body?.getReader();if(!reader)throw new Error('Respuesta ausente.');
    const chunks:Uint8Array[]=[];let size=0;
    try{while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;
      if(size>131072)throw new Error('Respuesta fuera de límites.');chunks.push(next.value);}}
    finally{await reader.cancel().catch(()=>undefined);}
    return object(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  }
  async function account(){
    if(Date.now()<accountCheckedUntil)return;
    const me=await request('/users/me');
    if(String(me.id)!==config.sellerId||me.site_id!=='MPE'||!Array.isArray(me.tags)||!me.tags.includes('test_user'))throw new Error('Cuenta fuera de sandbox.');
    accountCheckedUntil=Date.now()+60000;
  }
  function trusted(value:Json):boolean {
    return orderId(value.id)&&value.live_mode!==true&&String(value.user_id)===config.sellerId
      &&value.type==='online'&&value.processing_mode==='manual'&&reference(value.external_reference);
  }
  async function find(attempt:GatewayAttempt):Promise<Json|undefined>{
    await account();if(attempt.providerScope!==config.providerScope)return;
    if(attempt.providerReference){
      if(!orderId(attempt.providerReference))return;
      const value=await request('/v1/orders/'+attempt.providerReference);
      return trusted(value)&&value.id===attempt.providerReference&&value.external_reference===attempt.merchantReference?value:undefined;
    }
    // Sin ID tras un timeout: consulta por referencia; jamás vuelve a crear.
    const now=Date.now(),params=new URLSearchParams({external_reference:attempt.merchantReference,
      begin_date:new Date(now-29*86400000).toISOString(),end_date:new Date(now).toISOString(),limit:'2'});
    const result=await request('/v1/orders?'+params);
    if(!Array.isArray(result.data)||result.data.length!==1)return;
    const value=object(result.data[0]);
    if(!trusted(value)||value.external_reference!==attempt.merchantReference)return;
    const detail=await request('/v1/orders/'+String(value.id));
    return trusted(detail)&&detail.id===value.id&&detail.external_reference===attempt.merchantReference?detail:undefined;
  }
  function observation(value:Json):GatewayObservation {
    if(!trusted(value))return unresolved();
    const transactions=object(value.transactions),payments=transactions.payments;
    if((Array.isArray(transactions.refunds)&&transactions.refunds.length)||(Array.isArray(transactions.chargebacks)&&transactions.chargebacks.length))return unresolved();
    if(['failed','canceled'].includes(String(value.status))&&money(value.total_paid_amount)===0n&&Array.isArray(payments)
      &&payments.every(p=>['failed','canceled'].includes(String(object(p).status))&&money(object(p).paid_amount)===0n))return {state:'FAILED_NO_CHARGE'};
    if(value.status!=='processed'||!Array.isArray(payments))return unresolved();
    if(payments.length!==1)return unresolved();
    const payment=object(payments[0]),paid=money(payment.paid_amount);
    if(payment.status!=='processed'||payment.status_detail!=='accredited'||typeof payment.id!=='string'
      ||!/^PAY[A-Z0-9]{15,60}$/.test(payment.id)||paid===undefined||paid<=0n||money(value.total_paid_amount)!==paid
      ||typeof value.currency!=='string'||!/^[A-Z]{3}$/.test(value.currency))return unresolved();
    return {state:'ECONOMIC_FACT',evidence:{providerScope:config.providerScope,providerPaymentId:payment.id,
      merchantReference:value.external_reference as string,amountUnits:paid,amountScale:2,currency:value.currency,
      normalizedEvidenceReference:'mp-sandbox-order:'+String(value.id)}};
  }
  return {
    async initiate(attempt){
      if(attempt.providerScope!==config.providerScope||attempt.currency!=='PEN'||attempt.amountMinor<=0n)return {state:'FAILED_NO_CHARGE'};
      await account();
      const amount=(attempt.amountMinor/100n).toString()+'.'+(attempt.amountMinor%100n).toString().padStart(2,'0');
      const online=config.returnUrl?{success_url:config.returnUrl,failure_url:config.returnUrl,pending_url:config.returnUrl}:undefined;
      const value=await request('/v1/orders',{type:'online',processing_mode:'manual',total_amount:amount,
        external_reference:attempt.merchantReference,items:[{title:'Matrícula AcademiaMedix (prueba)',quantity:1,unit_price:amount}],
        ...(online?{config:{online}}:{})},attempt.externalIdempotencyKey);
      if(!trusted(value)||value.external_reference!==attempt.merchantReference||value.currency!=='PEN'||money(value.total_amount)!==attempt.amountMinor)return {state:'INITIATION_UNKNOWN'};
      return {state:'PENDING',providerReference:value.id as string};
    },
    async checkout(attempt){const value=await find(attempt);
      if(!value||!trusted(value)||value.status!=='created'||value.currency!=='PEN'||money(value.total_amount)!==attempt.amountMinor)return;
      return sandboxCheckoutUrl(value.checkout_url??('https://www.mercadopago.com.pe/checkout/v1/redirect?order_id='+String(value.id)),String(value.id));
    },
    async recover(attempt){const value=await find(attempt);return value?observation(value):unresolved();},
    async verify(receipt){
      const id=receipt.normalizedEvidenceReference.replace(/^mp-sandbox-order:/,'');
      if(!orderId(id)||receipt.normalizedEvidenceReference!=='mp-sandbox-order:'+id)return unresolved();
      await account();const value=await request('/v1/orders/'+id);return value.id===id?observation(value):unresolved();
    },
  };
}
