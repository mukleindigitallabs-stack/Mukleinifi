import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closePool, getPool, type SqlExecutor } from './index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.resolve(__dirname, 'migrations');

export async function runMigrations(executorOverride?: SqlExecutor): Promise<string[]> {
  const executor = executorOverride ?? getPool();
  if (!executor) {
    throw new Error(
      'PostgreSQL connection settings missing. Set DATABASE_URL or PG_HOST/PG_DATABASE/PG_USER before migrating.',
    );
  }

  await executor.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const entries = (await fs.readdir(MIGRATIONS_DIR))
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const appliedVersions: string[] = [];
  for (const file of entries) {
    const existing = await executor.query<{ version: string }>(
      'SELECT version FROM schema_migrations WHERE version = $1 LIMIT 1',
      [file],
    );
    if (existing.rows.length > 0) {
      continue;
    }

    const sqlText = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
    await executor.query('BEGIN');
    try {
      await executor.query(sqlText);
      await executor.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
      await executor.query('COMMIT');
      appliedVersions.push(file);
    } catch (err) {
      await executor.query('ROLLBACK').catch(() => undefined);
      throw new Error(`Migration ${file} failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return appliedVersions;
}

const isCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isCli) {
  runMigrations()
    .then(async (applied) => {
      console.log(
        applied.length > 0
          ? `Applied PostgreSQL migrations: ${applied.join(', ')}`
          : 'PostgreSQL schema is already up to date.',
      );
      await closePool();
    })
    .catch(async (err) => {
      console.error(err);
      await closePool();
      process.exit(1);
    });
}
