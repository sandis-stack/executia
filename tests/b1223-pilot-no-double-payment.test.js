/**
 * BACKLOG-1223 / CTO-D2257 — /pilot without the double-payment story.
 * No public HTML may carry double-payment / €40,000 / Duplicate payment copy;
 * pilot.html has no <video>; example card + steps 1/3 use the outdated-spec story.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const FORBIDDEN = /double-payment|Duplicate payment|paid twice|duplicate payments|€40,000/i;

test('D2257: no root *.html matches double-payment / Duplicate payment / paid twice / duplicate payments / €40,000', () => {
  const files = readdirSync(root).filter((n) => n.endsWith('.html'));
  assert.ok(files.includes('pilot.html') && files.includes('index.html'));
  for (const name of files) {
    const html = read(name);
    assert.doesNotMatch(html, FORBIDDEN, name);
  }
});

test('D2257 pilot.html: no <video>; exact outdated-spec card + steps 1/3', () => {
  const html = read('pilot.html');
  assert.doesNotMatch(html, /<video\b/i);
  assert.match(html, /<h3>Order sent on an outdated specification<\/h3>/);
  assert.match(html, /Steel order approved on specification Rev A · Rev B issued before release/);
  assert.match(html, /Source: purchase order \+ specification Rev B/);
  assert.match(html, /Rule: execute only on the latest approved version/);
  assert.match(
    html,
    /Check before release: “are the facts still the ones that were approved\?”/,
  );
  assert.match(
    html,
    /You choose one process — for example, purchase order → delivery → payment\./,
  );
  assert.match(
    html,
    /We identify concrete risks — orders or payments released on outdated documents, payments without approval, amounts that do not match\./,
  );
});
