/**
 * Dependency-free HTTP static server mounting repo root at /mango-family-trip/
 * to replicate exact GitHub Pages subpath behavior (/mango-family-trip/season4/).
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const BASE_PREFIX = '/mango-family-trip-v27';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.ics': 'text/calendar; charset=utf-8'
};

export function createStaticServer(overrides = {}) {
  return http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    let pathname = decodeURIComponent(reqUrl.pathname);

    if (pathname === '/') {
      res.writeHead(302, { Location: BASE_PREFIX + '/' });
      res.end();
      return;
    }
    if (pathname === BASE_PREFIX) {
      res.writeHead(302, { Location: BASE_PREFIX + '/' });
      res.end();
      return;
    }
    if (!pathname.startsWith(BASE_PREFIX + '/')) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    let rel = pathname.slice(BASE_PREFIX.length + 1);
    if (!rel || rel.endsWith('/')) rel += 'index.html';

    if (overrides && Object.prototype.hasOwnProperty.call(overrides, rel)) {
      const ext = path.extname(rel).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      res.end(overrides[rel]);
      return;
    }

    const filePath = path.resolve(REPO_ROOT, rel);
    if (!filePath.startsWith(REPO_ROOT)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      const idx = path.join(filePath, 'index.html');
      if (fs.existsSync(idx)) {
        res.writeHead(200, { 'Content-Type': MIME['.html'] });
        fs.createReadStream(idx).pipe(res);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  const server = createStaticServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`Static dev server listening at http://127.0.0.1:${port}${BASE_PREFIX}/season4/`);
  });
}
