import { Inject, Injectable } from '@nestjs/common';
import net from 'node:net';
import { JobQueueService } from '../worker/job-queue.service.ts';

export interface RouterTestDto {
  host: string;
  apiPort?: number;
  isTestSimulator?: boolean;
  identity?: string;
  rosVersion?: string;
  boardName?: string;
  uptime?: string;
  forceOnline?: boolean;
}

@Injectable()
export class RoutersService {
  constructor(@Inject(JobQueueService) private readonly jobQueue: JobQueueService) {}

  private isPrivateOrDemoHost(host: string): boolean {
    const h = host.trim().toLowerCase();
    const octets = h.split('.').map(Number);
    const isPrivateIpv4 = octets.length === 4
      && octets.every((octet) => Number.isInteger(octet) && octet >= 0 && octet <= 255)
      && (octets[0] === 10
        || (octets[0] === 192 && octets[1] === 168)
        || (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31));
    return (
      isPrivateIpv4 ||
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h.startsWith('fc') ||
      h.startsWith('fd') ||
      h.endsWith('.local')
    );
  }

  private tcpProbe(
    host: string,
    port: number,
    timeoutMs = 2400,
  ): Promise<{ reachable: boolean; latencyMs: number; error?: string }> {
    return new Promise((resolve) => {
      const start = Date.now();
      const socket = new net.Socket();
      let settled = false;

      const finish = (reachable: boolean, error?: string) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        resolve({ reachable, latencyMs: Date.now() - start, error });
      };

      socket.setTimeout(timeoutMs);
      socket.once('connect', () => finish(true));
      socket.once('timeout', () => finish(false, `Timed out after ${timeoutMs}ms connecting to ${host}:${port}`));
      socket.once('error', (err) => finish(false, err.message));

      try {
        socket.connect(port, host);
      } catch (err) {
        finish(false, err instanceof Error ? err.message : 'Socket error');
      }
    });
  }

  async testRouterConnectivity(routerId: string, body: RouterTestDto) {
    const port = Number(body.apiPort) || 8728;
    const identity = body.identity || 'MikroTik-Router';

    if (body.isTestSimulator && this.isPrivateOrDemoHost(body.host)) {
      const simulatedFail = body.host === '10.24.18.5' && body.forceOnline !== true;
      if (simulatedFail) {
        return {
          ok: false,
          routerId,
          status: 'Offline',
          latencyMs: 2400,
          error: `API timeout on ${body.host}:${port} (WireGuard peer unreachable)`,
          simulated: true,
          checkedAt: new Date().toISOString(),
        };
      }

      return {
        ok: true,
        routerId,
        status: 'Online',
        latencyMs: Math.floor(8 + Math.random() * 14),
        identity,
        rosVersion: body.rosVersion || '7.16.2 (stable)',
        boardName: body.boardName || 'RB4011iGS+5HacQ2HnD',
        cpuLoad: Math.floor(8 + Math.random() * 18),
        memoryPct: Math.floor(24 + Math.random() * 16),
        uptime: body.uptime || '24d 11h 45m',
        simulated: true,
        checkedAt: new Date().toISOString(),
      };
    }

    const probe = await this.tcpProbe(body.host, port);
    if (!probe.reachable) {
      return {
        ok: false,
        routerId,
        status: 'Offline',
        latencyMs: probe.latencyMs,
        error: probe.error || `Unable to reach ${body.host}:${port}`,
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      ok: true,
      routerId,
      status: 'Online',
      latencyMs: probe.latencyMs,
      identity: 'Not authenticated',
      rosVersion: 'Not queried',
      boardName: 'TCP port reachable',
      cpuLoad: 0,
      memoryPct: 0,
      uptime: 'Not reported',
      simulated: false,
      checkedAt: new Date().toISOString(),
    };
  }

  async syncVouchers(routerId: string, voucherCodes: string[], host: string, isTestSimulator = false) {
    if (!isTestSimulator || !this.isPrivateOrDemoHost(host)) {
      return {
        ok: false,
        routerId,
        syncedCount: 0,
        message: 'Live RouterOS voucher writes are unavailable until router API authentication is configured.',
      };
    }

    const count = voucherCodes.length;
    const job = await this.jobQueue.enqueue('router-sync', 'sync-mikrotik-vouchers', {
      routerId,
      count,
    });

    return {
      ok: true,
      routerId,
      jobId: job.id,
      syncedCount: count,
      syncedAt: new Date().toISOString(),
      message: `Synchronized ${count} voucher credentials to /ip/hotspot/user`,
    };
  }
}
