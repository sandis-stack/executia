/**
 * BACKLOG-675 — footer 375 text-gap + ::before tap hit (not min-height).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const css = readFileSync(join(ROOT, 'assets/app.css'), 'utf8');

test('BACKLOG-675 inline footer links use ::before 44px hit, not min-height', () => {
  const linkRule = css.match(
    /\.entry-footer-nav\.entry-footer-nav--inline a\{[^}]+\}/,
  )?.[0];
  assert.ok(linkRule, 'inline footer link rule');
  assert.match(linkRule, /min-height:\s*0/);
  assert.doesNotMatch(linkRule, /min-height:\s*44px/);
  const before = css.match(
    /\.entry-footer-nav\.entry-footer-nav--inline a::before\{[^}]+\}/,
  )?.[0];
  assert.ok(before, '::before hit rule');
  assert.match(before, /height:\s*max\(100%,\s*44px\)/);
  assert.match(before, /width:\s*max\(100%,\s*44px\)/);
});

test('BACKLOG-675 keeps 8px 16px gap on compact inline footer', () => {
  assert.match(
    css,
    /@media \(max-width:860px\)[\s\S]*?\.entry-footer-nav\.entry-footer-nav--inline\{[^}]*gap:\s*8px 16px/s,
  );
  assert.match(
    css,
    /@media \(max-width:767px\)[\s\S]*?\.entry-footer-nav--inline\{[^}]*gap:\s*8px 16px/s,
  );
});
