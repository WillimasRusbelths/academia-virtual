import { expect,test } from 'vitest';
import { loadMercadoPagoSandbox } from './mercadopago.js';

const input={MP_SANDBOX_ACCESS_TOKEN:'synthetic-sandbox-token-0123456789',MP_SANDBOX_SELLER_ID:'12345'};
test('sandbox exige configuración explícita y permanece bloqueado en producción y test',()=>{
  expect(loadMercadoPagoSandbox('test',{},'/nonexistent')).toBeUndefined();
  for(const mode of ['test','production'])expect(()=>loadMercadoPagoSandbox(mode,input,'/nonexistent')).toThrow('Valores omitidos');
  expect(loadMercadoPagoSandbox('development',input,'/nonexistent')).toMatchObject({providerScope:'mercadopago:orders:sandbox:12345'});
});
test('sandbox rechaza vendedor y retorno inválidos sin exponer secretos',()=>{
  for(const override of [{MP_SANDBOX_SELLER_ID:'bad'},{MP_SANDBOX_RETURN_URL:'http://example.test'},
    {MP_SANDBOX_RETURN_URL:'https://example.test/?token=secret'},{MP_SANDBOX_WEBHOOK_SECRET:'short'}]){
    expect(()=>loadMercadoPagoSandbox('development',{...input,...override},'/nonexistent')).toThrow('Valores omitidos');
  }
});
