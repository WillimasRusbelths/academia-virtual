import { loadEnvironment } from '../../apps/api/dist/src/infrastructure/config/environment.js';
import { createDatabase } from '../../apps/api/dist/src/infrastructure/database/database.js';
const env=loadEnvironment();
if(process.env.MP_SANDBOX_DEMO!=='1'||env.appEnv!=='development')throw new Error('Demo requerida.');
const db=createDatabase(env);
try{
  const attempts=(await db.pool.query('SELECT state,"merchantReference","providerReference" FROM "PaymentAttempt"')).rows;
  for(const a of attempts){
    const params=new URLSearchParams({external_reference:a.merchantReference,begin_date:new Date(Date.now()-86400000).toISOString(),end_date:new Date().toISOString(),limit:'2'});
    const route=a.providerReference?'/v1/orders/'+a.providerReference:'/v1/orders?'+params;
    try{
      const response=await fetch('https://api.mercadopago.com'+route,{headers:{Authorization:'Bearer '+env.mercadoPagoSandbox.accessToken},redirect:'error',signal:AbortSignal.timeout(10000)});
      const body=await response.json();
      const values=a.providerReference?[body]:Array.isArray(body.data)?body.data:[];
      const safeCode=v=>typeof v==='string'&&/^[A-Za-z0-9_.-]{1,100}$/.test(v)?v:undefined;
      console.log(JSON.stringify({localState:a.state,providerStatus:response.status,errorCode:safeCode(body.error??body.code),
        matches:values.length,orders:values.map(v=>({sandbox:typeof v.id==='string'&&v.id.startsWith('ORDTST'),type:v.type,
          processingMode:v.processing_mode,state:v.status,currency:v.currency,total:v.total_amount,totalPaid:v.total_paid_amount,
          payments:Array.isArray(v.transactions?.payments)?v.transactions.payments.map(p=>({idType:typeof p.id,
            ordersPaymentId:typeof p.id==='string'&&/^PAY[A-Z0-9]{15,60}$/.test(p.id),state:p.status,detail:p.status_detail,
            paid:p.paid_amount,amount:p.amount})):null,
          sellerMatches:String(v.user_id)===env.mercadoPagoSandbox.sellerId,referenceMatches:v.external_reference===a.merchantReference,
          checkoutHost:typeof v.checkout_url==='string'?new URL(v.checkout_url).hostname:null,
          checkoutPath:typeof v.checkout_url==='string'?new URL(v.checkout_url).pathname:null,
          checkoutKeys:typeof v.checkout_url==='string'?[...new URL(v.checkout_url).searchParams.keys()]:[],
          checkoutOrderMatches:typeof v.checkout_url==='string'?new URL(v.checkout_url).searchParams.get('order_id')===v.id:false}))}));
    }catch{console.log(JSON.stringify({localState:a.state,networkAvailable:false}));}
  }
}finally{await db.close();}
