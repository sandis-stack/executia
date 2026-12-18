/**
 * BACKLOG-1359 / CTO-D2360 — website truth round 1.
 * LIFE status copy; calculator blank until visitor input; /pilot without duplicate-payment sell;
 * operator mail strips a leading "From the calculator:" from calcSummary.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildOperatorEmail } from '../api/request.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

test('D2360 (a): index.html Owner beta in Norway; not Available now', () => {
  const html = read('index.html');
  assert.match(html, /Owner beta in Norway\./);
  assert.doesNotMatch(html, /available now/i);
  assert.match(
    html,
    /class="hp-app-status"\s+data-status="available">Owner beta in Norway\./,
  );
});

test('D2360 (b): pilot.html has no /duplicate/i; new proof + fit lines', () => {
  const html = read('pilot.html');
  assert.doesNotMatch(html, /duplicate/i);
  assert.match(
    html,
    /Decisions are approved in one system and carried out in another\./,
  );
  assert.match(
    html,
    /proven by an action that was stopped before it ran\./,
  );
  assert.doesNotMatch(
    html,
    /You have had a duplicate or wrong payment before or cannot rule it out\./,
  );
  assert.doesNotMatch(html, /proven by a wrong payment that was stopped\./);
});

test('D2360 (c): calculator first render blank; after touch shows figures (source harness)', () => {
  const calc = read('assets/execution-value-calculator.js');
  // Untouched branch
  assert.match(
    calc,
    /if\s*\(\s*!visitorTouched\s*\)\s*\{[\s\S]*big\.textContent\s*=\s*'—'/,
  );
  assert.match(
    calc,
    /hoursLine\.textContent\s*=\s*'Change any number to your own to see your estimate\.'/,
  );
  assert.match(
    calc,
    /if\s*\(\s*!visitorTouched\s*\)\s*\{[\s\S]*dupAmt\.textContent\s*=\s*'—'[\s\S]*delayAmt\.textContent\s*=\s*'—'/,
  );
  assert.match(
    calc,
    /if\s*\(\s*!visitorTouched\s*\)\s*\{[\s\S]*dupBar\.style\.width\s*=\s*'0'[\s\S]*delayBar\.style\.width\s*=\s*'0'/,
  );
  assert.match(
    calc,
    /if\s*\(\s*!visitorTouched\s*\)\s*\{[\s\S]*formulas\.innerHTML\s*=\s*''/,
  );
  assert.match(
    calc,
    /if\s*\(\s*!visitorTouched\s*\)\s*\{[\s\S]*buildRequestUrl\(\s*\{\s*mode\s*,\s*currency\s*\}\s*\)/,
  );
  // Untouched CTA must not pass people / annualLoss / hoursPerYear
  const untouch = calc.match(
    /if\s*\(\s*!visitorTouched\s*\)\s*\{([\s\S]*?)\n\s*return;\n\s*\}/,
  );
  assert.ok(untouch, 'untouched early-return block found');
  assert.doesNotMatch(untouch[1], /people\s*:/);
  assert.doesNotMatch(untouch[1], /annualLoss\s*:/);
  assert.doesNotMatch(untouch[1], /hoursPerYear\s*:/);
  // After visitor action the figure path remains
  assert.match(
    calc,
    /big\.textContent\s*=\s*moneyDisplay\(\s*result\.display\.annualLoss\s*,\s*currency\s*\)/,
  );
  assert.match(
    calc,
    /hoursLine\.textContent\s*=\s*`\$\{result\.hoursPerYear\.toLocaleString\('en-US'\)\} hours per year/,
  );
  // buildRequestUrl omits figure params when absent
  assert.match(
    calc,
    /if\s*\(\s*state\.people\s*!=\s*null[\s\S]*params\.set\(\s*'people'/,
  );
  assert.match(
    calc,
    /if\s*\(\s*state\.annualLoss\s*!=\s*null[\s\S]*params\.set\(\s*'annualLoss'/,
  );
});

test('D2360 (d): operator mail strips leading From the calculator: (exactly one label)', () => {
  const mail = buildOperatorEmail({
    company: 'Acme AS',
    name: 'Ada',
    email: 'ada@example.com',
    process: 'invoices',
    whatWentWrong: 'late',
    volume: '40',
    calcSummary: 'From the calculator: 5 people · x',
    requestId: 'req-1359',
    receivedAtIso: '2026-12-18T08:00:00.000Z',
  });
  const labelHits = mail.text.match(/From the calculator:/gi) || [];
  assert.equal(labelHits.length, 1, mail.text);
  assert.match(mail.text, /From the calculator: 5 people · x/);
  assert.doesNotMatch(mail.text, /From the calculator: From the calculator:/i);
  const htmlHits = mail.html.match(/From the calculator:/gi) || [];
  assert.equal(htmlHits.length, 1, mail.html);
});
