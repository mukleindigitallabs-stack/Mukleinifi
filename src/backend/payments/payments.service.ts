import { Inject, Injectable } from '@nestjs/common';
import { JobQueueService } from '../worker/job-queue.service.ts';

export interface InitiatePaymentDto {
  method?: string;
  phone: string;
  amountUgx: number;
  packageId: string;
}

@Injectable()
export class PaymentsService {
  constructor(@Inject(JobQueueService) private readonly jobQueue: JobQueueService) {}

  async initiateMobileMoney(body: InitiatePaymentDto) {
    const prefix = body.method === 'Airtel Money' ? 'AIRTEL-UG' : 'MOMO-UG';
    const reference = `${prefix}-${Math.floor(1000000 + Math.random() * 9000000)}`;

    const job = await this.jobQueue.enqueue('payment-verify', 'verify-mobile-money', {
      reference,
      method: body.method || 'MTN Mobile Money',
      amountUgx: Number(body.amountUgx),
    });

    return {
      ok: true,
      reference,
      jobId: job.id,
      status: 'Confirmed',
      amountUgx: Number(body.amountUgx),
      verifiedAt: new Date().toISOString(),
    };
  }
}
