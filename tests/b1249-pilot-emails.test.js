/**
 * BACKLOG-1249 / D2274 — visitor + operator pilot e-mail copy, text/plain, Reply-To, header safety.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import handler, {
  buildVisitorEmail,
  buildOperatorEmail,
  sanitizeHeaderValue,
  formatReceivedOslo,
} from '../api/request.js';
import {
  resetPilotStoreForTests,
  usePilotStoreForTests,
} from '../api/lib/pilot-requests-store.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const evidenceDir =
  '/Users/sandis/EXECUTIA/00_COMMAND/BRIDGE/scratch/b1249-evidence/r1';

const FULL = {
  organization: 'Acme AS',
  operator: 'Ada Lovelace',
  email: 'ada@test.local',
  sector: 'Supplier invoices and payments',
  context: 'Duplicate supplier payment',
  outcome: '80',
  calculator_summary: 'About 40 hours / year · ~120 000 kr',
};

function runHandler(handlerFn, { method, body }) {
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
    handlerFn({ method, body, headers: { 'user-agent': 'TestAgent/1.0' } }, res);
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

test('A1 visitor full: literals, What you sent rows, Reply-To, text/plain', () => {
  const mail = buildVisitorEmail({
    name: 'Ada Lovelace',
    process: 'Supplier invoices and payments',
    company: 'Acme AS',
    whatWentWrong: 'Duplicate supplier payment',
    volume: '80',
    calcSummary: 'About 40 hours / year · ~120 000 kr',
    requestId: '1532d70d-aaaa-bbbb-cccc-ddddeeee0001',
  });
  assert.equal(mail.subject, 'Your EXECUTIA pilot request');
  assert.equal(mail.replyTo, 'control@executia.io');
  assert.match(mail.html, /Thank you, Ada Lovelace\./);
  assert.match(
    mail.html,
    /We received your request to check one process: Supplier invoices and payments\./,
  );
  assert.match(
    mail.html,
    /Within 48 hours you will get a written reply with a proposed scope, timeline and price\. Nothing starts until you agree to it in writing, and no calls are needed\./,
  );
  assert.match(mail.html, /What you sent/);
  assert.match(mail.html, /Company:<\/strong>/);
  assert.match(mail.html, /Acme AS/);
  assert.match(mail.html, /Process:<\/strong>/);
  assert.match(mail.html, /What went wrong:<\/strong>/);
  assert.match(mail.html, /Invoices or payments per month:<\/strong>/);
  assert.match(mail.html, /From the calculator:<\/strong>/);
  assert.match(mail.html, /Reference:<\/strong>/);
  assert.match(mail.html, /1532d70d-aaaa-bbbb-cccc-ddddeeee0001/);
  assert.match(mail.html, /To add details or documents, reply to this e-mail\./);
  assert.match(mail.html, /We will never ask for passwords or bank logins\./);
  assert.match(mail.html, /EXECUTIA validates execution before it happens\./);
  assert.match(mail.html, /href="https:\/\/executia\.io"/);
  assert.doesNotMatch(mail.html, /Execution Control Standard/);
  assert.doesNotMatch(mail.html, /ENTRY →/);
  assert.doesNotMatch(mail.html, /EXECUTIA · EXECUTION CONTROL/);
  assert.match(mail.text, /^Thank you, Ada Lovelace\./m);
  assert.match(mail.text, /What you sent/);
  assert.match(mail.text, /Company: Acme AS/);
  assert.match(mail.text, /From the calculator: About 40 hours/);
  assert.match(mail.text, /executia\.io/);
  mkdirSync(evidenceDir, { recursive: true });
  writeFileSync(join(evidenceDir, 'visitor-full.html'), mail.html);
});

test('A1 visitor minimal: empty name → Thank you.; omit empty rows', () => {
  const mail = buildVisitorEmail({
    name: '',
    process: 'Supplier invoices and payments',
    company: 'Acme AS',
    whatWentWrong: 'Check process',
    volume: '',
    calcSummary: null,
    requestId: 'ref-min-1',
  });
  assert.match(mail.html, /<h1[^>]*>Thank you\.<\/h1>/);
  assert.doesNotMatch(mail.html, /Thank you,/);
  assert.doesNotMatch(mail.html, /Invoices or payments per month/);
  assert.doesNotMatch(mail.html, /From the calculator/);
  assert.match(mail.html, /Company:<\/strong>/);
  assert.match(mail.html, /Reference:<\/strong>/);
  assert.match(mail.text, /^Thank you\./m);
  writeFileSync(join(evidenceDir, 'visitor-minimal.html'), mail.html);
});

test('A1 operator full + empty company; Received Oslo; Reply-To visitor', () => {
  const full = buildOperatorEmail({
    company: 'Acme AS',
    name: 'Ada Lovelace',
    email: 'ada@test.local',
    process: 'Supplier invoices and payments',
    whatWentWrong: 'Duplicate supplier payment',
    volume: '80',
    calcSummary: 'About 40 hours / year · ~120 000 kr',
    requestId: '1532d70d-aaaa-bbbb-cccc-ddddeeee0001',
    receivedAtIso: '2026-12-14T05:45:14.393Z',
  });
  assert.equal(
    full.subject,
    'Pilot request — Acme AS — Supplier invoices and payments',
  );
  assert.equal(full.replyTo, 'ada@test.local');
  assert.equal(formatReceivedOslo('2026-12-14T05:45:14.393Z'), '14.12.2026 06:45');
  assert.match(full.html, /Received:<\/strong>.*14\.12\.2026 06:45/);
  assert.match(full.html, /Company:<\/strong>/);
  assert.match(full.html, /Name:<\/strong>/);
  assert.match(full.html, /Work email:<\/strong>/);
  assert.match(full.html, /mailto:ada@test\.local/);
  assert.match(full.html, /From the calculator:<\/strong>/);
  assert.match(full.html, />EXECUTIA®</);
  assert.doesNotMatch(full.html, /ORGANIZATION/);
  assert.doesNotMatch(full.html, /OPERATOR:/);
  assert.doesNotMatch(full.html, /SECTOR/);
  assert.doesNotMatch(full.html, /CONTEXT/);
  assert.match(full.text, /Company: Acme AS/);
  assert.match(full.text, /Received: 14\.12\.2026 06:45/);
  writeFileSync(join(evidenceDir, 'operator-full.html'), full.html);

  const emptyCo = buildOperatorEmail({
    company: '',
    name: 'Ada',
    email: 'ada@test.local',
    process: 'Payroll',
    whatWentWrong: 'Late filings',
    volume: '',
    calcSummary: null,
    requestId: 'ref-empty-co',
    receivedAtIso: '2026-12-14T05:45:14.393Z',
  });
  assert.equal(emptyCo.subject, 'Pilot request — unknown company — Payroll');
  assert.match(emptyCo.html, /Company:<\/strong>.*—/);
  assert.doesNotMatch(emptyCo.html, /From the calculator/);
  writeFileSync(join(evidenceDir, 'operator-empty-company.html'), emptyCo.html);
});

test('A1 CR/LF in company stripped from subject; script escaped', () => {
  const mail = buildOperatorEmail({
    company: 'Acme\r\nAS',
    name: 'Ada',
    email: 'ada@test.local',
    process: 'Invoices',
    whatWentWrong: '<script>alert(1)</script>',
    volume: '10',
    calcSummary: null,
    requestId: 'ref-safe',
    receivedAtIso: '2026-12-14T05:45:14.393Z',
  });
  assert.equal(mail.subject, 'Pilot request — Acme AS — Invoices');
  assert.doesNotMatch(mail.subject, /\r|\n/);
  assert.match(mail.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(mail.html, /<script>alert/);
  assert.equal(sanitizeHeaderValue('a'.repeat(100)).length, 80);
  assert.match(sanitizeHeaderValue('a'.repeat(100)), /…$/);
});

test('A1 handler payloads: Reply-To + text/plain on both Resend bodies', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-key';
  const inserts = [];
  const updates = [];
  const payloads = [];
  useOkStore(inserts, updates);
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('api.resend.com')) {
      payloads.push(JSON.parse(init.body));
      return { ok: true, status: 200, text: async () => JSON.stringify({ id: 're_test' }) };
    }
    return { ok: false, status: 404, text: async () => '' };
  };
  try {
    const out = await runHandler(handler, { method: 'POST', body: FULL });
    assert.equal(out.status, 200);
    assert.equal(payloads.length, 2);
    const visitor = payloads.find((p) => p.subject === 'Your EXECUTIA pilot request');
    const operator = payloads.find((p) => String(p.subject).startsWith('Pilot request —'));
    assert.ok(visitor);
    assert.ok(operator);
    assert.equal(visitor.reply_to, 'control@executia.io');
    assert.equal(operator.reply_to, 'ada@test.local');
    assert.ok(visitor.text && visitor.text.includes('What you sent'));
    assert.ok(operator.text && operator.text.includes('Company: Acme AS'));
    assert.match(visitor.html, /Thank you, Ada Lovelace\./);
    assert.doesNotMatch(visitor.from || '', /ada@test\.local/);
  } finally {
    resetPilotStoreForTests();
    globalThis.fetch = prevFetch;
    if (prevKey == null) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevKey;
  }
});

test('A2 grep: banned jargon/labels absent from api/', () => {
  const apiDir = join(root, 'api');
  const files = ['request.js'];
  const banned = [
    'Execution Control Standard',
    'ENTRY →',
    'ORGANIZATION',
    'OPERATOR:',
    'SECTOR',
    'CONTEXT',
  ];
  for (const f of files) {
    const src = readFileSync(join(apiDir, f), 'utf8');
    for (const b of banned) {
      assert.equal(src.includes(b), false, `${f} must not contain ${b}`);
    }
  }
});
