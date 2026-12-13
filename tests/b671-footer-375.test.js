/**
 * BACKLOG-671 — 375 footer shared left edge + wrap; gap model updated in #678.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(ROOT, 'assets/app.css'), 'utf8');

test('BACKLOG-671 mobile footer: shared inset + max height', () => {
  assert.match(
    css,
    /@media \(max-width:767px\)[\s\S]*?\.entry-footer-inner--compact\{[^}]*margin-left:\s*20px/s,
  );
  assert.match(
    css,
    /@media \(max-width:767px\)[\s\S]*?\.entry-footer-inner--compact\{[^}]*max-height:\s*300px/s,
  );
});

test('BACKLOG-671→678 touch media: exclusive padding hits (gap:0)', () => {
  assert.match(
    css,
    /@media \(max-width:860px\)[\s\S]*?\.entry-footer-nav\.entry-footer-nav--inline\{[^}]*gap:\s*0/s,
  );
  assert.match(
    css,
    /@media \(max-width:860px\)[\s\S]*?\.entry-footer-nav\.entry-footer-nav--inline a\{[^}]*min-width:\s*24px/s,
  );
});

test('BACKLOG-671 mobile footer links stay flex-wrap inline (no orphan column)', () => {
  assert.match(
    css,
    /@media \(max-width:767px\)[\s\S]*?\.entry-footer-nav--inline\{[^}]*flex-wrap:\s*wrap/s,
  );
  assert.match(
    css,
    /@media \(max-width:767px\)[\s\S]*?\.entry-footer-nav--inline\{[^}]*justify-content:\s*flex-start/s,
  );
});
