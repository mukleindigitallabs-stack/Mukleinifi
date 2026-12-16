import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import * as schema from './schema.ts';

export type AppDatabase = NodePgDatabase<typeof schema>;

export interface SqlExecutor {
  query<R extends QueryResultRow = Record<string, unknown>>(
    sqlText: string,
    params?: unknown[],
  ): Promise<QueryResult<R>>;
  connect?: () => Promise<PoolClient>;
  end?: () => Promise<void>;
}

let activePool: SqlExecutor | null = null;
let activeRawPool: Pool | null = null;
let activeDb: AppDatabase | null = null;

export function isPostgresConfigured(): boolean {
  if (activePool) return true;
  return Boolean(
    process.env.DATABASE_URL?.trim() ||
      (process.env.PG_HOST?.trim() && process.env.PG_DATABASE?.trim() && process.env.PG_USER?.trim()),
  );
}

function buildPgPool(): Pool | null {
  if (process.env.DATABASE_URL?.trim()) {
    return new Pool({
      connectionString: process.env.DATABASE_URL.trim(),
      max: Number(process.env.PG_POOL_MAX || 15),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: process.env.PG_SSL === 'true' ? { rejectUnauthorized: true } : false,
    });
  }

  if (process.env.PG_HOST?.trim() && process.env.PG_DATABASE?.trim() && process.env.PG_USER?.trim()) {
    return new Pool({
      host: process.env.PG_HOST.trim(),
      port: Number(process.env.PG_PORT || 5432),
      user: process.env.PG_USER.trim(),
      password: process.env.PG_PASSWORD || '',
      database: process.env.PG_DATABASE.trim(),
      max: Number(process.env.PG_POOL_MAX || 15),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
      ssl: process.env.PG_SSL === 'true' ? { rejectUnauthorized: true } : false,
    });
  }

  return null;
}

function wrapPgPool(pool: Pool): SqlExecutor {
  return {
    query: <R extends QueryResultRow = Record<string, unknown>>(sqlText: string, params?: unknown[]) =>
      pool.query<R>(sqlText, params),
    connect: () => pool.connect(),
    end: () => pool.end(),
  };
}

export function getPool(): SqlExecutor | null {
  if (!activePool) {
    const raw = buildPgPool();
    if (raw) {
      activeRawPool = raw;
      activePool = wrapPgPool(raw);
    }
  }
  return activePool;
}

export function getDb(): AppDatabase | null {
  if (activeDb) return activeDb;
  const pool = getPool();
  if (!pool) return null;
  activeDb = drizzle((activeRawPool ?? pool) as Pool, { schema });
  return activeDb;
}

export function setTestDatabaseExecutor(executor: SqlExecutor | null, dbOverride?: AppDatabase | null): void {
  activeRawPool = null;
  activePool = executor;
  activeDb = dbOverride ?? (executor ? drizzle(executor as unknown as Pool, { schema }) : null);
}

export async function withPgTransaction<T>(fn: (client: SqlExecutor) => Promise<T>): Promise<T> {
  const pool = getPool();
  if (!pool) {
    throw new Error('PostgreSQL database is not configured.');
  }

  if (typeof pool.connect === 'function') {
    const client: PoolClient = await pool.connect();
    const txExecutor: SqlExecutor = {
      query: <R extends QueryResultRow = Record<string, unknown>>(sqlText: string, params?: unknown[]) =>
        client.query<R>(sqlText, params),
    };
    try {
      await client.query('BEGIN');
      const result = await fn(txExecutor);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  // Fallback for pg-mem / custom SqlExecutor without Pool.connect
  await pool.query('BEGIN');
  try {
    const result = await fn(pool);
    await pool.query('COMMIT');
    return result;
  } catch (err) {
    await pool.query('ROLLBACK').catch(() => undefined);
    throw err;
  }
}

export async function closePool(): Promise<void> {
  if (activePool && typeof activePool.end === 'function') {
    await activePool.end();
  }
  activePool = null;
  activeRawPool = null;
  activeDb = null;
}
