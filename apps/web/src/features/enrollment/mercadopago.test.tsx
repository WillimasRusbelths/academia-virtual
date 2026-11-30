import { renderToStaticMarkup } from 'react-dom/server';
import { expect,test,vi } from 'vitest';
import { paymentAttempt,orderView as parseOrder } from './api';
import { PaymentPanel,createPaymentController } from './order-page';
import { order } from './test-contract';

const id='11111111-1111-4111-8111-111111111111';
const url='https://www.mercadopago.com.pe/checkout/v1/redirect?order_id=ORDTST01KS5AJ6HTK2HRQ3XJ3C2JCKP9';
test('acepta enlace sandbox cerrado y bloquea destino ajeno, URL real y parámetros duplicados',()=>{
  expect(paymentAttempt({id,state:'PENDING',checkoutUrl:url})).toMatchObject({checkoutUrl:url});
  expect(paymentAttempt({id,state:'PENDING',checkoutUrl:url+'&pref_id=1234-synthetic'})).toHaveProperty('checkoutUrl');
  for(const checkoutUrl of ['javascript:alert(1)','https://evil.example/pay',url.replace('ORDTST','ORD'),url+'&order_id=another',url+'&pref_id=one&pref_id=two'])
    expect(()=>paymentAttempt({id,state:'PENDING',checkoutUrl})).toThrow();
  expect(()=>paymentAttempt({id,state:'APPLIED',checkoutUrl:url})).toThrow();
});
test('checkout aparece como acción externa de prueba y nunca como matrícula confirmada',()=>{
  const html=renderToStaticMarkup(<PaymentPanel state={{status:'PENDING',order,checkoutUrl:url}}/>);
  expect(html).toContain('href="'+url+'"');expect(html).toContain('rel="noopener noreferrer"');
  expect(html).not.toContain('Pago aplicado. Consulta tus matrículas.');
});
test('recuperar enlace conserva intención en memoria y no inventa pago aprobado',async()=>{
  const api={initiatePayment:vi.fn().mockResolvedValue({id,state:'PENDING',checkoutUrl:url}),order:vi.fn()};
  const next=vi.fn(()=>id),flow=createPaymentController(api,{initiationId:next,order:parseOrder({...order,paymentAllowed:false,paymentState:'PENDING'})});
  await flow.resume();await flow.resume();
  expect(next).toHaveBeenCalledTimes(1);expect(api.initiatePayment.mock.calls.map(c=>c[1])).toEqual([id,id]);
  expect(flow.snapshot()).toMatchObject({status:'PENDING',checkoutUrl:url});flow.logout();
  expect(flow.snapshot()).not.toHaveProperty('checkoutUrl');
});
