import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { verifyFirebaseBearerToken } from './firebase-auth.util.ts';
import { PaymentsService, type InitiateWithdrawalDto } from './payments.service.ts';

@Controller('v1/withdrawals')
export class WithdrawalsController {
  constructor(@Inject(PaymentsService) private readonly paymentsService: PaymentsService) {}

  @Post('initiate')
  async initiate(
    @Headers('authorization') authorization: string | undefined,
    @Body() body: InitiateWithdrawalDto,
  ) {
    const caller = await verifyFirebaseBearerToken(authorization);
    return this.paymentsService.initiateWithdrawal(caller.uid, body);
  }

  @Get('status/:reference')
  async status(
    @Headers('authorization') authorization: string | undefined,
    @Param('reference') reference: string,
    @Query('externalId') externalId?: string,
  ) {
    const caller = await verifyFirebaseBearerToken(authorization);
    return this.paymentsService.getWithdrawalStatus(caller.uid, reference, externalId);
  }
}
