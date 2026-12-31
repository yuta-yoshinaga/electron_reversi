'use strict';
// Serves ./public of reversigo and answers its commands with docs/local/engine.js, so that the browser
// tests of reversigo can check the engine. Started by scripts/shared-e2e.sh; not part of the app.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
require('../docs/local/engine.js');
const engine = globalThis.ReversiLocal;
const port = Number(process.env.PORT || 3000);
const sessions = new Map();
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
const parseCookies = (header = '') => Object.fromEntries(header.split(';').map((x) => x.trim().split('=')).map(([name, ...value]) => [name, decodeURIComponent(value.join('='))]));
http.createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  if (req.method === 'POST' && req.url === '/FrontController') {
    const site = req.headers['sec-fetch-site'];
    if (site && site !== 'same-origin' && site !== 'none') { res.writeHead(403); res.end('Forbidden'); return; }
    const cookies = parseCookies(req.headers.cookie);
    let sid = cookies['reversi-sid'];
    if (!sid) sid = require('node:crypto').randomUUID();
    const old = sessions.get(sid);
    const store = { getItem: (key) => old?.[key] ?? (key === 'reversi-game-electron' && cookies['reversi-game'] ? JSON.stringify({ engine: '', session: null, code: cookies['reversi-game'] }) : null), setItem: (key, value) => { if (!sessions.has(sid)) sessions.set(sid, {}); sessions.get(sid)[key] = value; }, removeItem: (key) => { delete sessions.get(sid)?.[key]; } };
    let body = ''; req.setEncoding('utf8'); req.on('data', (part) => body += part); req.on('end', () => {
      let data; try { data = JSON.parse(body); } catch (_) { data = Object.fromEntries(new URLSearchParams(body)); }
      const result = engine.answer(data, store);
      const saved = sessions.get(sid)?.['reversi-game-electron'];
      let gameCode = null; try { gameCode = JSON.parse(saved || 'null')?.code ?? null; } catch (_) {}
      const headers = [`reversi-sid=${encodeURIComponent(sid)}; Path=/; HttpOnly; SameSite=Lax`];
      headers.push(gameCode ? `reversi-game=${encodeURIComponent(gameCode)}; Path=/FrontController; HttpOnly; SameSite=Lax; Max-Age=2592000` : 'reversi-game=; Path=/FrontController; HttpOnly; SameSite=Lax; Max-Age=0');
      res.writeHead(result.status, { 'Content-Type': 'application/json; charset=utf-8', 'Set-Cookie': headers });
      res.end(typeof result.body === 'string' ? result.body : JSON.stringify(result.body));
    }); return;
  }
  if (req.url?.split('?')[0] === '/FrontController') { res.writeHead(404); res.end(); return; }
  if (req.method !== 'GET') { res.writeHead(404); res.end(); return; }
  let name; try { name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); } catch (_) { res.writeHead(404); res.end(); return; }
  if (name === '/') name = '/index.html';
  const base = path.resolve('./public'); const target = path.resolve(base, `.${name}`);
  if (target !== base && !target.startsWith(base + path.sep)) { res.writeHead(404); res.end(); return; }
  fs.stat(target, (err, stat) => { if (err || !stat.isFile()) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream' }); fs.createReadStream(target).pipe(res); });
}).listen(port);
