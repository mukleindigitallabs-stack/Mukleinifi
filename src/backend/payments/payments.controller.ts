import { BadRequestException, Body, Controller, Inject, Post } from '@nestjs/common';
import { PaymentsService, type InitiatePaymentDto } from './payments.service.ts';

@Controller('v1/payments')
export class PaymentsController {
  constructor(@Inject(PaymentsService) private readonly paymentsService: PaymentsService) {}

  @Post('initiate')
  async initiate(@Body() body: InitiatePaymentDto) {
    if (!body?.phone?.trim() || !body?.packageId?.trim() || !Number.isFinite(Number(body?.amountUgx)) || Number(body.amountUgx) <= 0) {
      throw new BadRequestException('Missing required payment fields.');
    }
    if (body.method !== 'MTN Mobile Money' && body.method !== 'Airtel Money') {
      throw new BadRequestException('Choose MTN Mobile Money or Airtel Money.');
    }
    return this.paymentsService.initiateMobileMoney(body);
  }
}
