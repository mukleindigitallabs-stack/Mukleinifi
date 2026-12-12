import { BadRequestException, Body, Controller, Inject, Post } from '@nestjs/common';
import { PaymentsService, type InitiatePaymentDto } from './payments.service.ts';

@Controller('v1/payments')
export class PaymentsController {
  constructor(@Inject(PaymentsService) private readonly paymentsService: PaymentsService) {}

  @Post('initiate')
  async initiate(@Body() body: InitiatePaymentDto) {
    if (!body?.phone || !body?.amountUgx || !body?.packageId) {
      throw new BadRequestException('Missing required payment fields.');
    }
    return this.paymentsService.initiateMobileMoney(body);
  }
}
