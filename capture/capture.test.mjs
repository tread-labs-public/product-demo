import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { chmod, cp, mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { createServer, get } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { capture, cutUrls, redactor, serveApp, validateCapture } from './capture.mjs';
import { fetchOutside } from './lift.mjs';
import { recoverClicks } from './clicks.mjs';

const EXAMPLE = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'tasks');
const TMP = await mkdtemp(join(tmpdir(), 'product-demo-capture-'));
after(() => rm(TMP, { recursive: true, force: true }));

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAYklEQVR42mP8X87PQEvAxEBjMGrBqAVDwAIWYh3S9QlT8F8ZHxUswGo0shR+a5jINp1INQMaycQ4n3AwjuaDUQtoagExJQFBlQMdRMR4Ar8aFiL107A0JTU+RvPBqAVDzwIAJLUbT9b8EUMAAAAASUVORK5CYII=', 'base64');
const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Test</title>
<style>@font-face { font-family: T; src: url(/inter.woff2) } body { font: 16px T; margin: 20px } .card { width: 300px; padding: 20px; background: #eef } .gone { display: none }</style>
<div class="card"><h1>Guests</h1><button>Add</button> <button>Add</button><p class="note">Six people</p></div><p class="gone">Hidden</p>
<script>document.cookie.includes('sid') && (document.querySelector('.note').dataset.token = document.querySelector('.gone').textContent = localStorage.token);</script>`;
const lift = { lift: 'card', target: { css: '.card' } };

let n = 0;
async function project(config, page = PAGE) {
  const dir = join(TMP, `p${++n}`);
  await mkdir(join(dir, 'app'), { recursive: true });
  await writeFile(join(dir, 'app', 'index.html'), page);
  await cp(join(EXAMPLE, 'app', 'inter.woff2'), join(dir, 'app', 'inter.woff2'));
  await writeFile(join(dir, 'capture.json'), typeof config === 'string' ? config : JSON.stringify({ app: 'app', ...config }));
  return dir;
}
const setSteps = (dir, ...steps) => writeFile(join(dir, 'capture.json'), JSON.stringify({ app: 'app', steps }));
const refused = (dir, code, detail) => assert.rejects(capture(dir, { timeout: 2000 }), (e) => {
  assert.equal(e.code, code, e.message);
  assert.match(e.detail, detail);
  return true;
});

test('schema errors name the step', () => {
  const errors = (steps, more = { app: 'app' }) => validateCapture({ ...more, steps }).join('\n');
  assert.equal(errors([lift]), '');
  assert.match(errors([lift, { click: { role: 'button', nmae: 'Add' } }]), /^step 2 \(click\): unknown key "nmae"/);
  assert.match(errors([lift, { click: { css: 'a', text: 'b' } }]), /^step 2 \(click\): use exactly one of role, text/);
  assert.match(errors([lift, { fill: { label: 'Name' } }]), /^step 2 \(fill\): "value" must be text/);
  assert.match(errors([lift, { click: { css: 'a' }, hover: { css: 'a' } }]), /^step 2: must have exactly one of/);
  assert.match(errors([lift, lift]), /^step 2 \(lift\): the name "card" is used twice/);
  assert.match(errors([lift, { ...lift, lift: 'CARD' }]), /^step 2 \(lift\): the name "CARD" is used twice/, 'one folder on macOS');
  assert.match(errors([{ ...lift, parts: { 'a b': { css: 'x' }, c: {} } }]), /step 1 \(lift\) part "a b": the name may hold[^]*step 1 \(lift\) part "c": use exactly one/);
  assert.match(errors([{ ...lift, lift: '../x' }]), /^step 1 \(lift\): the name may hold/);
  for (const path of ['//other.example', '/\\other.example', '/\t/other.example', 'https://other.example', 'page']) assert.match(errors([{ goto: path }, lift]), /^step 1 \(goto\): must be a path/, path);
  assert.match(errors([]), /add at least one "lift"/);
  assert.match(errors([lift], {}), /give "url" or "app"/);
  assert.match(errors([lift], { app: 'app', url: 'http://localhost' }), /give "url" or "app"/);
  assert.match(errors([lift], { url: 'file:///etc/hosts' }), /must be an http or https address/);
  assert.match(errors([lift], { url: 'http://ann:pass@localhost' }), /leave the user name and password out/);
  assert.match(errors([lift], { app: 'app', viewport: [1280] }), /viewport: must be/);
});

test('a bad project stops before a browser opens', async () => {
  await refused(join(TMP, 'nowhere'), 'CAPTURE_MISSING', /no capture\.json/);
  for (const [text, at] of [['{ "value": "hunter2"\n x }', /line 2, column 2/], ['{\n "value": hunter2,\n "a": 1 }', /at line 2\./], ['{ "value": "hunter2"', /line 1|at its end/]]) {
    await refused(await project(text), 'CAPTURE_SCHEMA', at);
    await refused(await project(text), 'CAPTURE_SCHEMA', /^capture\.json: not valid JSON (?!.*hunter)/);
  }
  await refused(await project('\uFEFF{ "app": "other", "steps": [{ "lift": "a", "target": { "css": "p" } }] }'), 'APP_MISSING', /no folder/);
  const locked = await project({ steps: [lift] });
  await rm(join(locked, 'capture.json'));
  await mkdir(join(locked, 'capture.json'));
  await refused(locked, 'CAPTURE_MISSING', /^cannot read capture\.json/);
  await refused(await project({ app: 'other', steps: [lift] }), 'APP_MISSING', /no folder "other"/);
  for (const app of ['..', '.', 'app/../..']) await refused(await project({ app, steps: [lift] }), 'CAPTURE_SCHEMA', /inside the project/);
  const linked = await project({ app: 'link', steps: [lift] });
  await symlink(TMP, join(linked, 'link'));
  await refused(linked, 'CAPTURE_SCHEMA', /inside the project/);
});

test('messages hold no query and no hash', () => {
  assert.equal(cutUrls('cannot open /in?code=S1: page.goto: net::ERR at http://a.test/in?code=S1#t=S2: see "https://b.test/x#K3", ws://c.test/?S4. Is it up?'),
    'cannot open /in: page.goto: net::ERR at http://a.test/in: see "https://b.test/x", ws://c.test/. Is it up?');
});

test('a project that cannot be written to is one clear error', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async () => {
  const dir = await project({ steps: [lift] });
  await chmod(dir, 0o555);
  try { await refused(dir, 'WRITE_FAILED', /^cannot write in .*EACCES/); } finally { await chmod(dir, 0o755); }
});

test('the app server serves its folder and nothing else', async () => {
  const dir = await project({ steps: [lift] });
  await writeFile(join(dir, 'secret.txt'), 'secret');
  await symlink(join(dir, 'secret.txt'), join(dir, 'app', 'link.txt'));
  await symlink(dir, join(dir, 'app', 'up'));
  await mkdir(join(dir, 'app-two'));
  await writeFile(join(dir, 'app-two', 'x.txt'), 'secret');
  await mkdir(join(dir, 'app', '.git'));
  for (const f of ['.env', '.git/config']) await writeFile(join(dir, 'app', f), 'secret');
  await symlink('.env', join(dir, 'app', 'env.txt'));
  const server = await serveApp(join(dir, 'app'));
  // http.get with a raw path: fetch would tidy the "../" away before it is sent.
  const ask = (path, headers = {}) => new Promise((ok, no) => get({ host: '127.0.0.1', port: new URL(server.url).port, path, headers }, (res) => {
    let body = '';
    res.on('data', (d) => { body += d; }).on('end', () => ok({ status: res.statusCode, type: res.headers['content-type'], body }));
  }).on('error', no));
  try {
    assert.equal(new URL(server.url).hostname, '127.0.0.1');
    const home = await ask('/?a=1');
    assert.deepEqual([home.status, home.type, home.body], [200, 'text/html; charset=utf-8', PAGE]);
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/../app-two/x.txt', '/link.txt', '/up/secret.txt', '/.env', '/%2eenv', '/.git/config', '/env.txt', '/nope', '/%', '/%00']) {
      const r = await ask(path);
      assert.deepEqual([r.status, r.body], [404, 'Not found'], path);
    }
    assert.equal((await ask('/', { host: 'evil.example' })).status, 403, 'another host name');
  } finally { await server.close(); }
});

test('a failed run says which step, and keeps the last good lifts', async () => {
  const dir = await project({ steps: [lift] });
  await capture(dir);
  const good = await readFile(join(dir, 'lifts', 'lift-report.json'), 'utf8');
  const seen = { wait: { css: '.card' } };
  const cases = [
    [[seen, { click: { role: 'button', name: 'Add' } }, lift], 'LOCATOR_AMBIGUOUS', /^step 2 \(click\): .*matches 2 elements/],
    [[seen, { click: { text: 'Remove' } }, lift], 'LOCATOR_MISSING', /^step 2 \(click\): .*matches nothing after 2 s/],
    [[{ wait: { text: 'Hidden' } }, lift], 'STEP_FAILED', /^step 1 \(wait\): .*not visible/],
    [[{ goto: '/nope?token=S1' }, lift], 'PAGE_FAILED', /^step 1 \(goto\): \/nope answered HTTP 404/],
    [[{ ...lift, parts: { add: { css: 'button' } } }], 'LOCATOR_AMBIGUOUS', /^step 1 \(lift "card"\) part "add": /],
    [[{ ...lift, parts: { out: { css: '.gone' } } }], 'LOCATOR_MISSING', /part "out": /],
  ];
  for (const [steps, code, detail] of cases) {
    await setSteps(dir, ...steps);
    await refused(dir, code, detail);
    assert.equal(await readFile(join(dir, 'lifts', 'lift-report.json'), 'utf8'), good, `${code}: the old lifts stay`);
    assert.equal(JSON.parse(await readFile(join(dir, 'lifts.tmp', 'lift-report.json'), 'utf8')).failures.length, 1);
  }
  // A copy that cannot match says what is off, and what capture noticed. An @container rule needs the box around the lift.
  await writeFile(join(dir, 'app', 'box.html'), PAGE.replace('<div class="card">', '<style>main { container-type: inline-size } @container (min-width: 1px) { .card { background: #00f } }</style><main><div class="card">'));
  await setSteps(dir, { goto: '/box.html' }, lift);
  await refused(dir, 'FIDELITY_FAIL', /psnr [\d.]+; [^]*warning: ancestor <main class=""> is a size container/);
  await setSteps(dir, { ...lift, parts: { add: { css: 'button', all: true } } });
  await capture(dir);
  assert.deepEqual(Object.keys(JSON.parse(await readFile(join(dir, 'lifts', 'card', 'parts.json'), 'utf8')).parts), ['add.1', 'add.2']);
  assert.deepEqual((await readdir(dir)).filter((f) => f.startsWith('lifts')), ['lifts'], 'no leftovers');
});

test('a lift waits for an animation to end, and names one that does not', async () => {
  const count = (more) => PAGE.replace('</script>', `let k = 0; (function step() { document.querySelector('.note').textContent = ++k; if (${more}) requestAnimationFrame(step); })()</script>`);
  const report = await capture(await project({ steps: [lift] }, count('performance.now() < 5000')));
  assert.ok(report.lifts.card.fidelity.pass);
  await refused(await project({ steps: [lift] }, count('true')), 'STEP_FAILED', /element kept changing[^]*<p class="note"[^>]*> moves/);
});

test('the login state is used, and its secrets reach no lift and no log', async () => {
  const [cookie, token] = ['c00kie-Value-1234567890', 'eyJ0b2tlbi1mb3ItdGVzdHM.9f8e7d6c5b4a'];
  const dir = await project({ steps: [lift] });
  const app = await serveApp(join(dir, 'app'));
  try {
    const state = { cookies: [{ name: 'sid', value: cookie, domain: '127.0.0.1', path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' }],
      origins: [{ origin: app.url, localStorage: [{ name: 'token', value: token }] }] };
    await writeFile(join(TMP, 'auth.json'), JSON.stringify(state)); // outside the project
    const config = (steps) => writeFile(join(dir, 'capture.json'), JSON.stringify({ url: app.url, storageState: '../auth.json', steps }));
    await config([lift]);
    const lines = [];
    await capture(dir, { log: (l) => lines.push(l) });
    assert.match(await readFile(join(dir, 'lifts', 'card', 'markup.xhtml'), 'utf8'), /data-token="redacted"/, 'the page was signed in and held the token');
    for (const f of await readdir(join(dir, 'lifts'), { recursive: true, withFileTypes: true })) {
      if (!f.isFile()) continue;
      const bytes = await readFile(join(f.parentPath, f.name), 'latin1');
      assert.ok(!bytes.includes(token) && !bytes.includes(cookie), f.name);
    }
    assert.ok(lines.length && !lines.join('\n').includes(token));
    assert.equal(redactor(state)(`a ${cookie} b`), 'a redacted b');
    assert.equal(redactor({ cookies: [{ value: 'abc%2F1234567890abcdef' }], origins: [{ indexedDB: [{ stores: [{ records: [{ value: { t: 'idb-token-1234567890' } }] }] }] }] })('abc/1234567890abcdef idb-token-1234567890'), 'redacted redacted');
    assert.equal(redactor({ cookies: [{ value: 'abc/1234567890abcdef+' }] })('?t=abc%2F1234567890abcdef%2B&t=abc%2f1234567890abcdef%2b'), '?t=redacted&t=redacted');
    assert.equal(redactor({ origins: [{ localStorage: [{ value: 'dark' }] }] })('dark'), 'dark', 'a plain setting is not a secret');

    // hidden text is not shown, so it is lifted: a token must not survive as the piece before the text was cut
    await config([{ goto: '/cut.html' }, { ...lift, parts: { note: { css: '.note' } } }]);
    await writeFile(join(dir, 'app', 'cut.html'), PAGE.replace('Six people', `<span style="display:none">${'x'.repeat(185)} </span>Six`).replace('</script>', ";document.querySelector('.note span').append(localStorage.token)</script>"));
    await capture(dir);
    const { text } = JSON.parse(await readFile(join(dir, 'lifts', 'card', 'parts.json'), 'utf8')).parts.note;
    assert.match(text, /^x{185} redacted/);

    await config([{ goto: '/show.html' }, lift]);
    await writeFile(join(dir, 'app', 'show.html'), PAGE.replace("'.gone').text", "'h1').text"));
    await refused(dir, 'SECRET_SHOWN', /^step 2 \(lift "card"\): (?!.*eyJ)/);

    await writeFile(join(dir, 'app', 'show.html'), PAGE.replace('<p class="note">', '<input class="key"><p class="note">').replace('<script>', '<script>document.querySelector(".key").value = localStorage.token;'));
    await refused(dir, 'SECRET_SHOWN', /^step 2 \(lift "card"\): (?!.*eyJ)/);

    await writeFile(join(TMP, 'auth.json'), `${token} is not JSON`);
    await assert.rejects(capture(dir), (e) => e.code === 'STORAGE_STATE' && !e.message.includes(token.slice(0, 6)));
    await rm(join(TMP, 'auth.json'));
    await refused(dir, 'STORAGE_STATE', /cannot read/);
  } finally { await app.close(); }
});

test('a picture from another host with no CORS header is still copied into the lift', async () => {
  const other = createServer((req, res) => res.writeHead(200, { 'content-type': 'image/png' }).end(PIXEL));
  await new Promise((ok) => { other.listen(0, '127.0.0.1', ok); });
  const src = `http://127.0.0.1:${other.address().port}/a.png`;
  try {
    const dir = await project({ steps: [lift] }, PAGE.replace('<h1>', `<img src="${src}" width="32" height="32" alt=""><h1>`));
    await capture(dir);
    const markup = await readFile(join(dir, 'lifts', 'card', 'markup.xhtml'), 'utf8');
    assert.ok(markup.includes('data:image/png;base64,') && !markup.includes(src));
  } finally { other.close(); other.closeAllConnections(); }
});

test('a picture named by a stylesheet from another host is copied too', async () => {
  const other = createServer((req, res) => (req.url === '/a.css' ? res.writeHead(200, { 'content-type': 'text/css' }).end('h1 { background: url(a.png) }')
    : req.url === '/a.png' ? res.writeHead(302, { location: '/b.png' }).end() : res.writeHead(200, { 'content-type': 'image/png' }).end(PIXEL)));
  await new Promise((ok) => { other.listen(0, '127.0.0.1', ok); });
  try {
    const dir = await project({ steps: [lift] }, PAGE.replace('<style>', `<link rel="stylesheet" href="http://127.0.0.1:${other.address().port}/a.css"><style>`));
    await capture(dir);
    assert.match(await readFile(join(dir, 'lifts', 'card', 'styles.css'), 'utf8'), /h1 \{[^}]*data:image\/png/);
  } finally { other.close(); other.closeAllConnections(); }
});

test('a page stuck in a loop ends the run', { timeout: 60_000 }, async () => {
  const dir = await project({ steps: [{ wait: { css: '.card' } }, lift, { ...lift, lift: 'again' }] }, PAGE.replace('</script>', ';setTimeout(() => { for (;;); }, 300)</script>'));
  await assert.rejects(capture(dir, { stepLimit: 3000 }), (e) => e.code === 'STEP_TIMEOUT' && /^step \d \([^)]*\): not done after 3 s/.test(e.detail) && !e.detail.includes('\n'));
});

test('a Chrome that is missing and a Chrome that does not start are told apart', async () => {
  const dir = await project({ steps: [lift] }), before = process.env.CHROME;
  try {
    process.env.CHROME = join(TMP, 'no-chrome');
    await refused(dir, 'CHROME_MISSING', /Install Google Chrome/);
    process.env.CHROME = process.execPath;
    await refused(dir, 'CHROME_LAUNCH', /did not start: .+PRODUCT_DEMO_NO_SANDBOX=1/);
  } finally { if (before === undefined) delete process.env.CHROME; else process.env.CHROME = before; }
});

test('a page cannot use the picture fallback to read other pages', async () => {
  const asked = [], other = createServer((req, res) => { asked.push(req.headers.cookie); res.writeHead(200, { 'content-type': req.url === '/a.png' ? 'image/png' : 'text/html' }).end('private'); });
  await new Promise((ok) => { other.listen(0, '127.0.0.1', ok); });
  const at = `http://127.0.0.1:${other.address().port}`;
  try {
    assert.deepEqual(Object.keys(await fetchOutside([`${at}/admin`, `${at}/a.png`], 'http://localhost/')), [`${at}/a.png`]);
    assert.deepEqual(asked, [undefined, undefined], 'no cookies');
    await assert.rejects(fetchOutside([`${at}/a.png`], 'http://localhost/', 4), (e) => e.message.startsWith(`NOT_INLINED: ${at}/a.png: larger than `));
    asked.length = 0;
    const port = other.address().port;
    const local = [`${at}/a.png`, `http://localhost:${port}/a.png`, `http://[::ffff:127.0.0.1]:${port}/a.png`];
    assert.deepEqual(await fetchOutside(local, 'http://93.184.215.14/'), {}, 'a page on the internet gets nothing from this machine');
    assert.equal(asked.length, 0);
  } finally { other.close(); other.closeAllConnections(); }
});

test('the example captures, and every lift matches the page', async () => {
  const dir = join(TMP, 'tasks');
  await cp(EXAMPLE, dir, { recursive: true, filter: (f) => !/[/\\](lifts(\.\w+)?|out)$/.test(f) });
  const report = await capture(dir);
  assert.deepEqual(Object.keys(report.lifts), ['before', 'after']);
  for (const [name, l] of Object.entries(report.lifts)) {
    assert.ok(l.fidelity.pass && l.fidelity.ssim >= 0.995 && l.fidelity.tile <= 16, name);
    assert.deepEqual(l.warnings, [], name);
  }
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'lifts', 'lift-report.json'), 'utf8')), report);
  const { x, y, w, h } = JSON.parse(await readFile(join(dir, 'lifts/before/parts.json'), 'utf8')).parts.plan.box;
  const expected = { x: x + w / 2, y: y + h / 2, box: [x, y, w, h] };
  assert.deepEqual(report.lifts.before.click, expected);
  assert.equal(report.lifts.after.click, undefined);
  delete report.lifts.before.click;
  await rm(join(dir, 'app'), { recursive: true });
  await recoverClicks(dir, 'lifts', report, async (root, file) => join(root, file));
  assert.deepEqual(report.lifts.before.click, expected);
});
