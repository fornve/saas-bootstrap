import { Pool, type PoolClient } from 'pg';

export function database() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  return new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
}

export async function transaction<T>(pool: Pool, run: (db: PoolClient) => Promise<T>, readOnly = false): Promise<T> {
  const db = await pool.connect();
  let discard = false;
  try {
    await db.query(readOnly ? 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' : 'BEGIN');
    const result = await run(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    try { await db.query('ROLLBACK'); } catch { discard = true; }
    throw error;
  } finally {
    db.release(discard);
  }
}
