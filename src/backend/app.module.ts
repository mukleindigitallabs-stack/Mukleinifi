import { Module } from '@nestjs/common';
import { AuthController } from './auth/auth.controller.ts';
import { AuthService } from './auth/auth.service.ts';
import { HealthController } from './health.controller.ts';
import { PaymentsController } from './payments/payments.controller.ts';
import { PaymentsService } from './payments/payments.service.ts';
import { PgPaymentLedgerService } from './payments/pg-payment-ledger.service.ts';
import { WithdrawalsController } from './payments/withdrawals.controller.ts';
import { RadiusService } from './radius/radius.service.ts';
import { RoutersController } from './routers/routers.controller.ts';
import { RoutersService } from './routers/routers.service.ts';
import { V1CoreController } from './v1/v1-core.controller.ts';
import { V1NetworkPaymentsController } from './v1/v1-network-payments.controller.ts';
import { JobQueueService } from './worker/job-queue.service.ts';

@Module({
  controllers: [
    HealthController,
    AuthController,
    V1CoreController,
    V1NetworkPaymentsController,
    RoutersController,
    PaymentsController,
    WithdrawalsController,
  ],
  providers: [
    AuthService,
    RadiusService,
    JobQueueService,
    PgPaymentLedgerService,
    RoutersService,
    PaymentsService,
  ],
})
export class AppModule {}
