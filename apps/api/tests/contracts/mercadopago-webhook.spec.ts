import 'reflect-metadata';
import { createHmac } from 'node:crypto';
import { expect,test } from 'vitest';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AddressInfo } from 'node:net';
import { MercadoPagoController } from '../../src/modules/enrollment/entrypoints/http/mercadopago.controller.js';
import { PAYMENT_WEBHOOK } from '../../src/modules/enrollment/application/payment-webhook.js';
import { createMercadoPagoReceiptAdapter } from '../../src/modules/enrollment/infrastructure/mercadopago-webhook.js';
import { configureTransport } from '../../src/http/transport.js';

test('webhook exige firma y limita la excepción CSRF a su ruta exacta',async()=>{
  const config={accessToken:'synthetic',sellerId:'12345',providerScope:'test-scope',webhookSecret:'synthetic-webhook-secret'};
  const adapter=createMercadoPagoReceiptAdapter(config)!;
  const module=await Test.createTestingModule({controllers:[MercadoPagoController],providers:[{provide:PAYMENT_WEBHOOK,
    useValue:{receive:async(delivery:unknown)=>({state:await adapter.authenticate(delivery)?'ACCEPTED':'REJECTED'})}}]}).compile();
  const app=module.createNestApplication<NestExpressApplication>({logger:false,bodyParser:false});
  configureTransport(app,{appOrigin:'http://localhost:5175',trustedProxy:false,mercadoPagoSandbox:config},{record(){}});
  await app.listen(0,'127.0.0.1');
  const base='http://127.0.0.1:'+(app.getHttpServer().address() as AddressInfo).port;
  const id='ORDTST01KS5AJ6HTK2HRQ3XJ3C2JCKP9',ts=String(Date.now()),requestId='synthetic-request';
  const signature=createHmac('sha256',config.webhookSecret).update(`id:${id};request-id:${requestId};ts:${ts};`).digest('hex');
  const body=JSON.stringify({type:'order',live_mode:false,user_id:12345,data:{id}});
  const url=base+'/api/v1/enrollment/mercadopago/webhook?data.id='+id;
  try{
    const headers={'Content-Type':'application/json','x-request-id':requestId,'x-signature':`ts=${ts},v1=${signature}`};
    const valid=await fetch(url,{method:'POST',headers,body});
    expect(valid.status).toBe(200);expect(await valid.json()).toEqual({data:{state:'ACCEPTED'}});
    expect((await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body})).status).toBe(401);
    expect((await fetch(base+'/api/v1/enrollment/orders',{method:'POST',headers,body})).status).toBe(403);
    expect((await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'text/plain'},body})).status).toBe(415);
    expect((await fetch(url,{method:'POST',headers,body:JSON.stringify({large:'x'.repeat(17000)})})).status).toBe(413);
  }finally{app.getHttpServer().closeAllConnections();await app.close();}
});
