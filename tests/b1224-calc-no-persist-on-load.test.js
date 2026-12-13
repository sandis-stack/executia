/**
 * BACKLOG-1224 / CTO-D2259 — calculator must not persist/notify until the visitor acts.
 * Source-level (module is DOM-bound; initCalculator is not exported for node).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const calc = readFileSync(join(root, 'assets/execution-value-calculator.js'), 'utf8');

test('D2259: initCalculator declares visitorTouched = false', () => {
  assert.match(
    calc,
    /function initCalculator\s*\([^)]*\)\s*\{[\s\S]*?let visitorTouched\s*=\s*false\s*;/,
  );
});

test('D2259: exactly four visitor handlers set visitorTouched = true first', () => {
  // bandGroup click
  assert.match(
    calc,
    /bandGroup\?\.addEventListener\(\s*'click'\s*,\s*\([^)]*\)\s*=>\s*\{\s*visitorTouched\s*=\s*true\s*;/,
  );
  // currencySelect change
  assert.match(
    calc,
    /currencySelect\?\.addEventListener\(\s*'change'\s*,\s*\(\)\s*=>\s*\{\s*visitorTouched\s*=\s*true\s*;/,
  );
  // smallForm input
  assert.match(
    calc,
    /smallForm\?\.addEventListener\(\s*'input'\s*,\s*\([^)]*\)\s*=>\s*\{\s*visitorTouched\s*=\s*true\s*;/,
  );
  // smallForm change (must not be bare `render`)
  assert.match(
    calc,
    /smallForm\?\.addEventListener\(\s*'change'\s*,\s*\(\)\s*=>\s*\{\s*visitorTouched\s*=\s*true\s*;\s*render\(\)\s*;\s*\}\)/,
  );
  assert.equal(
    /smallForm\?\.addEventListener\(\s*'change'\s*,\s*render\s*\)/.test(calc),
    false,
    'change listener must not be bare render',
  );
});

test('D2259: persistExecutionValue + notifyFunnelUpdate only inside if (visitorTouched)', () => {
  // Capture the render() body up to the next top-level function/handler after render
  const renderMatch = calc.match(
    /function render\s*\(\s*\)\s*\{([\s\S]*?)\n  \}\n\n  bandGroup/,
  );
  assert.ok(renderMatch, 'render() body found');
  const body = renderMatch[1];
  assert.equal((body.match(/persistExecutionValue\s*\(/g) || []).length, 1);
  assert.equal((body.match(/notifyFunnelUpdate\s*\(/g) || []).length, 1);
  assert.match(
    body,
    /if\s*\(\s*visitorTouched\s*\)\s*\{[\s\S]*persistExecutionValue\s*\([\s\S]*notifyFunnelUpdate\s*\(\s*\)\s*;[\s\S]*\}/,
  );
  // Strip the gated block (brace-balanced from if (visitorTouched)) then assert no leftover calls
  const start = body.search(/if\s*\(\s*visitorTouched\s*\)\s*\{/);
  assert.ok(start >= 0);
  const open = body.indexOf('{', start);
  let depth = 0;
  let end = -1;
  for (let i = open; i < body.length; i++) {
    if (body[i] === '{') depth += 1;
    else if (body[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  assert.ok(end > open);
  const ungated = body.slice(0, start) + body.slice(end);
  assert.equal(/persistExecutionValue\s*\(/.test(ungated), false);
  assert.equal(/notifyFunnelUpdate\s*\(/.test(ungated), false);
});
