# PostgreSQL Backup & Recovery Guide

## Automated Daily Backups

`setup-ubuntu-24.04.sh` installs a daily cron job (`/etc/cron.d/mukleinifi-postgres-backup`) at `02:00 UTC` running `infrastructure/vps/scripts/backup-postgres.sh`.

- Stores compressed SQL archives at `/var/backups/mukleinifi/postgres/<db>_<UTC_TIMESTAMP>.sql.gz` with `0600` file permissions.
- Validates every archive immediately with `gzip -t`.
- Prunes backups older than 14 days (`RETENTION_DAYS=14`).

## Manual Backup

```bash
sudo /opt/mukleinifi/infrastructure/vps/scripts/backup-postgres.sh
```

## Restore Procedure

1. Stop API, worker, and FreeRADIUS services before restoring to prevent concurrent writes:
   ```bash
   sudo systemctl stop mukleinifi-worker mukleinifi-api freeradius
   ```
2. Restore the chosen verified backup archive:
   ```bash
   sudo /opt/mukleinifi/infrastructure/vps/scripts/restore-postgres.sh \
     /var/backups/mukleinifi/postgres/mukleinifi_20261216T020000Z.sql.gz
   ```
3. Restart services and verify health:
   ```bash
   sudo systemctl start postgresql freeradius mukleinifi-api mukleinifi-worker
   curl -fsS https://api.yourdomain.com/api/health
   ```
