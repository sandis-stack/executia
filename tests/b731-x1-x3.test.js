import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sizeCalculatorSummaryTextarea } from '../assets/public-funnel.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p), 'utf8');

test('X1: CSS field-sizing content + no y-scroll; sizing helper exported', () => {
  // D968g3 — calculator summary rules live in execution-value-calculator.css (page blocking sheet).
  const css = read('assets/execution-value-calculator.css');
  assert.match(css, /#calculator-summary\.input[\s\S]*field-sizing:\s*content/);
  assert.match(css, /#calculator-summary\.input[\s\S]*overflow-y:\s*hidden/);
  assert.equal(typeof sizeCalculatorSummaryTextarea, 'function');
  // Fake textarea in jsdom-less env: only check it no-ops on non-textarea
  sizeCalculatorSummaryTextarea(null);
  sizeCalculatorSummaryTextarea({ tagName: 'INPUT' });
  const el = {
    tagName: 'TEXTAREA',
    style: { height: '', fieldSizing: '', overflowY: '' },
    scrollHeight: 48,
    clientHeight: 48,
    offsetHeight: 50,
  };
  sizeCalculatorSummaryTextarea(el);
  assert.equal(el.style.fieldSizing, 'fixed');
  assert.equal(el.style.height, '48px');
});

test('X1: pilot/request textarea rows=1; bootstrap sizes on set', () => {
  for (const page of ['pilot.html', 'request.html']) {
    const html = read(page);
    assert.match(html, /id="calculator-summary"[^>]*rows="1"/);
  }
  const boot = read('assets/public-funnel-bootstrap.js');
  assert.match(boot, /sizeCalculatorSummaryTextarea/);
  const mod = read('assets/public-funnel.js');
  assert.match(mod, /sizeCalculatorSummaryTextarea/);
});

test('X3: legal line segments nowrap in brand + CSS + SSR footer', () => {
  const brand = read('assets/platform-brand.js');
  assert.match(brand, /entry-footer-legal-seg/);
  assert.match(brand, /Lerkeveien 6B, 4314 Sandnes, Norway/);
  const css = read('assets/app.css');
  assert.match(css, /\.entry-footer-legal-seg\s*\{[^}]*white-space:\s*nowrap/s);
  const index = read('index.html');
  assert.match(index, /entry-footer-legal-seg/);
  assert.match(index, /4314 Sandnes, Norway/);
});
