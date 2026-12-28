// Tiny static server for development:  npm start  ->  http://localhost:8080
import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises'; import { extname, normalize, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../web/', import.meta.url)), port = +(process.env.PORT || 8080);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.bin': 'application/octet-stream', '.css': 'text/css' };
createServer(async (q, r) => { let p = normalize(decodeURIComponent(q.url.split('?')[0])).replaceAll('\\', '/'); if (p.endsWith('/')) p += 'index.html';
  if (p.includes('..')) { r.writeHead(400).end(); return; }
  try { const b = await readFile(p.startsWith('/extras/') ? join(root, '..', p) : join(root, p)); /* the extras lie beside web/ */ const m = /^bytes=(\d+)-(\d+)$/.exec(q.headers.range || ''), h = { 'content-type': T[extname(p)] || 'text/plain', 'cache-control': 'no-cache' }; if (m) r.writeHead(206, { ...h, 'content-range': `bytes ${m[1]}-${m[2]}/${b.length}` }).end(b.subarray(+m[1], +m[2] + 1)); else r.writeHead(200, { ...h, 'content-length': b.length }).end(b); } catch { r.writeHead(404).end('not found'); } }).listen(port, () => console.log(`http://localhost:${port}`));
