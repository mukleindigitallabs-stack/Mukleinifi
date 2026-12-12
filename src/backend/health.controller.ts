import { Controller, Get, Inject } from '@nestjs/common';
import { JobQueueService } from './worker/job-queue.service.ts';

@Controller()
export class HealthController {
  constructor(@Inject(JobQueueService) private readonly jobQueue: JobQueueService) {}

  @Get('api/health')
  getHealth() {
    return {
      ok: true,
      service: 'mukleinifi-nestjs-api',
      version: 'v1',
      queuedJobsRecent: this.jobQueue.listRecent(5).length,
    };
  }

  @Get('v1/jobs')
  getJobs() {
    return {
      ok: true,
      jobs: this.jobQueue.listRecent(20),
    };
  }
}
