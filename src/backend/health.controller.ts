import { Controller, Get, Inject, Req } from '@nestjs/common';
import type { Request } from 'express';
import { isPostgresConfigured } from '../db/index.ts';
import { AuthService } from './auth/auth.service.ts';
import { JobQueueService } from './worker/job-queue.service.ts';

@Controller()
export class HealthController {
  constructor(
    @Inject(JobQueueService) private readonly jobQueue: JobQueueService,
    @Inject(AuthService) private readonly authService: AuthService,
  ) {}

  @Get('api/health')
  getHealth() {
    return {
      ok: true,
      service: 'mukleinifi-nestjs-api',
      version: 'v1',
      postgresConfigured: isPostgresConfigured(),
      redisRequired: false,
      queuedJobsRecent: 0,
    };
  }

  @Get('api/v1/jobs')
  async getJobs(@Req() req: Request) {
    const ctx = await this.authService.requireAuth(req);
    return {
      ok: true,
      jobs: await this.jobQueue.listRecent(20, ctx.role === 'SuperAdmin' ? undefined : ctx.tenantId ?? undefined),
    };
  }
}
