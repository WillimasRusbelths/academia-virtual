import { Body,Controller,Headers,HttpCode,Inject,Post,Query,Req,SetMetadata } from '@nestjs/common';
import { ACCESS_POLICY } from '../../../authorization/public/session.js';
import { PAYMENT_WEBHOOK } from '../../application/payment-webhook.js';
import type { PaymentWebhook } from '../../application/payment-webhook.js';
import type { HttpRequest } from '../../../../http/error.filter.js';
import { TransportFailure } from '../../../../http/error.filter.js';

@Controller('api/v1/enrollment/mercadopago')
@SetMetadata(ACCESS_POLICY,'public')
export class MercadoPagoController {
  constructor(@Inject(PAYMENT_WEBHOOK) private readonly webhook:PaymentWebhook){}
  @Post('webhook')
  @HttpCode(200)
  async receive(@Req() request:HttpRequest,@Headers('x-signature') signature:unknown,
    @Headers('x-request-id') requestId:unknown,@Query('data.id') dataId:unknown,@Body() body:unknown){
    const result=await this.webhook.receive({signature,requestId,dataId,body},request.requestId!);
    if(result.state!=='ACCEPTED')throw new TransportFailure(401,'AUTH_REQUIRED');
    return {data:{state:'ACCEPTED'}};
  }
}
