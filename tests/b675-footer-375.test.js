/**
 * BACKLOG-675 — superseded by BACKLOG-678 (exclusive padding hits).
 * Keep file so suite discovers the r3 contract.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(ROOT, 'assets/app.css'), 'utf8');

test('BACKLOG-675→678: no overlapping 44px ::before hit', () => {
  assert.doesNotMatch(css, /height:\s*max\(100%,\s*44px\)/);
  assert.match(
    css,
    /\.entry-footer-nav\.entry-footer-nav--inline a::before,[\s\S]*?content:\s*none/s,
  );
});

test('BACKLOG-675→678: text gap via padding (gap:0) on compact inline footer', () => {
  assert.match(
    css,
    /@media \(max-width:860px\)[\s\S]*?\.entry-footer-nav\.entry-footer-nav--inline\{[^}]*gap:\s*0/s,
  );
  assert.match(
    css,
    /@media \(max-width:767px\)[\s\S]*?\.entry-footer-nav--inline\{[^}]*gap:\s*0/s,
  );
});
