import { newDb } from 'pg-mem';
import type { QueryResult, QueryResultRow } from 'pg';
import type { SqlExecutor } from '../../src/db/index.ts';
import { setTestDatabaseExecutor } from '../../src/db/index.ts';
import { runMigrations } from '../../src/db/migrate.ts';

export async function createPostgresTestHarness(): Promise<{
  executor: SqlExecutor;
  cleanup: () => void;
}> {
  const mem = newDb({ autoCreateForeignKeyIndices: true });

  // Register PostgreSQL helpers commonly used in queries
  mem.public.registerFunction({
    name: 'date_trunc',
    args: ['text' as never, 'timestamptz' as never],
    returns: 'timestamptz' as never,
    implementation: (unit: string, d: Date) => {
      const dt = new Date(d);
      if (unit === 'day') {
        dt.setUTCHours(0, 0, 0, 0);
      } else if (unit === 'month') {
        dt.setUTCDate(1);
        dt.setUTCHours(0, 0, 0, 0);
      }
      return dt;
    },
  });

  const pgAdapter = mem.adapters.createPg();
  const pool = new pgAdapter.Pool();

  const executor: SqlExecutor = {
    async query<R extends QueryResultRow = Record<string, unknown>>(
      sqlText: string,
      params?: unknown[],
    ): Promise<QueryResult<R>> {
      let normalized = sqlText;
      normalized = normalized.replace(/DEFAULT\s+NOW\(\)/gi, 'DEFAULT CURRENT_TIMESTAMP');
      normalized = normalized.replace(/\bINET\b/g, 'TEXT');
      normalized = normalized.replace(/\bBIGSERIAL\b/gi, 'SERIAL');
      normalized = normalized.replace(/::inet\b/gi, '::text');
      normalized = normalized.replace(/\s+WHERE\s+acctstoptime\s+IS\s+NULL/gi, '');
      normalized = normalized.replace(/\s+FOR\s+UPDATE\s+SKIP\s+LOCKED/gi, '');
      normalized = normalized.replace(/\s+FOR\s+UPDATE\b/gi, '');
      normalized = normalized.replace(/(CREATE\s+(?:UNIQUE\s+)?INDEX[^;]+)\s+DESC\b/gi, '$1');

      // Run multi-statement migration scripts one statement at a time for pg-mem
      if (!params?.length && normalized.includes(';')) {
        const statements = normalized
          .split(';')
          .map((s) => s.trim())
          .filter((s) => s.length > 0 && !s.split('\n').every((line) => !line.trim() || line.trim().startsWith('--')));
        let lastResult: QueryResult<R> = {
          command: 'SELECT',
          rowCount: 0,
          oid: 0,
          fields: [],
          rows: [],
        };
        for (const stmt of statements) {
          lastResult = (await pool.query(stmt)) as QueryResult<R>;
        }
        return lastResult;
      }

      return (await pool.query(normalized, params)) as QueryResult<R>;
    },
  };

  // Run 0001 and 0002 SQL migrations adapted for pg-mem
  setTestDatabaseExecutor(executor);
  await runMigrations(executor);

  return {
    executor,
    cleanup: () => {
      setTestDatabaseExecutor(null, null);
    },
  };
}
