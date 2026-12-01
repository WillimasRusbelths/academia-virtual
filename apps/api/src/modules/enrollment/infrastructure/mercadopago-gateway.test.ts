import { createHmac } from 'node:crypto';
import { expect,test,vi } from 'vitest';
import { createMercadoPagoGateway,sandboxCheckoutUrl } from './mercadopago-gateway.js';
import { createMercadoPagoReceiptAdapter } from './mercadopago-webhook.js';
import type { GatewayAttempt } from '../public/payments.js';

const config={sellerId:'1234',accessToken:'sandbox-private-canary-not-a-real-key',providerScope:'mercadopago:orders:sandbox:1234',webhookSecret:'sandbox-signature-canary'};
const id='ORDTST01KS5AJ6HTK2HRQ3XJ3C2JCKP9';
const attempt:GatewayAttempt={attemptId:'11111111-1111-4111-8111-111111111111',merchantReference:'22222222-2222-4222-8222-222222222222',
  externalIdempotencyKey:'33333333-3333-4333-8333-333333333333',providerScope:config.providerScope,amountMinor:12500n,currency:'PEN'};
const order=()=>({id,user_id:'1234',currency:'PEN',type:'online',processing_mode:'manual',external_reference:attempt.merchantReference,
  status:'created',total_amount:'125.00',total_paid_amount:'0.00'});
function transport(orderResult:Record<string,unknown>=order(),user:Record<string,unknown>={id:1234,site_id:'MPE',tags:['test_user']}){
  return vi.fn<typeof fetch>(async input=>Response.json(String(input).endsWith('/users/me')?user:orderResult));
}
test('sandbox valida cuenta antes de crear, conserva soles exactos y clave estable',async()=>{
  const send=transport(),gateway=createMercadoPagoGateway(config,send);
  expect(await gateway.initiate(attempt)).toEqual({state:'PENDING',providerReference:id});
  const [url,request]=send.mock.calls[1];expect(url).toBe('https://api.mercadopago.com/v1/orders');
  expect(request?.redirect).toBe('error');expect(request?.headers).toMatchObject({'X-Idempotency-Key':attempt.externalIdempotencyKey});
  expect(JSON.parse(String(request?.body))).toMatchObject({total_amount:'125.00',external_reference:attempt.merchantReference,
    items:[{quantity:1,unit_price:'125.00'}]});
});
test('cuenta real o fuera de Perú bloquea POST incluso si el token parece de prueba',async()=>{
  for(const user of [{id:1234,site_id:'MPE',tags:[]},{id:1234,site_id:'MLA',tags:['test_user']},{id:999,site_id:'MPE',tags:['test_user']}]){
    const send=transport(order(),user);await expect(createMercadoPagoGateway(config,send).initiate(attempt)).rejects.toThrow();
    expect(send.mock.calls).toHaveLength(1);
  }
});
test('replay checkout usa GET del mismo recurso, no vuelve a crear ni acepta URL ajena',async()=>{
  const send=transport(),gateway=createMercadoPagoGateway(config,send);
  expect(await gateway.checkout!({...attempt,providerReference:id})).toBe('https://www.mercadopago.com.pe/checkout/v1/redirect?order_id='+id);
  expect(send.mock.calls.every(([,r])=>r?.method==='GET')).toBe(true);
  const withPref='https://www.mercadopago.com.pe/checkout/v1/redirect?order_id='+id+'&pref_id=1234-synthetic-preference';
  expect(sandboxCheckoutUrl(withPref,id)).toBe(withPref);
  expect(sandboxCheckoutUrl(withPref+'&pref_id=duplicate',id)).toBeUndefined();
  for(const url of ['https://evil.example/checkout','javascript:alert(1)',
    'https://www.mercadopago.com.pe/checkout/v1/redirect?order_id='+id+'&order_id=ORDREAL'])expect(sandboxCheckoutUrl(url)).toBeUndefined();
});
test('evidencia económica solo tras consulta auténtica y acreditación, sin confiar en el retorno',async()=>{
  const paid={...order(),status:'processed',total_paid_amount:'125.00',transactions:{payments:[{id:'PAY01M4V4XX5CXZ6KF1P3DEMX83VY',status:'processed',status_detail:'accredited',paid_amount:'125.00'}]}};
  const gateway=createMercadoPagoGateway(config,transport(paid));
  expect(await gateway.recover({...attempt,providerReference:id})).toMatchObject({state:'ECONOMIC_FACT',evidence:{amountUnits:12500n,amountScale:2,currency:'PEN',merchantReference:attempt.merchantReference}});
  expect(await gateway.verify({receiptId:attempt.attemptId,normalizedEvidenceReference:'mp-sandbox-order:'+id})).toMatchObject({state:'ECONOMIC_FACT'});
  for(const invalid of [{...paid,live_mode:true},{...paid,id:'ORDREAL'}, {...paid,user_id:'999'},
    {...paid,transactions:{...paid.transactions,refunds:[{id:'refund'}]}}, {...paid,transactions:{payments:[{...paid.transactions.payments[0],status:'pending'}]}}]){
    expect(await createMercadoPagoGateway(config,transport(invalid)).verify({receiptId:attempt.attemptId,normalizedEvidenceReference:'mp-sandbox-order:'+id})).toEqual({state:'UNRESOLVED'});
  }
});
test('timeout o búsqueda sin coincidencias conserva incertidumbre y no reenvía iniciación',async()=>{
  const send=transport({data:[]});expect(await createMercadoPagoGateway(config,send).recover(attempt)).toEqual({state:'UNRESOLVED'});
  expect(send.mock.calls.every(([,r])=>r?.method==='GET')).toBe(true);
  const missing=vi.fn<typeof fetch>(async()=>new Response('{}',{status:404}));
  await expect(createMercadoPagoGateway(config,missing).recover(attempt)).rejects.toThrow();
});
test('fallo terminal sin importe recibido permite rechazo; pendiente no prueba ausencia de pago',async()=>{
  const failed={...order(),status:'failed',transactions:{payments:[{status:'failed',paid_amount:'0.00'}]}};
  expect(await createMercadoPagoGateway(config,transport(failed)).recover({...attempt,providerReference:id})).toEqual({state:'FAILED_NO_CHARGE'});
  expect(await createMercadoPagoGateway(config,transport(order())).recover({...attempt,providerReference:id})).toEqual({state:'UNRESOLVED'});
});
test('webhook valida firma, caja original del ID, fecha, vendedor y entorno; no copia cuerpo',async()=>{
  const now=1806530400000,ts=String(now),requestId='request-123';
  const signature='ts='+ts+',v1='+createHmac('sha256',config.webhookSecret).update('id:'+id+';request-id:'+requestId+';ts:'+ts+';').digest('hex');
  const delivery={signature,requestId,dataId:id,body:{type:'order',live_mode:false,user_id:1234,data:{id},private_canary:'DO_NOT_PERSIST'}};
  const adapter=createMercadoPagoReceiptAdapter(config,()=>now);
  const receipt=await adapter.authenticate(delivery);
  expect(receipt).toMatchObject({observation:{state:'UNRESOLVED'},normalizedEvidenceReference:'mp-sandbox-order:'+id});
  expect(JSON.stringify(receipt)).not.toContain('DO_NOT_PERSIST');
  for(const invalid of [{...delivery,signature:'ts='+ts+',v1='+'0'.repeat(64)}, {...delivery,requestId:'changed'},
    {...delivery,body:{...delivery.body,live_mode:true}},{...delivery,body:{...delivery.body,user_id:999}},
    {...delivery,dataId:id.toLowerCase()},{...delivery,signature:signature+',v1='+'0'.repeat(64)}])expect(await adapter.authenticate(invalid)).toBeNull();
  expect(await createMercadoPagoReceiptAdapter(config,()=>now+300001).authenticate(delivery)).toBeNull();
});
