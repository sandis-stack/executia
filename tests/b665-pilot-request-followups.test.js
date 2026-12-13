/**
 * BACKLOG-665 — N1 operator-ok when DB down; N2 granular email_status; N3 honeypot + 16KB.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import handler from '../api/request.js';
import {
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
};

function runHandler(handlerFn, { method, body, headers }) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      setHeader() {},
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        resolve({ status: this.statusCode, json: payload });
        return this;
      },
    };
    handlerFn({ method, body, headers: headers || { 'user-agent': 'TestAgent/1.0' } }, res);
  });
}

test('N3 honeypot field present on pilot + request forms (BACKLOG-666 hp_ref)', () => {
  assert.match(read('pilot.html'), /name="hp_ref"/);
  assert.match(read('request.html'), /name="hp_ref"/);
  assert.doesNotMatch(read('pilot.html'), /name="website"/);
  assert.doesNotMatch(read('request.html'), /name="website"/);
  assert.match(read('pilot.html'), /pf-honeypot/);
  assert.match(read('pilot.html'), /Leave this field empty/);
});

test('N3/F1: filled honeypot → 200 store spam_suspect no email', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  let inserts = 0;
  let lastRow = null;
  let fetchCalls = 0;
  usePilotStoreForTests({
    ensureSchema: async () => ({ ok: true }),
    insert: async (row) => {
      inserts += 1;
      lastRow = row;
      return { ok: true, id: row.id || 'x' };
    },
    updateEmailStatus: async () => ({ ok: true }),
    databaseUrlPresent: () => true,
  });
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return { ok: true, status: 200, text: async () => '{}' };
  };
  try {
    const out = await runHandler(handler, {
      method: 'POST',
      body: { ...BODY, hp_ref: 'http://spam.example' },
    });
    assert.equal(out.status, 200);
    assert.equal(out.json.ok, true);
    assert.equal(out.json.stored, true);
    assert.equal(out.json.email_status, 'spam_suspect');
    assert.equal(inserts, 1);
    assert.equal(lastRow.email_status, 'spam_suspect');
    assert.equal(fetchCalls, 0);
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('N3: body > 16 KB → 413', async () => {
  const big = { ...BODY, context: 'x'.repeat(20_000) };
  const out = await runHandler(handler, { method: 'POST', body: big });
  assert.equal(out.status, 413);
  assert.equal(out.json.ok, false);
});

test('N1: DB down + operator ok + user fail → 200 stored:false operator_only', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  usePilotStoreForTests({
    ensureSchema: async () => ({ ok: false, error: 'DB_UNAVAILABLE' }),
    insert: async () => ({ ok: false, error: 'DB_UNAVAILABLE' }),
    updateEmailStatus: async () => ({ ok: false }),
    databaseUrlPresent: () => false,
  });
  globalThis.fetch = async (_url, init) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    const to = body?.to?.[0] || body?.to;
    if (String(to).includes('ada@test.local')) {
      return { ok: false, status: 500, text: async () => JSON.stringify({ error: 'user fail' }) };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ id: 're_op' }) };
  };
  try {
    const out = await runHandler(handler, { method: 'POST', body: BODY });
    assert.equal(out.status, 200);
    assert.equal(out.json.ok, true);
    assert.equal(out.json.stored, false);
    assert.equal(out.json.email_status, 'operator_only');
    assert.equal(out.json.email_operator_sent, true);
    assert.equal(out.json.email_user_sent, false);
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('N2: DB ok + user fail + operator ok → email_status operator_only', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  const updates = [];
  usePilotStoreForTests({
    ensureSchema: async () => ({ ok: true }),
    insert: async (row) => ({ ok: true, id: row.id }),
    updateEmailStatus: async (id, status) => {
      updates.push({ id, status });
      return { ok: true };
    },
    databaseUrlPresent: () => true,
  });
  globalThis.fetch = async (_url, init) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    const to = body?.to?.[0] || body?.to;
    if (String(to).includes('ada@test.local')) {
      return { ok: false, status: 500, text: async () => JSON.stringify({ error: 'user fail' }) };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ id: 're_op' }) };
  };
  try {
    const out = await runHandler(handler, { method: 'POST', body: BODY });
    assert.equal(out.status, 200);
    assert.equal(out.json.stored, true);
    assert.equal(out.json.email_status, 'operator_only');
    assert.equal(updates[0]?.status, 'operator_only');
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});
