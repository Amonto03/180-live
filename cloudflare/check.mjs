// Exercise the bundled Worker contract offline, without a Cloudflare account.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const page = await readFile(new URL('./rehearsal.html', import.meta.url));
const source = await readFile(new URL('./worker.mjs', import.meta.url), 'utf8');
// Supply the one text import normally resolved by Wrangler. Use a callback so
// dollar signs in the actual app cannot be interpreted as replacement tokens.
const textImport = "import page from './rehearsal.html';";
assert.ok(source.includes(textImport), 'Expected the rehearsal HTML text import');
const zip = await readFile(new URL('./receiver.zip', import.meta.url));
const code = source.replace("import zip from './receiver.zip';", "const zip = Buffer.from('"+zip.toString('base64')+"','base64');").replace(textImport, () => 'const page = ' + JSON.stringify(page.toString()) + ';');
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

async function request(method = 'GET', path = '/') {
  const req = new Request('https://rehearsal.example' + path, { method });
  const res = await worker.fetch(req);
  assert.equal(res.headers.get('Cache-Control'), 'private, no-store, no-transform');
  assert.equal(res.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
  assert.equal(res.headers.get('Permissions-Policy'), 'camera=(self), microphone=(self), geolocation=()');
  assert.equal(res.headers.get('Content-Security-Policy'), "frame-ancestors 'none'; base-uri 'none'; form-action 'none'; script-src 'unsafe-inline'; connect-src http://127.0.0.1:18180");
  return res;
}

test('public sample has no team names or private contact information', () => {
  const html = page.toString().replaceAll('present.thedominicmontoya.com', '').replace(/data:image\/jpeg;base64,[A-Za-z0-9+/=]+/g, '');
  assert.doesNotMatch(html, /Anthony|Dominic|Pastor|[\w.]+@[\w.]+\.\w+/i);
  assert.match(html, /Admin A/);
});

test('anonymous GET serves the exact built page and HEAD omits the body', async () => {
  for (const method of ['GET', 'HEAD']) {
    const res = await request(method);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Content-Type'), 'text/html; charset=utf-8');
    if (method === 'HEAD') assert.equal(res.body, null);
    else assert.ok(Buffer.from(await res.arrayBuffer()).equals(page), 'Rehearsal HTML changed in transit');
  }
});

test('visitors cannot retrieve repository files or alternate entry points', async () => {
  for (const path of ['/180-Live.html', '/index.html', '/docs/STATUS.md', '/src/studio.js']) {
    const res = await request('GET', path);
    assert.equal(res.status, 404);
    assert.equal(await res.text(), '');
  }
});

test('only GET and HEAD are allowed at the root', async () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const res = await request(method);
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('Allow'), 'GET, HEAD');
    assert.equal(await res.text(), '');
  }
});

test('build contains the complete offline rehearsal with valid inline JavaScript', async () => {
  const { Script } = await import('node:vm');
  const html = page.toString();
  assert.match(html, /LOCAL · OFF AIR/);
  assert.match(html, /connect-src http:\/\/127\.0\.0\.1:18180/);
  assert.doesNotMatch(html, /__PHOTO__|__RUNDOWN__|__DEVICES__|__BLACKMAGIC__|__QR__|__DIRECT__|__RECORDING__/);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length >= 4);
  for (const [, source] of scripts) new Script(source);
});

test('deployment targets only the requested rehearsal subdomain', async () => {
  const config = JSON.parse(await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8'));
  assert.equal(config.workers_dev, false);
  assert.equal(config.preview_urls, false);
  assert.deepEqual(config.routes, [{pattern:'present.thedominicmontoya.com', custom_domain:true}]);
  assert.equal(config.assets, undefined);
});

test('only the packaged receiver is downloadable',async()=>{
  const res=await request('GET','/receiver.zip');
  assert.equal(res.headers.get('Content-Type'),'application/zip');
  assert.ok(Buffer.from(await res.arrayBuffer()).equals(zip));
  assert.equal((await request('GET','/receiver/main.go')).status,404);
});
