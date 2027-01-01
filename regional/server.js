import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import { createRooms, check } from './rooms.js';

const EXPOSE = 'x-rift-build, x-rift-region, x-rift-pop, x-rift-relay, x-rift-fast, x-rift-resume, x-rift-socket';
const BUILD = 22;
const labels = { cn: 'CN', sg: 'SIN', jp: 'NRT' };
function origin(value) {
  if (!value) return '';
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (value !== url.origin || !(url.protocol === 'https:' || (local && url.protocol === 'http:'))) {
    throw Error('Expected an exact HTTPS origin without a trailing slash');
  }
  return value;
}
function readBody(req) {
  check(/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''), 415);
  check(Number(req.headers['content-length'] ?? 0) <= 60000, 413);
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('error', reject);
    req.on('data', data => {
      size += data.length;
      if (size > 60000) reject({ status: 413 });
      else chunks.push(data);
    });
    req.on('end', () => {
      if (size > 60000) return;
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString());
        check(parsed && typeof parsed === 'object' && !Array.isArray(parsed));
        resolve(parsed);
      } catch { reject({ status: 400 }); }
    });
  });
}
function buildPage(game, current, domains) {
  if (typeof game !== 'string' || !/<head>/i.test(game)) throw Error('Supply the complete Play.html');
  const assignment = !domains[current] ? 'r[' + JSON.stringify(current) + ']=location.origin;' : '';
  const config = '<script>(()=>{const r=' + JSON.stringify(domains) + ';' + assignment +
    'window.__RIFT_REGIONS__=Object.freeze(r);window.__RIFT_REGION__=' +
    JSON.stringify(current) + ';})()</script>';
  return Buffer.from(game.replace(/<head>/i, head => head + config));
}

export function createRegion({ game, region = 'cn', cnOrigin, sgOrigin, jpOrigin, siteOrigin,
  maxClients = 384, idleMs = 8000, maxRooms, clock } = {}) {
  if (!Object.hasOwn(labels, region)) throw Error('REGION must be cn, sg or jp');
  const pop = labels[region];
  const domains = {};
  if (cnOrigin) domains.cn = origin(cnOrigin);
  if (sgOrigin) domains.sg = origin(sgOrigin);
  if (jpOrigin) domains.jp = origin(jpOrigin);
  const trusted = new Set(Object.values(domains));
  if (trusted.size !== Object.keys(domains).length) throw Error('Use separate origins for each region');
  if (siteOrigin) trusted.add(origin(siteOrigin));
  function allowed(req) {
    const value = req.headers.origin;
    if (!value) return false;
    if (trusted.has(value)) return true;
    if (domains[region]) return false;
    try {
      return new URL(origin(value)).host === req.headers.host;
    } catch { return false; }
  }
  const raw = buildPage(game, region, domains);
  const zipped = gzipSync(raw, { level: 4 });
  const rooms = createRooms({ pop, clock, maxRooms });
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 29500 });
  const server = createServer({ maxHeaderSize: 8192, headersTimeout: 5000, requestTimeout: 6000 },
    async (req, res) => {
      const route = req.url.split('?', 1)[0];
      const headers = { 'x-rift-region': region, 'x-rift-pop': pop, 'x-rift-build': String(BUILD),
        'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff',
        'vary': 'Origin' };
      const json = (body, code = 200) => {
        if (res.destroyed || res.writableEnded) return;
        const data = JSON.stringify(body);
        res.writeHead(code, { ...headers, 'content-type': 'application/json; charset=utf-8' });
        res.end(req.method === 'HEAD' ? undefined : data);
      };
      try {
        if (req.headers.origin) {
          check(allowed(req), 403);
          headers['access-control-allow-origin'] = req.headers.origin;
          headers['access-control-expose-headers'] = EXPOSE;
          headers['timing-allow-origin'] = req.headers.origin;
        }
        const ping = route === '/ping' || route === '/healthz';
        const link = route === '/link' || route === '/link-fast';
        if (req.method === 'OPTIONS' && (ping || link)) {
          check(allowed(req), 403);
          res.writeHead(204, { ...headers, 'access-control-allow-methods': ping ? 'GET, HEAD' : 'POST',
            'access-control-allow-headers': 'content-type', 'access-control-max-age': '600' });
          res.end();
          return;
        }
        if (req.method === 'GET' || req.method === 'HEAD') {
          if (ping) return json({ ok: true, region, build: BUILD });
          if (route === '/link-ws') return json({}, 426);
          check(route === '/' || route === '/index.html', 404);
          const accept = req.headers['accept-encoding'] || '';
          const compress = accept.split(',').some(v => /^\s*gzip\s*(?:;\s*q=(?!0(?:\.0*)?\s*$)[0-9.]+)?\s*$/i.test(v));
          const page = compress ? zipped : raw;
          if (compress) headers['content-encoding'] = 'gzip';
          res.writeHead(200, { ...headers, 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache',
            'content-length': page.length, vary: 'Origin, Accept-Encoding' });
          res.end(req.method === 'HEAD' ? undefined : page);
          return;
        }
        check(link && req.method === 'POST', 404);
        Object.assign(headers, { 'x-rift-relay': '12', 'x-rift-fast': '1', 'x-rift-socket': '1', 'x-rift-resume': '15' });
        const message = await readBody(req);
        if (!res.destroyed) json(route === '/link' ? rooms.link(message) : await rooms.quick(message, res));
      } catch (e) {
        req.resume();
        json({}, e.status || 400);
      }
    });
  server.maxConnections = maxClients * 6 + 64;
  server.on('upgrade', (req, socket, head) => {
    const reject = code => socket.end('HTTP/1.1 ' + code + '\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    if (req.method !== 'GET' || req.url !== '/link-ws') return reject('404 Not Found');
    if (!allowed(req)) return reject('403 Forbidden');
    if (wss.clients.size >= maxClients) return reject('503 Service Unavailable');
    wss.handleUpgrade(req, socket, head, client => rooms.connect(client));
  });
  const sweep = setInterval(() => {
    const now = performance.now();
    for (const client of wss.clients) if (now - client.lastUpdate > idleMs) client.terminate();
    rooms.sweep();
  }, Math.min(1000, idleMs)).unref();
  return {
    server,
    get size() { return wss.clients.size; },
    stop() {
      clearInterval(sweep);
      rooms.dispose();
      for (const client of wss.clients) client.terminate();
      wss.close();
      server.close();
      server.closeAllConnections();
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env;
  const game = readFileSync(env.GAME_FILE || new URL('./Play.html', import.meta.url), 'utf8');
  const region = env.REGION || 'cn';
  if (!game.includes('?v=' + BUILD + '#')) throw Error('Expected the V' + BUILD + ' Play.html release');
  const instance = createRegion({ game, region, cnOrigin: env.CN_ORIGIN, sgOrigin: env.SG_ORIGIN,
    jpOrigin: env.JP_ORIGIN, siteOrigin: env.SITE_ORIGIN });
  instance.server.listen(Number(env.PORT || 8080), env.HOST || '127.0.0.1', () => {
    console.log('RIFTLINE V' + BUILD + ' ' + region + ' listening on ' + instance.server.address().port);
  });
  process.once('SIGTERM', () => instance.stop());
  process.once('SIGINT', () => instance.stop());
}
