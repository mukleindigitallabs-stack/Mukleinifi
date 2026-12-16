# Mukleinifi Production VPS Deployment Guide (Ubuntu 24.04 LTS)

## Target Architecture

- **Vercel (Frontend)**: Serves the React + Tailwind SPA (`dist/`), configured with `VITE_API_BASE_URL=https://api.yourdomain.com`.
- **Ubuntu 24.04 VPS (Backend & Network Plane)**:
  - **Nginx + Certbot**: Public HTTPS reverse proxy (`443`) forwarding `/api/*` and `/v1/*` to Node.js (`127.0.0.1:3000`).
  - **Node.js 22 + NestJS API** (`mukleinifi-api.service`): Authoritative REST API under `/api/v1/*`.
  - **Node.js Background Worker** (`mukleinifi-worker.service`): PostgreSQL `FOR UPDATE SKIP LOCKED` job processor (zero Redis).
  - **PostgreSQL 16**: Bound strictly to `127.0.0.1:5432` (never publicly exposed).
  - **FreeRADIUS 3.x**: Bound to UDP `1812` (auth), `1813` (accounting), and `3799` (CoA/Disconnect) restricted via `ufw` to WireGuard / registered MikroTik IPs.

## Step 1: Clone & Provision VPS

```bash
git clone <your-repo-url> /opt/mukleinifi
cd /opt/mukleinifi
sudo VPN_SUBNET="10.24.0.0/16" bash infrastructure/vps/setup-ubuntu-24.04.sh
```

## Step 2: Configure Environment Variables

Copy `.env.example` to `/opt/mukleinifi/.env` (`chmod 600 /opt/mukleinifi/.env`) and set:

- `PG_HOST=127.0.0.1`, `PG_PORT=5432`, `PG_USER=mukleinifi`, `PG_PASSWORD=<strong-password>`, `PG_DATABASE=mukleinifi`
- `APP_URL=https://api.yourdomain.com`
- `CORS_ALLOWED_ORIGINS=https://your-vercel-app.vercel.app`
- `APP_ENCRYPTION_KEY=<64-hex-random-key>`
- `RADIUS_SHARED_SECRET=<strong-radius-secret>`
- `MARZPAY_API_KEY`, `MARZPAY_API_SECRET`, `MARZPAY_WEBHOOK_SECRET`, `MARZPAY_CALLBACK_URL`

## Step 3: Build, Migrate & Start Services

```bash
cd /opt/mukleinifi
npm ci
npm run build
npm run db:migrate
sudo certbot --nginx -d api.yourdomain.com
sudo systemctl enable --now postgresql freeradius mukleinifi-api mukleinifi-worker nginx
```

## Step 4: Migrate Legacy Firestore Export (Non-Destructive)

```bash
npx tsx scripts/migrate-firestore-to-postgres.ts --input ./firestore-export.json
```

## Step 5: Deploy Vercel Frontend

In your Vercel project settings:
1. Set `VITE_API_BASE_URL=https://api.yourdomain.com`.
2. Deploy (`npm run build`, output directory `dist`). `vercel.json` serves only static SPA assets; all API and RADIUS logic runs on your VPS.

## Step 6: Verify Health & Monitoring

```bash
curl -fsS https://api.yourdomain.com/api/health
sudo journalctl -u mukleinifi-api -u mukleinifi-worker -u freeradius -f
sudo freeradius -X   # foreground debug mode when troubleshooting RADIUS
```
