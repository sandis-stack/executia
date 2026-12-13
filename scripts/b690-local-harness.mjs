/**
 * BACKLOG-690 — local website harness (no Vercel login, no env values).
 * Static files + vercel.json redirects + api/*.js handlers.
 * Optional: HARNESS_SCENARIO=success|db-down|mail-down|both-down for /api/request mocks.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { usePilotStoreForTests, resetPilotStoreForTests } from '../api/lib/pilot-requests-store.js';
 // API mocks/handlers loaded from tip (API_ROOT); static+redirects from HARNESS_ROOT.

const ROOT = path.resolve(process.env.HARNESS_ROOT || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const PORT = Number(process.env.PORT || 6690);
const HOST = process.env.HOST || '127.0.0.1';
const SCENARIO = process.env.HARNESS_SCENARIO || 'success';
const API_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); // handlers always from tip tree

const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webp': 'image/webp',
};

function applyScenarioMocks() {
  resetPilotStoreForTests();
  const prevFetch = globalThis.fetch;
  if (SCENARIO === 'success') {
    process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'harness-test-key';
    usePilotStoreForTests({
      ensureSchema: async () => ({ ok: true }),
      insert: async (row) => ({ ok: true, id: row.id || 'harness' }),
      updateEmailStatus: async () => ({ ok: true }),
      databaseUrlPresent: () => true,
    });
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('api.resend.com')) {
        return { ok: true, status: 200, text: async () => '{}' };
      }
      return prevFetch ? prevFetch(url, init) : { ok: false, status: 404, text: async () => '' };
    };
  } else if (SCENARIO === 'db-down') {
    process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'harness-test-key';
    usePilotStoreForTests({
      ensureSchema: async () => ({ ok: false, error: 'DB_UNAVAILABLE' }),
      insert: async () => ({ ok: false, error: 'DB_UNAVAILABLE' }),
      updateEmailStatus: async () => ({ ok: false }),
      databaseUrlPresent: () => true,
    });
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('api.resend.com')) {
        return { ok: true, status: 200, text: async () => '{}' };
      }
      return prevFetch ? prevFetch(url, init) : { ok: false, status: 404, text: async () => '' };
    };
  } else if (SCENARIO === 'mail-down') {
    process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'harness-test-key';
    usePilotStoreForTests({
      ensureSchema: async () => ({ ok: true }),
      insert: async (row) => ({ ok: true, id: row.id || 'harness' }),
      updateEmailStatus: async () => ({ ok: true }),
      databaseUrlPresent: () => true,
    });
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('api.resend.com')) {
        return { ok: false, status: 500, text: async () => '{"error":"mail"}' };
      }
      return prevFetch ? prevFetch(url, init) : { ok: false, status: 404, text: async () => '' };
    };
  } else if (SCENARIO === 'both-down') {
    process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 'harness-test-key';
    usePilotStoreForTests({
      ensureSchema: async () => ({ ok: false, error: 'DB_UNAVAILABLE' }),
      insert: async () => ({ ok: false, error: 'DB_UNAVAILABLE' }),
      updateEmailStatus: async () => ({ ok: false }),
      databaseUrlPresent: () => true,
    });
    globalThis.fetch = async (url, init) => {
      if (String(url).includes('api.resend.com')) {
        return { ok: false, status: 500, text: async () => '{"error":"mail"}' };
      }
      return prevFetch ? prevFetch(url, init) : { ok: false, status: 404, text: async () => '' };
    };
  }
}

applyScenarioMocks();

const geoHandler = (await import(pathToFileURL(path.join(API_ROOT, 'api/geo.js')).href)).default;
const requestHandler = (await import(pathToFileURL(path.join(API_ROOT, 'api/request.js')).href)).default;

function matchRoute(pathname) {
  for (const route of vercel.routes || []) {
    const re = new RegExp(route.src);
    if (!re.test(pathname)) continue;
    if (route.has) continue; // host-gated — skip on local
    if (route.status && route.headers?.Location) {
      let loc = route.headers.Location;
      // rewrite absolute executia.io → local path for harness
      loc = loc.replace(/^https:\/\/executia\.io/, '');
      if (loc.startsWith('https://life.executia.io')) {
        return { redirect: 308, location: '/life-external' };
      }
      if (!loc.startsWith('/')) loc = '/' + loc;
      return { redirect: route.status, location: loc || '/' };
    }
    if (route.dest) {
      return { dest: route.dest };
    }
  }
  return null;
}

function safeJoin(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  const cleaned = decoded.replace(/^\/+/, '');
  const abs = path.normalize(path.join(ROOT, cleaned || 'index.html'));
  if (!abs.startsWith(ROOT)) return null;
  return abs;
}

function sendFile(res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  if (!raw.length) return { raw, json: null, text: '' };
  const text = raw.toString('utf8');
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* form */
  }
  return { raw, json, text };
}

function vercelRes(nodeRes) {
  return {
    statusCode: 200,
    setHeader(k, v) {
      nodeRes.setHeader(k, v);
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      if (!nodeRes.headersSent) {
        nodeRes.writeHead(this.statusCode, {
          'Content-Type': 'application/json; charset=utf-8',
        });
      }
      nodeRes.end(JSON.stringify(payload));
      return this;
    },
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    let pathname = url.pathname;

    // API
    if (pathname === '/api/geo' || pathname === '/api/geo/') {
      const vres = vercelRes(res);
      await geoHandler(
        { method: req.method, headers: req.headers, query: Object.fromEntries(url.searchParams) },
        vres,
      );
      if (!res.writableEnded) res.end();
      return;
    }
    if (pathname === '/api/request' || pathname === '/api/request/') {
      const body = await readBody(req);
      const vres = vercelRes(res);
      await requestHandler(
        {
          method: req.method,
          headers: req.headers,
          body: body.json || {},
        },
        vres,
      );
      if (!res.writableEnded) res.end();
      return;
    }

    const hit = matchRoute(pathname);
    if (hit?.redirect) {
      res.writeHead(hit.redirect, { Location: hit.location });
      res.end();
      return;
    }
    if (hit?.dest) {
      if (hit.dest.endsWith('.js') && hit.dest.startsWith('/api/')) {
        // already handled above for request
        pathname = hit.dest;
      } else {
        const file = safeJoin(hit.dest);
        if (file) return sendFile(res, file);
      }
    }

    // HEAD for assets (video probe)
    if (req.method === 'HEAD') {
      const file = safeJoin(pathname === '/' ? '/index.html' : pathname);
      if (file && fs.existsSync(file) && fs.statSync(file).isFile()) {
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'Content-Length': fs.statSync(file).size,
        });
        res.end();
        return;
      }
      res.writeHead(404);
      res.end();
      return;
    }

    const file = safeJoin(pathname === '/' ? '/index.html' : pathname);
    if (!file) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    // extensionless → .html
    if (!path.extname(file) && !fs.existsSync(file)) {
      const html = file + '.html';
      if (fs.existsSync(html)) return sendFile(res, html);
    }
    sendFile(res, file);
  } catch (e) {
    console.error('HARNESS_ERR', e);
    if (!res.headersSent) res.writeHead(500);
    res.end('Harness error');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`b690-harness http://${HOST}:${PORT} scenario=${SCENARIO}`);
});
