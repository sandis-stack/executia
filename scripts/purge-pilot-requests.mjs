#!/usr/bin/env node
/**
 * BACKLOG-724 W4 — purge pilot_requests older than 24 months with no pilot_started_at.
 * Default dry-run: strictly read-only (no ALTER). Missing column → message + exit 2.
 * --apply: DELETE and print the DELETE's own row count.
 * DDL for pilot_started_at lives in ensure-pilot-requests-table.mjs only.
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
import { pathToFileURL } from 'node:url';

/** Pure predicate shared with behaviour tests (exact-24-month boundary: kept). */
export function shouldPurgePilotRequest(row, nowMs) {
  const created = Date.parse(row.created_at);
  if (!Number.isFinite(created)) return false;
  if (row.pilot_started_at != null && String(row.pilot_started_at).trim() !== '') return false;
  const boundary = addMonths(nowMs, -24);
  // Exact 24-month boundary kept (created_at === boundary → not older → keep).
  return created < boundary;
}

function addMonths(ms, months) {
  const d = new Date(ms);
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  if (d.getUTCDate() < day) d.setUTCDate(0);
  return d.getTime();
}

const isMain =
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (!isMain) {
  // Imported for unit tests — do not touch DB / exit.
} else {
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
  ? `WITH deleted AS (
       DELETE FROM pilot_requests
       WHERE created_at < ($1::timestamptz - interval '24 months')
         AND pilot_started_at IS NULL
       RETURNING 1
     ) SELECT count(*)::int AS n FROM deleted`
  : `WITH deleted AS (
       DELETE FROM pilot_requests
       WHERE created_at < (now() - interval '24 months')
         AND pilot_started_at IS NULL
       RETURNING 1
     ) SELECT count(*)::int AS n FROM deleted`;

async function run(q, params) {
  if (typeof sql.query === 'function') {
    return params ? sql.query(q, params) : sql.query(q);
  }
  throw new Error('NEON_QUERY_API_REQUIRED');
}

async function columnExists() {
  const res = await run(
    `SELECT 1 AS ok FROM information_schema.columns
     WHERE table_name = 'pilot_requests' AND column_name = 'pilot_started_at'
     LIMIT 1`,
  );
  const rows = Array.isArray(res) ? res : res?.rows || [];
  return rows.length > 0;
}

try {
  // BACKLOG-724 W4 — dry-run and apply are read-only for schema; never ALTER here.
  if (!(await columnExists())) {
    console.error(
      'MISSING_COLUMN: pilot_started_at — run scripts/ensure-pilot-requests-table.mjs first',
    );
    process.exit(2);
  }

  if (dryRun) {
    const countRes = nowIso ? await run(COUNT_SQL, [nowIso]) : await run(COUNT_SQL);
    const rows = Array.isArray(countRes) ? countRes : countRes?.rows || [];
    const n = Number(rows[0]?.n ?? rows[0]?.count ?? 0);
    console.log(`DRY_RUN count=${n} (no deletes; pass --apply to delete)`);
    process.exit(0);
  }

  const delRes = nowIso ? await run(DELETE_SQL, [nowIso]) : await run(DELETE_SQL);
  const delRows = Array.isArray(delRes) ? delRes : delRes?.rows || [];
  const deleted = Number(delRows[0]?.n ?? delRows[0]?.count ?? 0);
  console.log(`APPLIED deleted=${deleted}`);
  process.exit(0);
} catch (e) {
  console.error('FAILED:', e?.message || e);
  process.exit(1);
}
} // isMain
