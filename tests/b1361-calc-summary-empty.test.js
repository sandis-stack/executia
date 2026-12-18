/**
 * BACKLOG-1361 / CTO-D2362 — no empty "From the calculator." on /request.
 * Summary only when people/annualLoss/hours exist; empty calcSummary never labels mail.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildOperatorEmail } from '../api/request.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('D2362 (1): bootstrap only setCalculatorSummary when hasFigure', () => {
  const src = read('assets/public-funnel-bootstrap.js');
  assert.match(src, /if\s*\(\s*hasFigure\s*\)\s*setCalculatorSummary\(/);
  assert.doesNotMatch(src, /setCalculatorSummary\(\s*form\s*,\s*line\s*\)\s*;/);
});

test('D2362 (2): public-funnel prefillRequestForm returns when no parts', () => {
  const src = read('assets/public-funnel.js');
  const prefill = src.match(
    /function\s+prefillRequestForm\s*\([\s\S]*?\n\}\n\n\/\*\* BACKLOG-731/,
  );
  assert.ok(prefill, 'prefillRequestForm block found');
  const block = prefill[0];
  const partsIdx = block.indexOf('if (!parts.length) return;');
  const lineIdx = block.indexOf('From the calculator: ');
  assert.ok(partsIdx >= 0, 'early return when !parts.length');
  assert.ok(lineIdx > partsIdx, 'return precedes From the calculator: line');
});

test('D2362 (3): buildOperatorEmail with empty calcSummary has 0 × From the calculator', () => {
  const mail = buildOperatorEmail({
    company: 'Acme AS',
    name: 'Ada Lovelace',
    email: 'ada@test.local',
    process: 'Supplier invoices and payments',
    whatWentWrong: 'Duplicate supplier payment',
    volume: '80',
    calcSummary: '',
    requestId: '1532d70d-aaaa-bbbb-cccc-ddddeeee0001',
    receivedAtIso: '2026-12-14T05:45:14.393Z',
  });
  assert.equal((mail.text.match(/From the calculator/g) || []).length, 0);
  assert.equal((mail.html.match(/From the calculator/g) || []).length, 0);
});
