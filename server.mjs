import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { cached } from './lib/cache.mjs';
import { fetchInfo, fetchStream } from './lib/npo.mjs';
import { deriveNow } from './lib/now.mjs';

const PORT = Number(process.env.PORT ?? 2000);
// Lokaal alleen op deze computer; op Render (zet zelf RENDER) moet de server van buiten bereikbaar zijn.
const HOST = process.env.HOST ?? (process.env.RENDER ? '0.0.0.0' : '127.0.0.1');
const file = (p) => readFile(new URL(p, import.meta.url));

const chartRaw = await file('data/top2000-2026.json');
const chart = JSON.parse(chartRaw);

const getInfo = cached(fetchInfo, 10_000);
const getStream = cached(async () => fetchStream((await getInfo()).value), 10 * 60_000);

// Vaste lijst: alleen deze bestanden zijn opvraagbaar.
const HTML = 'text/html; charset=utf-8', JS = 'text/javascript; charset=utf-8', JSON_ = 'application/json; charset=utf-8';
const files = Object.fromEntries(await Promise.all([
  ['/', 'public/index.html', HTML, 'no-cache'],
  ['/style.css', 'public/style.css', 'text/css; charset=utf-8', 'no-cache'],
  ['/app.js', 'public/app.js', JS, 'no-cache'],
  ['/search.js', 'public/search.js', JS, 'no-cache'],
  ['/favicon.svg', 'public/favicon.svg', 'image/svg+xml', 'max-age=86400'],
  ['/vendor/hls.min.js', 'public/vendor/hls.min.js', JS, 'max-age=86400'],
  ...['barlow', 'barlow-ext', 'source-sans', 'source-sans-ext']
    .map((f) => [`/fonts/${f}.woff2`, `public/fonts/${f}.woff2`, 'font/woff2', 'max-age=604800']),
  ['/api/chart', 'data/top2000-2026.json', JSON_, 'max-age=300'],
].map(async ([url, path, type, cache]) => {
  const body = await file(path);
  return [url, { body, gz: type === 'font/woff2' ? null : gzipSync(body), type, cache }];
})));

const CSP = [
  "default-src 'self'", "img-src 'self' https: data:", "media-src 'self' blob: data: https://*.npox.nl",
  "connect-src 'self' https://*.npox.nl", "worker-src 'self' blob:", "object-src 'none'",
  "base-uri 'none'", "frame-ancestors 'self'",
].join('; ');

function sendJson(res, status, data) {
  res.writeHead(status, { 'content-type': JSON_, 'cache-control': 'no-store' }).end(JSON.stringify(data));
}

const api = {
  async '/api/now'() {
    const { value, at, stale } = await getInfo();
    return { ...deriveNow(value, chart, Date.now()), fetchedAt: at, stale, serverTime: Date.now() };
  },
  // ?fresh=1 na een afspeelfout: nieuwe URL, maar hooguit eens per 15 s bij NPO opgevraagd.
  async '/api/stream'(url) {
    const { value } = await getStream(url.searchParams.has('fresh') ? { maxAge: 15_000 } : {});
    return { url: value };
  },
};

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.setHeader('content-security-policy', CSP);
  res.setHeader('x-content-type-options', 'nosniff');
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Alleen GET' });

  if (Object.hasOwn(api, url.pathname)) {
    try {
      return sendJson(res, 200, await api[url.pathname](url));
    } catch (e) {
      console.error(new Date().toISOString(), url.pathname, e.message);
      return sendJson(res, 502, { error: 'NPO is nu niet bereikbaar' });
    }
  }
  if (!Object.hasOwn(files, url.pathname)) return sendJson(res, 404, { error: 'Niet gevonden' });
  const f = files[url.pathname];
  const gz = f.gz && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  res.writeHead(200, {
    'content-type': f.type, 'cache-control': f.cache, vary: 'accept-encoding',
    ...(gz && { 'content-encoding': 'gzip' }),
  }).end(req.method === 'HEAD' ? undefined : gz ? f.gz : f.body);
}).listen(PORT, HOST, () => console.log(`Top 2000 hub: http://${HOST}:${PORT}`));
