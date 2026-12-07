import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4173);
const files = new Map([['/', ['index.html', 'text/html']], ['/index.html', ['index.html', 'text/html']], ['/styles.css', ['styles.css', 'text/css']], ['/core.js', ['core.js', 'text/javascript']], ['/app.js', ['app.js', 'text/javascript']], ['/example.json', ['example.json', 'application/json']]]);
const server = http.createServer(async (req, res) => {
  const entry = files.get(new URL(req.url, 'http://127.0.0.1').pathname);
  if (!entry || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404); res.end('Not found'); return; }
  try {
    const content = await readFile(path.join(root, entry[0]));
    res.writeHead(200, { 'Content-Type': entry[1] + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline' data:" });
    res.end(req.method === 'HEAD' ? undefined : content);
  } catch { res.writeHead(500); res.end('File unavailable'); }
});
server.listen(port, '127.0.0.1', () => process.stdout.write('Practice notebook: http://127.0.0.1:' + server.address().port + '\n'));
