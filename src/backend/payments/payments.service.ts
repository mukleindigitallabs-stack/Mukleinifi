import { Injectable } from '@nestjs/common';

export interface InitiatePaymentDto {
  method?: string;
  phone: string;
  amountUgx: number;
  packageId: string;
}

@Injectable()
export class PaymentsService {
  async initiateMobileMoney(body: InitiatePaymentDto) {
    const prefix = body.method === 'Airtel Money' ? 'AIRTEL-UG' : 'MOMO-UG';
    const reference = `${prefix}-${Math.floor(1000000 + Math.random() * 9000000)}`;

    return {
      ok: true,
      reference,
      status: 'Pending',
      amountUgx: Number(body.amountUgx),
      message: 'Mobile-money provider integration is not configured. Operator verification is required.',
    };
  }
}
