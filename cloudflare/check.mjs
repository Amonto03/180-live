// Exercise the bundled Worker contract offline, without a Cloudflare account.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const page = await readFile(new URL('../180-Live.html', import.meta.url));
const source = await readFile(new URL('./worker.mjs', import.meta.url), 'utf8');
// Supply the one text import normally resolved by Wrangler. Use a callback so
// dollar signs in the actual app cannot be interpreted as replacement tokens.
const textImport = "import page from '../180-Live.html';";
assert.ok(source.includes(textImport), 'Expected the rehearsal HTML text import');
const code = source.replace(textImport, () => 'const page = ' + JSON.stringify(page.toString()) + ';');
const { default: worker } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

const signedIn = { access: {} };
async function request(ctx, method = 'GET', path = '/', headers = {}) {
  const req = new Request('https://rehearsal.example' + path, { method, headers });
  const res = await worker.fetch(req, {}, ctx);
  assert.equal(res.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(res.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
  assert.equal(res.headers.get('Permissions-Policy'), 'camera=(), microphone=(), geolocation=()');
  assert.equal(res.headers.get('Content-Security-Policy'), "frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  return res;
}

test('Access is required even for requests with client-supplied identity claims', async () => {
  const claims = {
    'Cf-Access-Authenticated-User-Email': 'tester@example.org',
    'Cf-Access-Jwt-Assertion': 'fake',
    Authorization: 'Bearer fake',
    Cookie: 'CF_Authorization=fake',
  };
  for (const args of [[{}], [{}, 'GET', '/', claims], [{}, 'POST'], [{}, 'GET', '/180-Live.html']]) {
    const res = await request(...args);
    assert.equal(res.status, 403);
    assert.equal(await res.text(), 'Cloudflare Access required');
  }
});

test('authorized GET serves the exact built page and HEAD omits the body', async () => {
  for (const method of ['GET', 'HEAD']) {
    const res = await request(signedIn, method);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Content-Type'), 'text/html; charset=utf-8');
    if (method === 'HEAD') assert.equal(res.body, null);
    else assert.ok(Buffer.from(await res.arrayBuffer()).equals(page), 'Rehearsal HTML changed in transit');
  }
});

test('authenticated visitors cannot retrieve repository files or alternate entry points', async () => {
  for (const path of ['/180-Live.html', '/index.html', '/docs/STATUS.md', '/src/studio.js']) {
    const res = await request(signedIn, 'GET', path);
    assert.equal(res.status, 404);
    assert.equal(await res.text(), '');
  }
});

test('only GET and HEAD are allowed at the root', async () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']) {
    const res = await request(signedIn, method);
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('Allow'), 'GET, HEAD');
    assert.equal(await res.text(), '');
  }
});

test('build contains the complete offline rehearsal with valid inline JavaScript', async () => {
  const { Script } = await import('node:vm');
  const html = page.toString();
  assert.match(html, /REHEARSAL · OFF AIR/);
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html, /__PHOTO__|__RUNDOWN__/);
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
