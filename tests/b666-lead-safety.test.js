/**
 * BACKLOG-666 — honeypot safety + calculator_summary display + footer height.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import handler from '../api/request.js';
import {
  usePilotStoreForTests,
  resetPilotStoreForTests,
} from '../api/lib/pilot-requests-store.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const BODY = {
  organization: 'Acme AS',
  operator: 'Ada',
  email: 'ada@acme.test',
  sector: 'Supplier invoices and payments',
  context: 'Need one process checked',
  source: 'pilot',
};

function runHandler(handlerFn, { method = 'POST', body, headers } = {}) {
  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      headers: {},
      body: null,
      setHeader(k, v) {
        this.headers[k] = v;
      },
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        resolve({ status: this.statusCode, json: payload });
        return this;
      },
    };
    handlerFn(
      { method, body, headers: headers || { 'user-agent': 'TestAgent/1.0' } },
      res,
    );
  });
}

test('F1 forms: honeypot name is hp_ref not website', () => {
  for (const file of ['pilot.html', 'request.html']) {
    const html = read(file);
    assert.match(html, /name="hp_ref"/);
    assert.doesNotMatch(html, /name="website"/);
    assert.match(html, /Leave this field empty/);
    assert.match(html, /autocomplete="off"/);
    assert.match(html, /tabindex="-1"/);
    assert.match(html, /aria-hidden="true"/);
  }
});

test('F1 empty honeypot still stores normally', async () => {
  let inserts = 0;
  let fetchCalls = 0;
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  usePilotStoreForTests({
    ensureSchema: async () => ({ ok: true }),
    insert: async (row) => {
      inserts += 1;
      assert.equal(row.email_status, 'pending');
      return { ok: true, id: row.id };
    },
    updateEmailStatus: async () => ({ ok: true }),
    databaseUrlPresent: () => true,
  });
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return { ok: true, status: 200, text: async () => '{}' };
  };
  try {
    const out = await runHandler(handler, { body: { ...BODY, hp_ref: '' } });
    assert.equal(out.status, 200);
    assert.equal(out.json.ok, true);
    assert.equal(inserts, 1);
    assert.ok(fetchCalls >= 1);
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('F2 calculatorSummaryDisplay wins over calculatorMeta (≤500)', async () => {
  let lastRow = null;
  usePilotStoreForTests({
    ensureSchema: async () => ({ ok: true }),
    insert: async (row) => {
      lastRow = row;
      return { ok: true, id: row.id };
    },
    updateEmailStatus: async () => ({ ok: true }),
    databaseUrlPresent: () => true,
  });
  const prevKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  try {
    const edited = 'From the calculator: 5 people · about 510 000 kr a year · edited by visitor';
    const out = await runHandler(handler, {
      body: {
        ...BODY,
        calculatorSummaryDisplay: edited,
        calculatorMeta: '{"baseline":999,"ignore":true}',
      },
    });
    assert.equal(out.status, 200);
    assert.equal(lastRow.calculator_summary, edited);
    assert.ok(lastRow.calculator_summary.length <= 500);
  } finally {
    resetPilotStoreForTests();
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('F2 falls back to calculatorMeta when display empty', async () => {
  let lastRow = null;
  usePilotStoreForTests({
    ensureSchema: async () => ({ ok: true }),
    insert: async (row) => {
      lastRow = row;
      return { ok: true, id: row.id };
    },
    updateEmailStatus: async () => ({ ok: true }),
    databaseUrlPresent: () => true,
  });
  const prevKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  try {
    const out = await runHandler(handler, {
      body: {
        ...BODY,
        calculatorSummaryDisplay: '   ',
        calculatorMeta: 'meta-only-line',
      },
    });
    assert.equal(out.status, 200);
    assert.equal(lastRow.calculator_summary, 'meta-only-line');
  } finally {
    resetPilotStoreForTests();
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('F3 CSS: 375 footer max-height 300px; nav wraps inline', () => {
  const css = read('assets/app.css');
  assert.match(
    css,
    /@media \(max-width:767px\)[\s\S]*?\.entry-footer-inner--compact\{[^}]*max-height:\s*300px/s,
  );
  assert.match(
    css,
    /@media \(max-width:767px\)[\s\S]*?\.entry-footer-nav--inline\{[^}]*flex-wrap:\s*wrap/s,
  );
});
