/**
 * BACKLOG-724 W3/W4/W5 — calculator wrap, purge predicate, byte oversize gate.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

test('W3: calculator-summary is textarea (wraps); CSS allows wrap', () => {
  for (const page of ['pilot.html', 'request.html']) {
    const html = read(page);
    assert.match(html, /<textarea[^>]*id="calculator-summary"/);
    assert.doesNotMatch(html, /<input[^>]*id="calculator-summary"/);
  }
  const css = read('assets/app.css');
  assert.match(css, /#calculator-summary\.input[\s\S]*overflow-wrap:\s*anywhere/);
});

test('W4: purge dry-run has no ALTER; missing column exit 2; DELETE returns own count', () => {
  const purge = read('scripts/purge-pilot-requests.mjs');
  assert.doesNotMatch(purge, /ALTER TABLE/);
  assert.match(purge, /MISSING_COLUMN/);
  assert.match(purge, /process\.exit\(2\)/);
  assert.match(purge, /WITH deleted AS/);
  assert.match(purge, /RETURNING 1/);
  assert.match(purge, /APPLIED deleted=/);
  assert.match(purge, /ensure-pilot-requests-table/);
});

test('W4: shouldPurgePilotRequest fixed-clock behaviour', async () => {
  const { shouldPurgePilotRequest } = await import(
    pathToFileURL(join(ROOT, 'scripts/purge-pilot-requests.mjs')).href
  );
  const now = Date.parse('2026-11-22T12:00:00.000Z');
  // ~23 months before now → keep
  assert.equal(
    shouldPurgePilotRequest(
      { created_at: '2024-12-22T12:00:00.000Z', pilot_started_at: null },
      now,
    ),
    false,
  );
  // ~25 months before now → delete
  assert.equal(
    shouldPurgePilotRequest(
      { created_at: '2024-10-22T12:00:00.000Z', pilot_started_at: null },
      now,
    ),
    true,
  );
  // 25 months but pilot_started_at set → keep
  assert.equal(
    shouldPurgePilotRequest(
      {
        created_at: '2024-10-22T12:00:00.000Z',
        pilot_started_at: '2025-01-01T00:00:00.000Z',
      },
      now,
    ),
    false,
  );
  // Exact 24-month boundary → keep
  assert.equal(
    shouldPurgePilotRequest(
      { created_at: '2024-11-22T12:00:00.000Z', pilot_started_at: null },
      now,
    ),
    false,
  );
  // Honeypot uses the same age rule (field ignored by predicate)
  assert.equal(
    shouldPurgePilotRequest(
      { created_at: '2024-10-22T12:00:00.000Z', pilot_started_at: null },
      now,
    ),
    true,
  );
});

test('W5: client byte check before fetch; maxlength 14000 char cap', () => {
  const app = read('assets/app.js');
  assert.match(app, /TextEncoder/);
  assert.match(app, /16384/);
  assert.match(app, /Your message is too long/);
  assert.match(read('pilot.html'), /maxlength="14000"/);
  assert.match(read('request.html'), /maxlength="14000"/);
});

test('W5: 9000 ø UTF-8 bytes in JSON > 16384; 14000 ASCII under 16384 alone', () => {
  const enc = new TextEncoder();
  const payloadO = JSON.stringify({
    context: 'ø'.repeat(9000),
    name: 't',
    email: 'a@b.c',
  });
  assert.ok(enc.encode(payloadO).length > 16384);
  // Char maxlength 14000 alone does not exceed 16384 for ASCII context-only JSON —
  // byte gate still needed for multi-byte; full form fields can push ASCII over.
  const payloadAscii = JSON.stringify({ context: 'a'.repeat(14000) });
  assert.ok(enc.encode(payloadAscii).length < 16384);
  const payloadAsciiForm = JSON.stringify({
    context: 'a'.repeat(14000),
    name: 'x'.repeat(200),
    email: 'y'.repeat(200),
    company: 'z'.repeat(200),
  });
  assert.ok(enc.encode(payloadAsciiForm).length > 16384);
});
