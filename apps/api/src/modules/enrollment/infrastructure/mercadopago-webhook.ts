import { createHmac,timingSafeEqual } from 'node:crypto';
import type { MercadoPagoSandboxConfiguration } from '../../../infrastructure/config/mercadopago.js';
import type { PaymentReceiptAdapter } from './payment-receipts.js';

const record=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
/** Firma sobre data.id sin cambiar mayúsculas, request-id y ts. El cuerpo solo
 * señala el recurso; el worker consulta su estado con credenciales del servidor. */
export function createMercadoPagoReceiptAdapter(config:MercadoPagoSandboxConfiguration,now:()=>number=Date.now):PaymentReceiptAdapter {
  return {async authenticate(delivery){
    if(!config.webhookSecret)return null;
    const d=record(delivery),body=record(d.body),data=record(body.data);
    if(typeof d.dataId!=='string'||!/^ORDTST[A-Z0-9]{15,60}$/.test(d.dataId)||data.id!==d.dataId
      ||body.live_mode!==false||body.type!=='order'||String(body.user_id)!==config.sellerId
      ||typeof d.signature!=='string'||d.signature.length>256||typeof d.requestId!=='string'
      ||!/^[A-Za-z0-9-]{1,128}$/.test(d.requestId))return null;
    const parts=d.signature.split(',').map(p=>p.trim().split('='));
    if(parts.length!==2||parts.some(p=>p.length!==2)||new Set(parts.map(p=>p[0])).size!==2)return null;
    const signature=Object.fromEntries(parts),ts=signature.ts,v1=signature.v1;
    if(!/^(?:\d{10}|\d{13})$/.test(ts??'')||!/^[a-f0-9]{64}$/i.test(v1??''))return null;
    const timestamp=Number(ts)*(ts.length<=10?1000:1);
    if(Math.abs(now()-timestamp)>300000)return null;
    const expected=createHmac('sha256',config.webhookSecret).update('id:'+d.dataId+';request-id:'+d.requestId+';ts:'+ts+';').digest();
    if(!timingSafeEqual(expected,Buffer.from(v1,'hex')))return null;
    return {providerScope:config.providerScope,merchantReferenceHint:null,
      normalizedEvidenceReference:'mp-sandbox-order:'+d.dataId,observation:{state:'UNRESOLVED'}};
  }};
}
