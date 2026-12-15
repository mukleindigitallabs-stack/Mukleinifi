import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { PaymentsService, type InitiatePaymentDto } from './payments.service.ts';

@Controller('v1/payments')
export class PaymentsController {
  constructor(@Inject(PaymentsService) private readonly paymentsService: PaymentsService) {}

  @Get('gateway-status')
  gatewayStatus() {
    return this.paymentsService.getGatewayCapabilities();
  }

  @Post('initiate')
  async initiate(@Body() body: InitiatePaymentDto) {
    if (!body?.phone?.trim() || !body?.packageId?.trim() || !Number.isFinite(Number(body?.amountUgx)) || Number(body.amountUgx) <= 0) {
      throw new BadRequestException('Missing required payment fields.');
    }
    if (
      body.method !== 'MTN Mobile Money' &&
      body.method !== 'Airtel Money' &&
      body.method !== 'Mobile Money'
    ) {
      throw new BadRequestException('Choose MTN Mobile Money, Airtel Money, or Mobile Money.');
    }
    return this.paymentsService.initiateMobileMoney(body);
  }

  @Get('status/:reference')
  async status(@Param('reference') reference: string, @Query('externalId') externalId?: string) {
    if (!reference?.trim()) {
      throw new BadRequestException('Payment reference is required.');
    }
    return this.paymentsService.getCollectionStatus(reference, externalId);
  }

  @Post('webhook/:provider')
  async webhook(
    @Param('provider') provider: string,
    @Req() req: Request & { rawBody?: Buffer },
    @Headers() headers: Record<string, string | string[] | undefined>,
    @Body() body: Record<string, unknown>,
  ) {
    return this.paymentsService.handleWebhook(provider, req.rawBody, headers, body || {});
  }
}
