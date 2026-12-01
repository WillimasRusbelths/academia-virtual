import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import path from 'node:path';

export interface MercadoPagoSandboxConfiguration {
  readonly accessToken:string;readonly sellerId:string;readonly providerScope:string;
  readonly returnUrl?:string;
  readonly webhookSecret?:string;
}
export function loadMercadoPagoSandbox(mode:string,input:NodeJS.ProcessEnv,root:string):MercadoPagoSandboxConfiguration|undefined {
  let local:NodeJS.ProcessEnv={};
  const filename=path.join(root,'.env.mercadopago.local');
  if(mode==='development'&&existsSync(filename))local=parseEnv(readFileSync(filename,'utf8'));
  const token=input.MP_SANDBOX_ACCESS_TOKEN??local.MP_SANDBOX_ACCESS_TOKEN;
  if(!token)return;
  const fail=():never=>{throw new Error('Configuración sandbox de Mercado Pago inválida. Valores omitidos.');};
  if(!['development','demo'].includes(mode)||!/^[A-Za-z0-9_-]{20,500}$/.test(token))return fail();
  const sellerId=input.MP_SANDBOX_SELLER_ID??local.MP_SANDBOX_SELLER_ID;
  if(!sellerId||!/^\d{1,24}$/.test(sellerId))return fail();
  const returnUrl=input.MP_SANDBOX_RETURN_URL??local.MP_SANDBOX_RETURN_URL;
  const webhookSecret=input.MP_SANDBOX_WEBHOOK_SECRET??local.MP_SANDBOX_WEBHOOK_SECRET;
  if(webhookSecret&&!/^[A-Za-z0-9_-]{16,256}$/.test(webhookSecret))return fail();
  if(returnUrl){
    let parsed:URL;try{parsed=new URL(returnUrl);}catch{return fail();}
    if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.hash||parsed.search)return fail();
  }
  return Object.freeze({accessToken:token,sellerId,providerScope:'mercadopago:orders:sandbox:'+sellerId,
    ...(returnUrl?{returnUrl}:{}),...(webhookSecret?{webhookSecret}:{})});
}
