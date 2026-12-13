import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import net from 'node:net';
import { JobQueueService } from '../worker/job-queue.service.ts';

export interface RouterBootstrapDto {
  routerId: string;
  tenantId: string;
  ownerUid: string;
  token: string;
  projectId: string;
  databaseId: string;
}

export interface RouterTestDto {
  host: string;
  apiPort?: number;
}

@Injectable()
export class RoutersService {
  constructor(@Inject(JobQueueService) private readonly jobQueue: JobQueueService) {}

  createBootstrapScript(input: RouterBootstrapDto): string {
    const validId = (value: string) => /^[A-Za-z0-9_-]{1,128}$/.test(value);
    if (!validId(input.routerId) || !validId(input.tenantId) || !validId(input.ownerUid)) {
      throw new BadRequestException('Invalid router setup identifiers.');
    }
    if (!/^[a-f0-9]{64}$/.test(input.token)) {
      throw new BadRequestException('Invalid router setup token.');
    }
    if (!/^[A-Za-z0-9._-]{1,128}$/.test(input.projectId)) {
      throw new BadRequestException('Invalid Firebase project identifier.');
    }
    if (input.databaseId !== '(default)' && !/^[A-Za-z0-9_-]{1,128}$/.test(input.databaseId)) {
      throw new BadRequestException('Invalid Firestore database identifier.');
    }
    const databasePath = encodeURIComponent(input.databaseId);
    const documentName = `projects/${input.projectId}/databases/${input.databaseId}/documents/tenants/${input.tenantId}/routerLinks/${input.routerId}`;
    const commitUrl = `https://firestore.googleapis.com/v1/projects/${input.projectId}/databases/${databasePath}/documents:commit`;
    const commitBody = JSON.stringify({
      writes: [{
        update: {
          name: documentName,
          fields: {
            routerId: { stringValue: input.routerId },
            tenantId: { stringValue: input.tenantId },
            ownerUid: { stringValue: input.ownerUid },
            token: { stringValue: input.token },
            linked: { booleanValue: true },
          },
        },
        updateMask: { fieldPaths: ['routerId', 'tenantId', 'ownerUid', 'token', 'linked'] },
        updateTransforms: [{ fieldPath: 'linkedAt', setToServerValue: 'REQUEST_TIME' }],
      }],
    });
    const quoteRouterOs = (value: string) => `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$')}"`;
    const heartbeatCommand = `/tool fetch url=${quoteRouterOs(commitUrl)} http-method=post http-header-field=${quoteRouterOs('Content-Type: application/json')} http-data=${quoteRouterOs(commitBody)} output=none check-certificate=yes`;

    return [
      '# Mukleinifi secure outbound router link',
      '/system scheduler remove [find where name="mukleinifi-heartbeat"]',
      '/system script remove [find where name="mukleinifi-heartbeat"]',
      `/system script add name=mukleinifi-heartbeat policy=ftp,read,test source=${quoteRouterOs(heartbeatCommand)}`,
      '/system scheduler add name=mukleinifi-heartbeat interval=5m start-time=startup on-event="/system script run mukleinifi-heartbeat" policy=ftp,read,test',
      '/system script run mukleinifi-heartbeat',
      '',
    ].join('\n');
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
      checkedAt: new Date().toISOString(),
    };
  }

  async syncVouchers(routerId: string, _voucherCodes: string[], _host: string) {
    void this.jobQueue;
    return {
      ok: false,
      routerId,
      syncedCount: 0,
      message: 'Live RouterOS voucher writes are unavailable until router API authentication is configured.',
    };
  }
}
