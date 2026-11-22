/**
 * BACKLOG-659 — durable pilot_requests: mocked DB + Resend, 4 response paths.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import handler from '../api/request.js';
import {
  hashUserAgent,
  resetPilotStoreForTests,
  usePilotStoreForTests,
} from '../api/lib/pilot-requests-store.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const BODY = {
  organization: 'Acme AS',
  operator: 'Ada',
  email: 'ada@test.local',
  sector: 'Supplier invoices and payments',
  context: 'Duplicate supplier payment',
  outcome: '80',
  calculatorMeta: '{"baseline":120}',
};

function runHandler(handler, { method, body, headers }) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      payload: null,
      setHeader() {},
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.payload = payload;
        resolve({ status: this.statusCode, json: payload });
        return this;
      },
    };
    handler({ method, body, headers: headers || { 'user-agent': 'TestAgent/1.0' } }, res);
  });
}

function mockResend(ok) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.includes('api.resend.com')) {
      calls.push({ url: u, body: init?.body ? JSON.parse(init.body) : null });
      if (!ok) {
        return { ok: false, status: 500, text: async () => JSON.stringify({ error: 'boom' }) };
      }
      return { ok: true, status: 200, text: async () => JSON.stringify({ id: 're_test' }) };
    }
    return { ok: false, status: 404, text: async () => '' };
  };
  return calls;
}

test('privacy: one retention line for stored pilot requests (24 months)', () => {
  const html = read('privacy.html');
  assert.match(html, /stored so we can reply/);
  assert.match(html, /deleted after 24 months unless a pilot starts/);
});

test('hashUserAgent is sha256 hex; no raw UA stored helper leaks IP fields', () => {
  const h = hashUserAgent('Mozilla/5.0');
  assert.match(h, /^[a-f0-9]{64}$/);
  const src = read('api/lib/pilot-requests-store.js');
  assert.doesNotMatch(src, /\bip\b/i);
  assert.match(src, /WEBSITE_DATABASE_DATABASE_URL/);
  assert.match(src, /WEBSITE_DATABASE_URL/);
  assert.match(read('api/request.js'), /ENGINE_CONTROL_REQUEST_URL_MISSING/);
  assert.doesNotMatch(read('api/request.js'), /execution\.executia\.io\/api\/v1\/control-request/);
});

test('path1: DB ok + email ok → 200 stored sent', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  const inserts = [];
  const updates = [];
  usePilotStoreForTests({
    ensureSchema: async () => ({ ok: true }),
    insert: async (row) => {
      inserts.push(row);
      return { ok: true, id: row.id };
    },
    updateEmailStatus: async (id, status) => {
      updates.push({ id, status });
      return { ok: true };
    },
    databaseUrlPresent: () => true,
  });
  mockResend(true);
  try {
    const out = await runHandler(handler, { method: 'POST', body: BODY });
    assert.equal(out.status, 200);
    assert.equal(out.json.ok, true);
    assert.equal(out.json.stored, true);
    assert.equal(out.json.email_status, 'sent');
    assert.equal(inserts.length, 1);
    assert.equal(inserts[0].company, 'Acme AS');
    assert.equal(inserts[0].calculator_summary, '{"baseline":120}');
    assert.match(inserts[0].user_agent_hash, /^[a-f0-9]{64}$/);
    assert.equal(updates[0]?.status, 'sent');
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('path2: DB ok + email fail (operator retried) → 200 stored failed', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  const updates = [];
  let operatorAttempts = 0;
  usePilotStoreForTests({
    ensureSchema: async () => ({ ok: true }),
    insert: async (row) => ({ ok: true, id: row.id }),
    updateEmailStatus: async (id, status) => {
      updates.push({ id, status });
      return { ok: true };
    },
    databaseUrlPresent: () => true,
  });
  globalThis.fetch = async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    const to = body?.to?.[0] || body?.to;
    if (String(to).includes('control@executia.io') || String(to).includes('OPERATOR')) {
      operatorAttempts += 1;
    }
    // Count all Resend posts; fail all
    if (String(url).includes('resend')) {
      return { ok: false, status: 500, text: async () => JSON.stringify({ error: 'boom' }) };
    }
    return { ok: false, status: 404, text: async () => '' };
  };
  try {
    const out = await runHandler(handler, { method: 'POST', body: BODY });
    assert.equal(out.status, 200);
    assert.equal(out.json.ok, true);
    assert.equal(out.json.stored, true);
    assert.equal(out.json.email_status, 'failed');
    assert.equal(updates[0]?.status, 'failed');
    // user + operator + 1 operator retry = at least 3 Resend attempts; operatorAttempts >= 2
    assert.ok(operatorAttempts >= 2, `operator alert retried once (got ${operatorAttempts})`);
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('path3: DB unavailable + email ok → 200 stored false + log path', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  usePilotStoreForTests({
    ensureSchema: async () => ({ ok: false, error: 'DB_UNAVAILABLE' }),
    insert: async () => ({ ok: false, error: 'DB_UNAVAILABLE' }),
    updateEmailStatus: async () => ({ ok: false }),
    databaseUrlPresent: () => false,
  });
  mockResend(true);
  try {
    const out = await runHandler(handler, { method: 'POST', body: BODY });
    assert.equal(out.status, 200);
    assert.equal(out.json.ok, true);
    assert.equal(out.json.stored, false);
    assert.equal(out.json.email_user_sent, true);
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('path4: DB unavailable + email fail → 500 plain error with contact@executia.io', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  usePilotStoreForTests({
    ensureSchema: async () => ({ ok: false, error: 'DB_UNAVAILABLE' }),
    insert: async () => ({ ok: false, error: 'DB_UNAVAILABLE' }),
    updateEmailStatus: async () => ({ ok: false }),
    databaseUrlPresent: () => false,
  });
  mockResend(false);
  try {
    const out = await runHandler(handler, { method: 'POST', body: BODY });
    assert.equal(out.status, 500);
    assert.equal(out.json.ok, false);
    assert.match(String(out.json.error), /contact@executia\.io/);
    assert.equal(out.json.contact, 'contact@executia.io');
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('PO script + ensure DDL present; no secrets in repo sources', () => {
  const script = read('scripts/ensure-pilot-requests-table.mjs');
  assert.match(script, /CREATE TABLE IF NOT EXISTS pilot_requests/);
  assert.match(script, /WEBSITE_DATABASE_DATABASE_URL/);
  assert.doesNotMatch(script, /postgres(ql)?:\/\/[^:]+:[^@]+@/);
  const req = read('api/request.js');
  assert.doesNotMatch(req, /postgres(ql)?:\/\/[^:]+:[^@]+@/);
  assert.doesNotMatch(req, /eyJ[A-Za-z0-9_-]{20,}\./); // no JWT-looking secrets
});
