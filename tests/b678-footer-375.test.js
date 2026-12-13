/**
 * BACKLOG-678 — exclusive ≥24px footer tap targets (padding boxes, not overlapping ::before).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(ROOT, 'assets/app.css'), 'utf8');

test('BACKLOG-678 mobile inline footer: gap 0 + half-gap padding ≥24 hit', () => {
  const nav = css.match(
    /@media \(max-width:860px\)[\s\S]*?\.entry-footer-nav\.entry-footer-nav--inline\{[^}]+\}/s,
  )?.[0];
  assert.ok(nav, '860 inline nav rule');
  assert.match(nav, /gap:\s*0/);
  assert.match(nav, /margin-left:\s*-8px/);

  const link = css.match(
    /@media \(max-width:860px\)[\s\S]*?\.entry-footer-nav\.entry-footer-nav--inline a\{[^}]+\}/s,
  )?.[0];
  assert.ok(link, '860 inline link rule');
  assert.match(link, /padding:\s*4px 8px/);
  assert.match(link, /min-height:\s*24px/);
  assert.match(link, /min-width:\s*24px/);
  assert.match(link, /line-height:\s*16px/);
});

test('BACKLOG-678 disables overlapping ::before/::after hit layers', () => {
  assert.match(
    css,
    /\.entry-footer-nav\.entry-footer-nav--inline a::before,[\s\S]*?content:\s*none/s,
  );
  assert.doesNotMatch(css, /height:\s*max\(100%,\s*44px\)/);
});

test('BACKLOG-678 keeps shared left inset + ≤300px on compact footer', () => {
  assert.match(
    css,
    /@media \(max-width:767px\)[\s\S]*?\.entry-footer-inner--compact\{[^}]*margin-left:\s*20px/s,
  );
  assert.match(
    css,
    /@media \(max-width:767px\)[\s\S]*?\.entry-footer-inner--compact\{[^}]*max-height:\s*300px/s,
  );
});
