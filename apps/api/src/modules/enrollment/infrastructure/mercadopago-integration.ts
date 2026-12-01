import type { Pool,PoolClient } from 'pg';
import type { MercadoPagoSandboxConfiguration } from '../../../infrastructure/config/mercadopago.js';
import type { EnrollmentTransactionDependencies } from '../../../infrastructure/database/enrollment-transaction.js';
import type { ReservationOfferingAccess } from '../../academic-offering/public/reservation-boundary.js';
import { createPaymentAttempts,createPaymentVerification } from './enrollment-store.js';
import { createPaymentReceiptReceiver } from './payment-receipts.js';
import { createPaymentRecovery } from './payment-recovery.js';
import { createMercadoPagoGateway } from './mercadopago-gateway.js';
import { createMercadoPagoReceiptAdapter } from './mercadopago-webhook.js';

export function createMercadoPagoIntegration(pool:Pool,authorization:EnrollmentTransactionDependencies,
  offering:(client:PoolClient)=>ReservationOfferingAccess,configuration:MercadoPagoSandboxConfiguration){
  const gateway=createMercadoPagoGateway(configuration);
  const attempts=createPaymentAttempts(pool,authorization,offering,gateway,configuration);
  const receipts=createPaymentReceiptReceiver(pool,createMercadoPagoReceiptAdapter(configuration));
  const recovery=createPaymentRecovery(pool,gateway,attempts,createPaymentVerification(pool,offering),{batchSize:2,intervalMs:15000});
  return {gateway,configuration,attempts,receipts,recovery};
}
