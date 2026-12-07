import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';

test('local preview serves only known static files and blocks network connections in the page', async t => {
  const child = spawn(process.execPath, [new URL('../server.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')], { env: { ...process.env, PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill());
  const ready = await Promise.race([once(child.stdout, 'data').then(([data]) => data.toString()), once(child, 'exit').then(([code]) => { throw new Error('Server exited: ' + code); }), new Promise((_, reject) => { const timer = setTimeout(() => reject(new Error('Local server start timed out')), 5000); timer.unref(); })]);
  const url = ready.match(/http:\/\/[^\s]+/)[0];
  const home = await fetch(url);
  assert.equal(home.status, 200);
  assert.match(home.headers.get('Content-Security-Policy'), /connect-src 'none'/);
  assert.match(await home.text(), /<title>实践小账本<\/title>/);
  for (const file of ['app.js', 'core.js', 'styles.css', 'example.json']) assert.equal((await fetch(url + '/' + file)).status, 200);
  assert.equal((await fetch(url + '/package.json')).status, 404);
  assert.equal((await fetch(url + '/..%2FREADME.md')).status, 404);
});
