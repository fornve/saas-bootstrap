import type { Pool } from 'pg';

export async function isReady(pool: Pool) {
  try {
    await pool.query('SELECT 1 FROM schema_migrations LIMIT 1');
    return true;
  } catch { return false; }
}
