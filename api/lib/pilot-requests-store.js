/**
 * Durable pilot_requests store for executia.io (NOT LIFE DB).
 * Env: WEBSITE_DATABASE_DATABASE_URL (pooled Neon) → fallback WEBSITE_DATABASE_URL.
 * Never logs connection strings or secrets.
 */
import { createHash, randomUUID } from 'node:crypto';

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

/** BACKLOG-714 H3 — idempotent add for DBs created before the column existed. */
const DDL_PILOT_STARTED = `ALTER TABLE pilot_requests ADD COLUMN IF NOT EXISTS pilot_started_at timestamptz`;

let schemaReady = false;

/** Mutable façade so tests can inject mocks without reloading the handler. */
export const pilotStore = {
  ensureSchema,
  insert,
  updateEmailStatus,
  databaseUrlPresent,
};

export function usePilotStoreForTests(overrides) {
  Object.assign(pilotStore, overrides);
}

export function resetPilotStoreForTests() {
  schemaReady = false;
  pilotStore.ensureSchema = ensureSchema;
  pilotStore.insert = insert;
  pilotStore.updateEmailStatus = updateEmailStatus;
  pilotStore.databaseUrlPresent = databaseUrlPresent;
}

export function hashUserAgent(ua) {
  const raw = String(ua || '').trim();
  if (!raw) return null;
  return createHash('sha256').update(raw).digest('hex');
}

export function newRequestId() {
  return randomUUID();
}

function resolveDatabaseUrl() {
  return (
    process.env.WEBSITE_DATABASE_DATABASE_URL ||
    process.env.WEBSITE_DATABASE_URL ||
    ''
  ).trim();
}

function databaseUrlPresent() {
  return Boolean(resolveDatabaseUrl());
}

async function getSql() {
  const url = resolveDatabaseUrl();
  if (!url) return null;
  try {
    const { neon } = await import('@neondatabase/serverless');
    return neon(url);
  } catch (e) {
    console.error('PILOT_DB_CLIENT_LOAD_FAILED', e?.message || e);
    return null;
  }
}

async function ensureSchema() {
  if (schemaReady) return { ok: true, skipped: true };
  const sql = await getSql();
  if (!sql) return { ok: false, error: 'DB_UNAVAILABLE' };
  try {
    if (typeof sql.query === 'function') {
      await sql.query(DDL);
      await sql.query(DDL_PILOT_STARTED);
    } else {
      await sql([DDL]);
      await sql([DDL_PILOT_STARTED]);
    }
    schemaReady = true;
    return { ok: true };
  } catch (e) {
    console.error('PILOT_DB_ENSURE_SCHEMA_FAILED', e?.message || e);
    return { ok: false, error: 'DB_ENSURE_SCHEMA_FAILED' };
  }
}

/**
 * @param {object} row
 * @returns {Promise<{ok:boolean, id?:string, error?:string}>}
 */
async function insert(row) {
  const ensured = await ensureSchema();
  if (!ensured.ok) return { ok: false, error: ensured.error || 'DB_UNAVAILABLE' };

  const sql = await getSql();
  if (!sql) return { ok: false, error: 'DB_UNAVAILABLE' };

  const id = row.id || randomUUID();
  try {
    await sql`
      INSERT INTO pilot_requests (
        id, source, company, name, email, process, message, volume,
        calculator_summary, email_status, user_agent_hash
      ) VALUES (
        ${id}, ${row.source ?? null}, ${row.company ?? null}, ${row.name ?? null},
        ${row.email ?? null}, ${row.process ?? null}, ${row.message ?? null},
        ${row.volume ?? null}, ${row.calculator_summary ?? null},
        ${row.email_status ?? 'pending'}, ${row.user_agent_hash ?? null}
      )`;
    return { ok: true, id };
  } catch (e) {
    console.error('PILOT_DB_INSERT_FAILED', e?.message || e);
    return { ok: false, error: 'DB_INSERT_FAILED' };
  }
}

async function updateEmailStatus(id, emailStatus) {
  const sql = await getSql();
  if (!sql) return { ok: false, error: 'DB_UNAVAILABLE' };
  try {
    await sql`
      UPDATE pilot_requests
      SET email_status = ${emailStatus}
      WHERE id = ${id}`;
    return { ok: true };
  } catch (e) {
    console.error('PILOT_DB_UPDATE_EMAIL_STATUS_FAILED', e?.message || e);
    return { ok: false, error: 'DB_UPDATE_FAILED' };
  }
}
