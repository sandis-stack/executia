/** BACKLOG-658 / #665B — orphan redirects + F1 legacy/approved 308s; no execution.executia.io in served code. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

const ORPHANS = [
  'pilot-mode.html',
  'execution.html',
  'index.legacy.html',
  'analysis.html',
  'proposal.html',
  'pilot-approved.html',
];

test('orphan HTML files are gone from site root', () => {
  for (const f of ORPHANS) {
    assert.equal(existsSync(join(root, f)), false, f);
  }
});

test('vercel.json 308s orphans + F1 entry/legacy + pilot/approved (one-line routes)', () => {
  const v = read('vercel.json');
  assert.match(v, /pilot-mode/);
  assert.match(v, /analysis/);
  assert.match(v, /proposal/);
  assert.match(v, /"status": 308/);
  assert.match(v, /Location": "https:\/\/executia\.io\/pilot"/);
  assert.match(v, /Location": "https:\/\/executia\.io\/engine"/);
  // F1
  assert.match(v, /\^\/entry\/legacy/);
  assert.match(v, /\^\/pilot\/approved/);
  assert.doesNotMatch(v, /entry\/legacy.*"dest": "\/index\.legacy\.html"/);
  assert.doesNotMatch(v, /pilot\/approved.*"dest": "\/pilot-approved\.html"/);
  // F2 — keep compact one-route-per-line (no multi-line route objects with bare "src": on its own indented line style flood)
  const multilineRouteObjects = (v.match(/\n\s+\{\n\s+"src":/g) || []).length;
  assert.equal(multilineRouteObjects, 0, 'vercel routes must stay one-route-per-line');
});

test('served assets/api have no execution.executia.io except vercel host redirect', () => {
  const vercel = read('vercel.json');
  assert.match(vercel, /execution\.executia\.io/);
  const app = read('assets/app.js');
  assert.doesNotMatch(app, /execution\.executia\.io/);
  const api = read('api/request.js');
  assert.doesNotMatch(api, /execution\.executia\.io/);
});
