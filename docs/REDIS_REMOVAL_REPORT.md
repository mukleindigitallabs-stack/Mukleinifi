# Redis Removal & PostgreSQL Migration Verification Report

## Summary

All Redis dependencies, environment variables, container services, and queue abstractions have been eliminated. PostgreSQL 16 is now the single authoritative data store for application data, FreeRADIUS authentication/accounting, and transactional background jobs.

## What Was Removed

1. **Dependencies (`package.json`)**: Zero `redis`, `ioredis`, `bull`, or `bullmq` packages installed.
2. **Environment Configuration (`.env.example`)**: Removed `REDIS_HOST`, `REDIS_PORT`, and `REDIS_URL`; replaced with `PG_HOST`, `PG_PORT`, `PG_USER`, `PG_PASSWORD`, `PG_DATABASE`.
3. **Container & Deployment (`docker-compose.yml`, `infrastructure/vps/*`)**: Removed the `redis:7-alpine` service, `redis_data` volume, and `REDIS_*` container variables. Replaced with Ubuntu 24.04 systemd units for `mukleinifi-api` and `mukleinifi-worker`.
4. **Job Queues (`src/backend/worker/job-queue.service.ts`, `src/backend/worker/worker.ts`)**: Replaced in-memory/Redis queue abstractions with a durable PostgreSQL `background_jobs` table claimed atomically via `SELECT ... FOR UPDATE SKIP LOCKED`, exponential backoff retries, and idempotency keys.
5. **Session & Voucher Storage**: Operator sessions persist in PostgreSQL `auth_sessions`; hotspot vouchers and active sessions persist in PostgreSQL `vouchers`, `radcheck`, `radreply`, `radgroupreply`, `radusergroup`, and `radacct`.

## Repository Audit Command

Run the verification scan below to confirm zero Redis runtime code or configuration remains:

```bash
grep -rniE 'redis|bullmq|ioredis' src/ api/ infrastructure/ .env.example docker-compose.yml package.json
```
