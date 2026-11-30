export const PAYMENT_WEBHOOK='ENROLLMENT_PAYMENT_WEBHOOK';
export interface PaymentWebhook {
  receive(delivery:unknown,requestId:string):Promise<{state:'ACCEPTED'|'REJECTED';receiptId?:string}>;
}
