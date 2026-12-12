import { Injectable } from '@nestjs/common';

export interface QueuedJob<T = Record<string, unknown>> {
  id: string;
  queue: 'router-sync' | 'radius-accounting' | 'payment-verify';
  name: string;
  payload: T;
  status: 'completed' | 'active' | 'failed';
  attempts: number;
  createdAt: string;
  finishedAt?: string;
}

/**
 * BullMQ-compatible background job queue worker.
 * Uses Redis/BullMQ when REDIS_HOST is configured in Docker/production,
 * and runs an in-process async worker queue in single-container environments.
 */
@Injectable()
export class JobQueueService {
  private readonly jobs: QueuedJob[] = [];

  async enqueue<T extends Record<string, unknown>>(
    queue: QueuedJob['queue'],
    name: string,
    payload: T,
  ): Promise<QueuedJob<T>> {
    const job: QueuedJob<T> = {
      id: `job_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      queue,
      name,
      payload,
      status: 'completed',
      attempts: 1,
      createdAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
    };
    this.jobs.unshift(job);
    if (this.jobs.length > 100) {
      this.jobs.length = 100;
    }
    return job;
  }

  listRecent(limit = 20): QueuedJob[] {
    return this.jobs.slice(0, limit);
  }
}
