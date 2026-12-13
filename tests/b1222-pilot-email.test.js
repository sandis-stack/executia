/**
 * BACKLOG-1222 / D2258 — B1 calculator in operator mail; B4 email budget <12s; B3 hide wrap after success.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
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
  context: 'Check supplier invoice process',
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

function useOkStore(inserts, updates) {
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
}

test('B1: operator email HTML includes CALCULATOR when calcSummary non-empty', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  const inserts = [];
  const updates = [];
  const operatorBodies = [];
  useOkStore(inserts, updates);
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('api.resend.com')) {
      const body = init?.body ? JSON.parse(init.body) : null;
      const to = body?.to?.[0] || body?.to;
      if (String(to).includes('control@executia.io') || String(to) === process.env.OPERATOR_EMAIL) {
        operatorBodies.push(String(body?.html || ''));
      }
      return { ok: true, status: 200, text: async () => JSON.stringify({ id: 're_test' }) };
    }
    return { ok: false, status: 404, text: async () => '' };
  };
  try {
    const out = await runHandler(handler, {
      method: 'POST',
      body: { ...BODY, calculator_summary: 'About 40 hours / year · ~120 000 kr' },
    });
    assert.equal(out.status, 200);
    assert.equal(out.json.ok, true);
    assert.ok(operatorBodies.length >= 1, 'operator mail sent');
    assert.match(operatorBodies[0], /<strong>CALCULATOR:<\/strong>/);
    assert.match(operatorBodies[0], /About 40 hours \/ year/);
    assert.doesNotMatch(operatorBodies[0], /&lt;script/);
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('B1: operator email omits CALCULATOR when calcSummary empty', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  const inserts = [];
  const updates = [];
  const operatorBodies = [];
  useOkStore(inserts, updates);
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('api.resend.com')) {
      const body = init?.body ? JSON.parse(init.body) : null;
      const to = body?.to?.[0] || body?.to;
      if (String(to).includes('control@executia.io')) {
        operatorBodies.push(String(body?.html || ''));
      }
      return { ok: true, status: 200, text: async () => JSON.stringify({ id: 're_test' }) };
    }
    return { ok: false, status: 404, text: async () => '' };
  };
  try {
    const out = await runHandler(handler, { method: 'POST', body: BODY });
    assert.equal(out.status, 200);
    assert.ok(operatorBodies.length >= 1);
    assert.doesNotMatch(operatorBodies[0], /CALCULATOR/);
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('B4: hanging Resend fetch → handler <12s, row stored, email_status failed, HTTP 200', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  const inserts = [];
  const updates = [];
  let fetchCalls = 0;
  useOkStore(inserts, updates);
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('api.resend.com')) {
      fetchCalls += 1;
      // Hang until AbortController aborts (mirrors a stuck Resend).
      return await new Promise((resolve, reject) => {
        const signal = init?.signal;
        if (!signal) return; // never resolve without abort
        if (signal.aborted) {
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          return;
        }
        signal.addEventListener(
          'abort',
          () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
          { once: true },
        );
      });
    }
    return { ok: false, status: 404, text: async () => '' };
  };
  const t0 = performance.now();
  try {
    const out = await runHandler(handler, { method: 'POST', body: BODY });
    const elapsedMs = performance.now() - t0;
    assert.equal(out.status, 200);
    assert.equal(out.json.ok, true);
    assert.equal(out.json.stored, true);
    assert.equal(out.json.email_status, 'failed');
    assert.equal(inserts.length, 1);
    assert.equal(updates[0]?.status, 'failed');
    assert.ok(elapsedMs < 12_000, `handler must finish under 12s (got ${elapsedMs.toFixed(0)}ms)`);
    // Parallel visitor+operator; hang consumes budget so retry should not run (remaining < 2500).
    assert.ok(fetchCalls <= 2, `expected ≤2 Resend calls without retry (got ${fetchCalls})`);
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('B3: after successful submit, hide #calculator-summary-wrap (app.js)', () => {
  const app = read('assets/app.js');
  const idxReset = app.indexOf('req.reset()');
  assert.ok(idxReset > -1, 'req.reset present');
  const after = app.slice(idxReset, idxReset + 280);
  assert.match(after, /calculator-summary-wrap/);
  assert.match(after, /\.hidden\s*=\s*true/);
  assert.match(read('request.html'), /id="calculator-summary-wrap"/);
});

test('B4 budget constants present in api/request.js', () => {
  const src = read('api/request.js');
  assert.match(src, /EMAIL_PHASE_MS\s*=\s*9000/);
  assert.match(src, /remainingMs\(\)\s*>=\s*2500/);
  assert.match(src, /timeoutMs/);
  assert.match(src, /RESEND_API_KEY/);
  assert.match(src, /FROM_EMAIL/);
  assert.match(src, /OPERATOR_EMAIL/);
});
