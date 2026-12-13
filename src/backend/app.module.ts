import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.ts';
import { PaymentsController } from './payments/payments.controller.ts';
import { PaymentsService } from './payments/payments.service.ts';
import { WithdrawalsController } from './payments/withdrawals.controller.ts';
import { RoutersController } from './routers/routers.controller.ts';
import { RoutersService } from './routers/routers.service.ts';
import { JobQueueService } from './worker/job-queue.service.ts';

@Module({
  controllers: [HealthController, RoutersController, PaymentsController, WithdrawalsController],
  providers: [JobQueueService, RoutersService, PaymentsService],
})
export class AppModule {}

