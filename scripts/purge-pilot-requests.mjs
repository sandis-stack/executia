#!/usr/bin/env node
/**
 * BACKLOG-714 H3 — purge pilot_requests older than 24 months with no pilot_started_at.
 * Default: --dry-run (prints count only; never prints row contents).
 * Apply: --apply
 * Not wired into vercel.json cron (PO push-pack item).
 *
 * Usage:
 *   WEBSITE_DATABASE_DATABASE_URL='…' node scripts/purge-pilot-requests.mjs
 *   WEBSITE_DATABASE_DATABASE_URL='…' node scripts/purge-pilot-requests.mjs --apply
 *
 * Test clock: PURGE_NOW_ISO='2026-11-22T12:00:00.000Z'
 * Never prints connection strings or row PII.
 */
import { neon } from '@neondatabase/serverless';

const url = (
  process.env.WEBSITE_DATABASE_DATABASE_URL ||
  process.env.WEBSITE_DATABASE_URL ||
  ''
).trim();

const apply = process.argv.includes('--apply');
const dryRun = !apply;

if (!url) {
  console.error('MISSING_ENV: set WEBSITE_DATABASE_DATABASE_URL (or WEBSITE_DATABASE_URL)');
  process.exit(1);
}

const nowIso = (process.env.PURGE_NOW_ISO || '').trim();
const sql = neon(url);

const COUNT_SQL = nowIso
  ? `SELECT count(*)::int AS n FROM pilot_requests
     WHERE created_at < ($1::timestamptz - interval '24 months')
       AND pilot_started_at IS NULL`
  : `SELECT count(*)::int AS n FROM pilot_requests
     WHERE created_at < (now() - interval '24 months')
       AND pilot_started_at IS NULL`;

const DELETE_SQL = nowIso
  ? `DELETE FROM pilot_requests
     WHERE created_at < ($1::timestamptz - interval '24 months')
       AND pilot_started_at IS NULL`
  : `DELETE FROM pilot_requests
     WHERE created_at < (now() - interval '24 months')
       AND pilot_started_at IS NULL`;

async function run(q, params) {
  if (typeof sql.query === 'function') {
    return params ? sql.query(q, params) : sql.query(q);
  }
  // neon tagged template fallback — not used for dynamic SQL here
  throw new Error('NEON_QUERY_API_REQUIRED');
}

try {
  // Ensure column exists (idempotent).
  if (typeof sql.query === 'function') {
    await sql.query(
      'ALTER TABLE pilot_requests ADD COLUMN IF NOT EXISTS pilot_started_at timestamptz',
    );
  }

  const countRes = nowIso ? await run(COUNT_SQL, [nowIso]) : await run(COUNT_SQL);
  const rows = Array.isArray(countRes) ? countRes : countRes?.rows || [];
  const n = Number(rows[0]?.n ?? rows[0]?.count ?? 0);

  if (dryRun) {
    console.log(`DRY_RUN count=${n} (no deletes; pass --apply to delete)`);
    process.exit(0);
  }

  if (nowIso) await run(DELETE_SQL, [nowIso]);
  else await run(DELETE_SQL);
  console.log(`APPLIED deleted=${n}`);
  process.exit(0);
} catch (e) {
  console.error('FAILED:', e?.message || e);
  process.exit(1);
}
