#!/usr/bin/env bash
set -euo pipefail

# Muklein Digital Labs — Ubuntu 24.04 LTS VPS Provisioning Script
# Installs: Node.js 22 LTS, PostgreSQL 16 (localhost-only), FreeRADIUS 3.x + PostgreSQL module,
# Nginx, Certbot, UFW firewall, systemd services, and automated PostgreSQL backups.
# Usage: sudo bash infrastructure/vps/setup-ubuntu-24.04.sh

if [[ $EUID -ne 0 ]]; then
  echo "Run as root: sudo bash $0"
  exit 1
fi

APP_DIR="/opt/mukleinifi"
APP_USER="mukleinifi"
DB_NAME="mukleinifi"
DB_USER="mukleinifi"
VPN_SUBNET="${VPN_SUBNET:-10.24.0.0/16}"

echo "==> Updating system packages..."
apt-get update && apt-get upgrade -y
apt-get install -y curl gnupg ca-certificates ufw nginx certbot python3-certbot-nginx \
  postgresql postgresql-contrib freeradius freeradius-postgresql freeradius-utils git

echo "==> Installing Node.js 22 LTS..."
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v)" != v22* ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

echo "==> Creating system user and application directory..."
id -u "$APP_USER" >/dev/null 2>&1 || useradd --system --home "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
mkdir -p "$APP_DIR" /var/backups/mukleinifi/postgres
chown -R "$APP_USER:$APP_USER" "$APP_DIR" /var/backups/mukleinifi

echo "==> Hardening PostgreSQL 16 (bind strictly to 127.0.0.1)..."
PG_CONF=$(find /etc/postgresql -name postgresql.conf | head -n 1)
sed -i "s/^#*listen_addresses.*/listen_addresses = '127.0.0.1'/" "$PG_CONF"
systemctl restart postgresql

echo "==> Creating PostgreSQL database & role (set PG_PASSWORD in .env)..."
DB_PASS="${PG_PASSWORD:-$(openssl rand -hex 24)}"
su - postgres -c "psql -tc \"SELECT 1 FROM pg_roles WHERE rolname='${DB_USER}'\" | grep -q 1 || psql -c \"CREATE ROLE ${DB_USER} WITH LOGIN PASSWORD '${DB_PASS}';\""
su - postgres -c "psql -tc \"SELECT 1 FROM pg_database WHERE datname='${DB_NAME}'\" | grep -q 1 || psql -c \"CREATE DATABASE ${DB_NAME} OWNER ${DB_USER};\""

echo "==> Configuring FreeRADIUS 3.x with PostgreSQL..."
cp "${APP_DIR}/infrastructure/freeradius/mods-available/sql" /etc/freeradius/3.0/mods-available/sql
ln -sf /etc/freeradius/3.0/mods-available/sql /etc/freeradius/3.0/mods-enabled/sql
cp "${APP_DIR}/infrastructure/freeradius/sites-available/default" /etc/freeradius/3.0/sites-available/default
cp "${APP_DIR}/infrastructure/freeradius/sites-available/inner-tunnel" /etc/freeradius/3.0/sites-available/inner-tunnel
cp "${APP_DIR}/infrastructure/freeradius/clients.conf" /etc/freeradius/3.0/clients.conf
chown -R freerad:freerad /etc/freeradius/3.0
chmod 640 /etc/freeradius/3.0/mods-available/sql /etc/freeradius/3.0/clients.conf

echo "==> Configuring UFW Firewall (PostgreSQL blocked externally, RADIUS restricted to ${VPN_SUBNET})..."
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw allow from "$VPN_SUBNET" to any port 1812 proto udp
ufw allow from "$VPN_SUBNET" to any port 1813 proto udp
ufw allow from "$VPN_SUBNET" to any port 3799 proto udp
ufw --force enable

echo "==> Installing systemd services and backup cron..."
cp "${APP_DIR}/infrastructure/vps/systemd/mukleinifi-api.service" /etc/systemd/system/
cp "${APP_DIR}/infrastructure/vps/systemd/mukleinifi-worker.service" /etc/systemd/system/
cp "${APP_DIR}/infrastructure/vps/nginx/mukleinifi-api.conf" /etc/nginx/sites-available/mukleinifi-api.conf
ln -sf /etc/nginx/sites-available/mukleinifi-api.conf /etc/nginx/sites-enabled/mukleinifi-api.conf
chmod +x "${APP_DIR}/infrastructure/vps/scripts/backup-postgres.sh" "${APP_DIR}/infrastructure/vps/scripts/restore-postgres.sh"

cat <<'CRON' > /etc/cron.d/mukleinifi-postgres-backup
0 2 * * * root /opt/mukleinifi/infrastructure/vps/scripts/backup-postgres.sh >> /var/log/mukleinifi-backup.log 2>&1
CRON

systemctl daemon-reload
echo "==> Setup complete. Next steps:"
echo "  1. Populate ${APP_DIR}/.env with generated DB password (${DB_PASS}), MARZPAY_*, and APP_ENCRYPTION_KEY."
echo "  2. Run: cd ${APP_DIR} && npm ci && npm run build && npm run db:migrate"
echo "  3. Set domain in /etc/nginx/sites-available/mukleinifi-api.conf and run: certbot --nginx -d api.yourdomain.com"
echo "  4. Start services: systemctl enable --now mukleinifi-api mukleinifi-worker freeradius nginx"
