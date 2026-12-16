#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 /var/backups/mukleinifi/postgres/<backup>.sql.gz"
  exit 1
fi

BACKUP_FILE="$1"
ENV_FILE="${ENV_FILE:-/opt/mukleinifi/.env}"

if [[ ! -f "$BACKUP_FILE" ]]; then
  echo "Backup file not found: $BACKUP_FILE"
  exit 1
fi

if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck source=/dev/null
  source "$ENV_FILE"
  set +a
fi

PG_HOST="${PG_HOST:-127.0.0.1}"
PG_PORT="${PG_PORT:-5432}"
PG_USER="${PG_USER:-mukleinifi}"
PG_DATABASE="${PG_DATABASE:-mukleinifi}"

export PGPASSWORD="${PG_PASSWORD:-}"
echo "Verifying archive integrity..."
gzip -t "$BACKUP_FILE"
echo "Restoring ${BACKUP_FILE} into ${PG_DATABASE} on ${PG_HOST}:${PG_PORT}..."
gunzip -c "$BACKUP_FILE" | psql -v ON_ERROR_STOP=1 -h "$PG_HOST" -p "$PG_PORT" -U "$PG_USER" -d "$PG_DATABASE"
echo "PostgreSQL restore complete."
