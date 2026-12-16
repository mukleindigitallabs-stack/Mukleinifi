#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/mukleinifi/postgres}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
ENV_FILE="${ENV_FILE:-/opt/mukleinifi/.env}"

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

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/${PG_DATABASE}_${STAMP}.sql.gz"

export PGPASSWORD="${PG_PASSWORD:-}"
pg_dump -h "$PG_HOST" -p "$PG_PORT" -U "$PG_USER" -d "$PG_DATABASE" \
  --format=plain --no-owner --no-privileges | gzip -9 > "$OUT_FILE"

chmod 600 "$OUT_FILE"
gzip -t "$OUT_FILE"
find "$BACKUP_DIR" -type f -name "${PG_DATABASE}_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete
echo "Backup verified: $OUT_FILE"
