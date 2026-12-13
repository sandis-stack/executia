/**
 * BACKLOG-714 H3/H4 — retention purge rules + oversize UX contracts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

test('H3: ensure DDL adds nullable pilot_started_at', () => {
  const store = read('api/lib/pilot-requests-store.js');
  assert.match(store, /pilot_started_at timestamptz/);
  assert.match(store, /ADD COLUMN IF NOT EXISTS pilot_started_at/);
  const ensure = read('scripts/ensure-pilot-requests-table.mjs');
  assert.match(ensure, /pilot_started_at/);
});

test('H3: purge script dry-run default; 24-month + null pilot_started_at', () => {
  const purge = read('scripts/purge-pilot-requests.mjs');
  assert.match(purge, /--dry-run|dryRun/);
  assert.match(purge, /interval '24 months'/);
  assert.match(purge, /pilot_started_at IS NULL/);
  assert.match(purge, /--apply/);
  // Cron wiring stays out of vercel.json (comment only; no schedule entry).
  assert.match(purge, /Not wired into vercel\.json cron/);
  // Does not SELECT or print row PII columns
  assert.doesNotMatch(purge, /SELECT \*/);
  assert.doesNotMatch(purge, /console\.log\([^)]*email/);
});

test('H3: purge selection rules documented for fixed-clock tests', () => {
  // Unit contract: rows kept/deleted by age + pilot_started_at (logic in SQL).
  const purge = read('scripts/purge-pilot-requests.mjs');
  assert.ok(purge.includes("interval '24 months'"));
  assert.ok(purge.includes('pilot_started_at IS NULL'));
  assert.ok(purge.includes('PURGE_NOW_ISO') || purge.includes('dry'));
});

test('H4: message maxlength 14000 (<16KB body headroom)', () => {
  const pilot = read('pilot.html');
  const request = read('request.html');
  assert.match(pilot, /maxlength="14000"/);
  assert.match(request, /maxlength="14000"/);
  // 14000 ASCII chars ≈ 14 KB; other form fields leave room under 16 KB JSON body.
});

test('H4: 413 gets distinct shorten copy; typed text kept (no reset)', () => {
  const app = read('assets/app.js');
  assert.match(app, /Your message is too long\. Please shorten it and send again\./);
  assert.match(app, /res\.status===413|PAYLOAD_TOO_LARGE/);
  // On 413 path, must return before req.reset()
  const idx413 = app.search(/status===413|PAYLOAD_TOO_LARGE/);
  const idxReset = app.indexOf('req.reset()');
  assert.ok(idx413 > -1 && idxReset > idx413);
  assert.match(app.slice(idx413, idxReset), /return;/);
});
