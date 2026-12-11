#!/usr/bin/env node
/**
 * Minimal static file server for ./docs (no dependencies).
 *   node build/serve.mjs                 -> http://localhost:8080/
 *   node build/serve.mjs --base /repo    -> serves the site under http://localhost:8080/repo/  (simulates GitHub Pages project URL)
 *   node build/serve.mjs --port 3000
 * Unknown URLs get docs/404.html with status 404, like GitHub Pages.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const port = Number(opt('--port', process.env.PORT || 8080));
const base = opt('--base', '').replace(/\/+$/, '');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
};

function send(res, status, file) {
  res.writeHead(status, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}

http
  .createServer((req, res) => {
    let pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (base && !pathname.startsWith(base + '/') && pathname !== base) return send(res, 404, path.join(root, '404.html'));
    pathname = pathname.slice(base.length) || '/';
    let file = path.normalize(path.join(root, pathname));
    if (!file.startsWith(root)) return send(res, 403, path.join(root, '404.html'));
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!pathname.endsWith('/')) {
        res.writeHead(301, { Location: `${base}${pathname}/` });
        return res.end();
      }
      file = path.join(file, 'index.html');
    }
    if (fs.existsSync(file)) return send(res, 200, file);
    send(res, 404, path.join(root, '404.html'));
  })
  .listen(port, () => console.log(`Serving docs/ at http://localhost:${port}${base}/`));
