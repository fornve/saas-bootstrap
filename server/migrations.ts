import { readdir, readFile } from 'node:fs/promises';
import type { Pool } from 'pg';
import { transaction } from './infrastructure/database/connection.js';

export async function migrate(pool: Pool) {
  const dir = new URL('../../db/migrations/', import.meta.url);
  // Source runs via tsx in development; the compiled server is one directory deeper.
  const sourceDir = import.meta.url.endsWith('.ts') ? new URL('../db/migrations/', import.meta.url) : dir;
  const files = (await readdir(sourceDir)).filter(name => /^\d+_.+\.sql$/.test(name)).sort();
  if (files.length === 0) throw new Error('No database migrations found');
  await transaction(pool, async db => {
    await db.query('SELECT pg_advisory_xact_lock(48761021)');
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const applied = new Set((await db.query<{ version: string }>('SELECT version FROM schema_migrations')).rows.map(row => row.version));
    for (const file of files) {
      if (applied.has(file)) continue;
      await db.query(await readFile(new URL(file, sourceDir), 'utf8'));
      await db.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
    }
  });
}
