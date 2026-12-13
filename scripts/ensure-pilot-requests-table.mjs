#!/usr/bin/env node
/**
 * PO one-off (optional): ensure pilot_requests exists on the executia-website Neon DB.
 * Runtime also runs the same CREATE TABLE IF NOT EXISTS on first /api/request.
 *
 * Usage (PO sets env; agents must not read .env*):
 *   WEBSITE_DATABASE_DATABASE_URL='…' node scripts/ensure-pilot-requests-table.mjs
 *
 * Never prints the connection string.
 */
import { neon } from '@neondatabase/serverless';

const url = (
  process.env.WEBSITE_DATABASE_DATABASE_URL ||
  process.env.WEBSITE_DATABASE_URL ||
  ''
).trim();

if (!url) {
  console.error('MISSING_ENV: set WEBSITE_DATABASE_DATABASE_URL (or WEBSITE_DATABASE_URL)');
  process.exit(1);
}

const DDL = `CREATE TABLE IF NOT EXISTS pilot_requests (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  source text,
  company text,
  name text,
  email text,
  process text,
  message text,
  volume text,
  calculator_summary text,
  email_status text,
  user_agent_hash text,
  pilot_started_at timestamptz
)`;

const DDL_PILOT_STARTED = `ALTER TABLE pilot_requests ADD COLUMN IF NOT EXISTS pilot_started_at timestamptz`;

const sql = neon(url);
try {
  if (typeof sql.query === 'function') {
    await sql.query(DDL);
    await sql.query(DDL_PILOT_STARTED);
  } else {
    await sql([DDL]);
    await sql([DDL_PILOT_STARTED]);
  }
  console.log('OK: pilot_requests ensured (CREATE TABLE IF NOT EXISTS + pilot_started_at)');
} catch (e) {
  console.error('FAILED:', e?.message || e);
  process.exit(1);
}
