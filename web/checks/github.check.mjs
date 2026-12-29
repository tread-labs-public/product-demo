import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import { clientAddress, handleGithub } from '../server/github.mjs'

const origin = 'https://studio.example.com'
const localFetch = globalThis.fetch
const revision = 'a'.repeat(40)
const api = 'https://api.github.com'
const tokenUrl = 'https://github.com/login/oauth/access_token'
const repo = 'sample/editor'
const source = '/api/source?repo=' + repo
const metadata = { full_name: repo, private: false, visibility: 'public', language: 'JavaScript', description: 'A text editor', topics: ['editing'], stargazers_count: 12 }
const blob = (path, size = 400) => ({ path, size, type: 'blob', mode: '100644' })
const png = 'iVBORw0KGgoAAAANSUhEUgAAAUAAAAC0AQAAAADNn8i8AAAACXBIWXMAAAABAAAAAQBPJcTWAAAAVUlEQVR4nO3QMQ0AMAwDwYzFUU7lT6UUPETycgZgvW5uuHnhJl78uN94wjUbOXLkyLHRyJEjR46NRo4cOXJsNHLkyJFjo5EjR44cG40cOXLk2Ghcd/z+ybYsBWQCZgAAAABJRU5ErkJggg=='
const webp = 'UklGRiIAAABXRUJQVlA4TBYAAAAvP8EsAAcQEf0PACjS//8U0f/U/x8A'
const grant = { access_token: 'test-token', scope: '', token_type: 'bearer' }
const profile = { login: 'sample', name: 'User', email: 'private@example.com' }
const device = { user_code: 'ABCD-WXYZ', device_code: 'server-only', expires_in: 900, interval: 5 }
const start = '/api/github/device/start'
const poll = '/api/github/device/poll'
const post = { origin }
let time = Date.now()

async function studio(t, mode = 'anonymous') {
  delete process.env.GITHUB_CLIENT_ID
  delete process.env.GITHUB_CLIENT_SECRET
  if (mode !== 'anonymous') process.env.GITHUB_CLIENT_ID = 'example'
  if (mode === 'oauth') process.env.GITHUB_CLIENT_SECRET = 'test-only'
  time += 30_000_000
  t.mock.method(Date, 'now', () => time)
  const responses = []
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, ...init })
    init.signal.throwIfAborted()
    const next = responses.shift()
    if (next === undefined) throw Error('Unexpected request')
    if (next instanceof Response) return next
    if (typeof next === 'string' || Buffer.isBuffer(next)) return new Response(next)
    return Response.json(next)
  })
  const server = createServer(async (req, res) => {
    const handled = await handleGithub(req, res, new URL(req.url, origin))
    if (!handled) res.writeHead(418).end()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  async function send(path, headers = {}, method = 'GET') {
    const result = await localFetch(base + path, { headers, method, redirect: 'manual' })
    const json = result.headers.get('content-type')?.includes('application/json')
    const body = json ? await result.json() : await result.text()
    const cookies = result.headers.getSetCookie()
    if (result.status >= 400 && result.status !== 418) {
      assert.deepEqual(Object.keys(body), ['error'])
      assert.equal(typeof body.error, 'string')
    }
    return {
      status: result.status, body, headers: result.headers, cookies,
      cookie: cookies[0]?.split(';')[0],
      location: result.headers.get('location'),
    }
  }
  const submit = (path, cookie) => send(path, cookie ? { ...post, cookie } : post, 'POST')
  return { responses, calls, send, submit }
}

test('public-only operation, route handoff, allowed methods and browser origins', async t => {
  const { send, calls } = await studio(t)
  assert.equal((await send('/elsewhere')).status, 418)
  const status = await send('/api/session')
  assert.deepEqual(status.body, { user: null, configured: false })
  assert.match(status.headers.get('cache-control'), /no-store/)
  assert.equal((await send('/api/github/login')).status, 503)
  assert.equal((await send('/api/repos')).status, 401)
  assert.equal((await send('/api/logout')).status, 405)
  assert.equal((await send('/api/logout', {}, 'POST')).status, 403)
  assert.equal((await send('/api/logout', { origin: 'https://other.example.com' }, 'POST')).status, 403)
  assert.equal((await send(source, { 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal(calls.length, 0)
})

test('rejects ambiguous repository names and never follows upstream redirects', async t => {
  const { send, responses, calls } = await studio(t)
  for (const invalid of ['a', 'a/.', 'a/..', 'a//b', 'a/b/c', 'a/b%2Fc', 'a/b%00', 'a/b%3Fd', 'a/b&repo=c/d', 'a/b%5Cc', 'https://example.org/repo']) {
    assert.equal((await send('/api/source?repo=' + invalid)).status, 400)
  }
  assert.equal(calls.length, 0)
  responses.push(Response.redirect('https://example.org'), { ...metadata, private: true }, { ...metadata, visibility: 'internal' })
  assert.equal((await send(source)).status, 502)
  assert.equal((await send(source)).status, 404)
  assert.equal((await send(source)).status, 404)
  assert.equal(calls.length, 3)
  assert.ok(calls.every(call => call.redirect === 'manual' && call.url === api + '/repos/' + repo))
})

test('pins README and screenshot to one commit, keeps regular paths and coalesces imports', async t => {
  const { send, responses, calls } = await studio(t)
  const readme = '# Editor\n![external](https://example.org/untrusted.jpg)\n<img src="../art/first%20look.png?raw=1">'
  const tree = [
    blob('docs/README.md'), blob('art/first look.png'), blob('index.js'), blob('untrusted.jpg'),
    blob('../preview.png'), { ...blob('shortcut'), mode: '120000' }, { type: 'tree', path: 'docs' },
  ]
  responses.push(metadata, revision, { tree }, readme, Buffer.from(png, 'base64'))
  const [first, second] = await Promise.all([send(source), send(source.replace(repo, 'Sample/Editor'))])
  assert.equal(first.status, 200)
  assert.deepEqual(first.body, {
    fullName: repo, description: metadata.description, language: metadata.language, topics: ['editing'], stars: 12,
    readme, revision, files: ['index.js', 'untrusted.jpg', 'docs/README.md', 'art/first look.png'],
    screenshot: 'data:image/png;base64,' + png,
  })
  assert.deepEqual(second.body, first.body)
  assert.deepEqual(calls.map(call => call.url), [
    api + '/repos/' + repo, api + '/repos/' + repo + '/commits/HEAD',
    api + '/repos/' + repo + '/git/trees/' + revision + '?recursive=1',
    'https://raw.githubusercontent.com/' + repo + '/' + revision + '/docs/README.md',
    'https://raw.githubusercontent.com/' + repo + '/' + revision + '/art/first%20look.png',
  ])
  assert.ok(calls.every(call => !call.headers.Authorization && call.signal instanceof AbortSignal))
  time += 121000
  responses.push(new Response('private details', { status: 404 }))
  assert.equal((await send(source)).status, 404)
})

test('skips redirects, oversized files, mislabeled content and large decoded dimensions', async t => {
  const { send, responses, calls } = await studio(t)
  const huge = Buffer.from(png, 'base64')
  huge.writeUInt32BE(9000, 16)
  const tree = [blob('README.md'), blob('preview.png', 10_000_000), blob('demo.svg'), blob('screen.jpg'), blob('editor.png')]
  responses.push(metadata, revision, { tree }, 'a'.repeat(200_000), '<svg onload="alert(1)">'.repeat(5), huge)
  const result = await send(source)
  assert.equal(result.status, 200)
  assert.equal(result.body.readme.length, 48_000)
  assert.equal(result.body.screenshot, undefined)
  assert.ok(!calls.some(call => /demo\.svg|preview\.png/.test(call.url)))
  time += 121000
  responses.push(metadata, revision, { tree }, '', Response.redirect('https://example.org/'), Buffer.alloc(2 ** 21 + 1))
  assert.equal((await send(source)).body.screenshot, undefined)
  assert.equal(calls.at(-1).redirect, 'manual')
})

test('detects JPEG bytes independently of the filename and ignores external image links', async t => {
  const { send, responses, calls } = await studio(t)
  const jpeg = '/9j/4AAQSkZJRgABAgAAAQABAAD//gAPTGF2YzYzLjEuMTAwAP/bAEMACAQEBAQEBQUFBQUFBgYGBgYGBgYGBgYGBgcHBwgICAcHBwYGBwcICAgICQkJCAgICAkJCgoKDAwLCw4ODhERFP/EAE0AAQEAAAAAAAAAAAAAAAAAAAAGAQEBAQAAAAAAAAAAAAAAAAAABQcQAQAAAAAAAAAAAAAAAAAAAAARAQAAAAAAAAAAAAAAAAAAAAD/wAARCAB4APADASIAAhEAAxEA/9oADAMBAAIRAxEAPwCZAVWfgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP/2Q=='
  const tree = [blob('README.md'), blob('external.jpg'), blob('product.png')]
  responses.push(metadata, revision, { tree }, '![A](https://example.org/external.jpg) ![B](product.png)', Buffer.from(jpeg, 'base64'))
  const result = await send(source)
  assert.equal(result.body.screenshot, 'data:image/jpeg;base64,' + jpeg)
  assert.equal(calls.at(-1).url, 'https://raw.githubusercontent.com/' + repo + '/' + revision + '/product.png')
})

test('falls back to a bounded root tree and accepts an actual WebP screenshot without a README', async t => {
  const { send, responses, calls } = await studio(t)
  responses.push(metadata, revision, Buffer.alloc(3 * 1024 * 1024 + 1), { tree: [blob('screenshot.webp')] }, Buffer.from(webp, 'base64'))
  const result = await send(source)
  assert.equal(result.status, 200)
  assert.equal(result.body.readme, '')
  assert.equal(result.body.screenshot, 'data:image/webp;base64,' + webp)
  assert.equal(calls[3].url, api + '/repos/' + repo + '/git/trees/' + revision)
})

test('bounds upstream errors and anonymous misses, and stops requests on timeout', async t => {
  const { send, responses, calls } = await studio(t)
  responses.push(new Response('do not echo', { status: 429 }), 'not json', Buffer.alloc(140_000), metadata, 'invalid revision')
  const limited = await send(source)
  assert.equal(limited.status, 429)
  assert.doesNotMatch(limited.body.error, /do not echo/)
  assert.equal((await send(source)).status, 502)
  assert.equal((await send(source)).status, 413)
  assert.equal((await send(source)).status, 502)
  t.mock.method(AbortSignal, 'timeout', () => AbortSignal.abort())
  assert.equal((await send(source)).status, 504)
  const rate = await send(source)
  assert.equal(rate.status, 429)
  assert.ok(rate.headers.has('retry-after'))
  assert.equal(calls.length, 6)
})

async function beginOAuth(send) {
  const result = await send('/api/github/login')
  const login = new URL(result.location)
  const params = login.searchParams
  assert.equal(result.status, 302)
  assert.equal(login.origin + login.pathname, 'https://github.com/login/oauth/authorize')
  assert.equal(params.get('client_id'), 'example')
  assert.equal(params.get('redirect_uri'), origin + '/api/github/callback')
  assert.equal(params.get('scope'), '')
  assert.equal(params.get('code_challenge_method'), 'S256')
  assert.match(params.get('state'), /^[a-zA-Z0-9_-]{43}$/)
  assert.match(result.cookies[0], /^__Host-.*; Path=\/; HttpOnly; SameSite=Lax; Max-Age=600; Secure$/)
  assert.ok(!result.location.includes('test-only'))
  const callback = '/api/github/callback?code=ok&state=' + params.get('state')
  return { callback, cookie: result.cookie, challenge: params.get('code_challenge') }
}

test('uses one-time browser state and PKCE, keeps credentials server-side and logs out', async t => {
  const { send, submit, responses, calls } = await studio(t, 'oauth')
  const login = await beginOAuth(send)
  const browser = { cookie: login.cookie, 'sec-fetch-site': 'cross-site' }
  assert.equal((await send(login.callback)).status, 400)
  assert.equal((await send(login.callback + 'x', browser)).status, 400)
  assert.equal((await send(login.callback + '&state=other', browser)).status, 400)
  assert.equal(calls.length, 0)

  responses.push(grant, profile)
  const result = await send(login.callback, browser)
  assert.equal(result.status, 302)
  assert.equal(result.location, '/studio')
  assert.match(result.cookies[0], /^__Host-.*; Path=\/; HttpOnly; SameSite=Lax; Max-Age=28800; Secure$/)
  assert.doesNotMatch(result.cookies.join(' '), /test-token|test-only/)
  assert.notEqual(login.cookie, result.cookie)
  assert.equal(calls[0].url, tokenUrl)
  assert.equal(calls[0].method, 'POST')
  assert.equal(calls[0].body.get('client_secret'), 'test-only')
  assert.equal(calls[0].body.get('redirect_uri'), origin + '/api/github/callback')
  const verifier = calls[0].body.get('code_verifier')
  assert.equal(createHash('sha256').update(verifier).digest('base64url'), login.challenge)
  assert.equal(calls[1].url, api + '/user')
  assert.equal(calls[1].headers.Authorization, 'Bearer test-token')
  assert.equal((await send(login.callback, browser)).status, 400)
  const session = { cookie: result.cookie }
  assert.deepEqual((await send('/api/session', session)).body, { configured: true, user: { login: 'sample' } })
  const hidden = { ...metadata, private: true, full_name: 'sample/hidden' }
  const foreign = { ...metadata, full_name: 'other/editor' }
  responses.push([metadata, foreign, hidden, ...Array(97).fill(metadata)], [{ ...metadata, full_name: 'sample/library' }])
  assert.deepEqual((await send('/api/repos', session)).body.repos, [repo, 'sample/library'])
  assert.match(calls[2].url, /visibility=public&affiliation=owner/)
  assert.match(calls[3].url, /page=2$/)
  responses.push(metadata, revision, { tree: [blob('README.md')] }, '# Hello')
  assert.equal((await send(source, session)).body.readme, '# Hello')
  assert.equal(calls.at(-2).headers.Authorization, 'Bearer test-token')
  assert.equal(calls.at(-1).headers.Authorization, undefined)
  const logout = await submit('/api/logout', result.cookie)
  assert.equal(logout.status, 200)
  assert.ok(logout.cookies.every(cookie => cookie.includes('Max-Age=0')))
  assert.equal((await send('/api/session', session)).body.user, null)
  assert.equal((await send('/api/repos', session)).status, 401)
})

test('rejects expired state and inherited scopes, expires and invalidates sessions', async t => {
  const { send, responses, calls } = await studio(t, 'oauth')
  const first = await beginOAuth(send)
  time += 601_000
  assert.equal((await send(first.callback, { cookie: first.cookie })).status, 400)
  assert.equal(calls.length, 0)
  const broad = await beginOAuth(send)
  responses.push({ ...grant, scope: 'repo' })
  assert.equal((await send(broad.callback, { cookie: broad.cookie })).status, 403)
  assert.equal(calls.length, 1)
  const short = await beginOAuth(send)
  responses.push({ ...grant, expires_in: 60 }, profile)
  const session = await send(short.callback, { cookie: short.cookie })
  assert.match(session.cookies[0], /Max-Age=60;/)
  time += 61_000
  assert.equal((await send('/api/session', { cookie: session.cookie })).body.user, null)
  const next = await beginOAuth(send)
  responses.push(grant, profile, new Response('invalid', { status: 401 }))
  const { cookie } = await send(next.callback, { cookie: next.cookie })
  assert.equal((await send('/api/repos', { cookie })).status, 401)
  assert.equal((await send('/api/session', { cookie })).body.user, null)
})

test('device login limits polling, respects slowdown and never exposes the backend code', async t => {
  const { send, submit, calls, responses } = await studio(t, 'device')
  assert.equal((await send('/api/session')).body.configured, true)
  const page = await send('/api/github/login')
  assert.equal(page.status, 200)
  const nonce = /<script nonce="([^"]+)"/.exec(page.body)[1]
  assert.ok(page.headers.get('content-security-policy').includes("script-src 'nonce-" + nonce + "'"))
  assert.match(page.body, /location\.replace\('\/studio'\)/)
  assert.equal((await send(start, { origin: 'https://other.example.org' }, 'POST')).status, 403)
  assert.equal((await submit(poll)).status, 410)
  responses.push({ ...device, verification_uri: 'https://example.org' })
  const result = await submit(start)
  assert.deepEqual(result.body, { userCode: device.user_code, verificationUri: 'https://github.com/login/device', expiresIn: 900, interval: 5 })
  assert.equal(calls[0].url, 'https://github.com/login/device/code')
  assert.deepEqual(Object.fromEntries(calls[0].body), { client_id: 'example', scope: '' })
  assert.doesNotMatch(result.cookie, /server-only|ABCD/)
  const check = () => submit(poll, result.cookie)
  assert.deepEqual((await check()).body, { pending: true, interval: 5 })
  assert.equal(calls.length, 1)
  responses.push({ error: 'authorization_pending' }, { error: 'slow_down', interval: 10 }, grant, profile)
  time += 5000
  assert.equal((await check()).body.pending, true)
  assert.equal(calls[1].url, tokenUrl)
  assert.deepEqual(Object.fromEntries(calls[1].body), {
    client_id: 'example', device_code: device.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
  })
  time += 5000
  assert.deepEqual((await check()).body, { pending: true, interval: 10 })
  time += 9999
  assert.equal((await check()).body.pending, true)
  assert.equal(calls.length, 3)
  time += 1
  const authorized = await check()
  assert.deepEqual(authorized.body, { pending: false, user: { login: 'sample' } })
  assert.equal((await send('/api/session', { cookie: authorized.cookie })).body.user.login, 'sample')
  assert.equal((await check()).status, 410)
  assert.equal(calls.length, 5)
})

test('device denial, logout and expiry close a flow and repeated starts are limited', async t => {
  const { submit, responses, calls } = await studio(t, 'device')
  responses.push(device, { error: 'access_denied' }, device, { ...device, expires_in: 1 }, device, device)
  const denied = await submit(start)
  time += 5000
  assert.equal((await submit(poll, denied.cookie)).status, 403)
  assert.equal((await submit(poll, denied.cookie)).status, 410)
  const canceled = await submit(start)
  await submit('/api/logout', canceled.cookie)
  assert.equal((await submit(poll, canceled.cookie)).status, 410)
  const short = await submit(start)
  time += 2000
  assert.equal((await submit(poll, short.cookie)).status, 410)
  await submit(start)
  await submit(start)
  assert.equal((await submit(start)).status, 429)
  assert.equal(calls.length, 6)
})

test('a single trusted proxy separates public users without trusting earlier hops', t => {
  const old = process.env.TRUST_PROXY
  t.after(() => {
    if (old === undefined) delete process.env.TRUST_PROXY
    else process.env.TRUST_PROXY = old
  })
  const req = { socket: { remoteAddress: '127.0.0.1' }, headers: { 'x-forwarded-for':'spoofed, 192.0.2.2' } }
  delete process.env.TRUST_PROXY
  assert.equal(clientAddress(req),'127.0.0.1')
  process.env.TRUST_PROXY = '1'
  assert.equal(clientAddress(req),'192.0.2.2')
  req.headers['x-forwarded-for'] = '192.0.2.3, 2001:db8::abcd'
  assert.equal(clientAddress(req),'2001:db8::abcd')
  req.headers['x-forwarded-for'] = 'invalid'
  assert.equal(clientAddress(req),'127.0.0.1')
})

test('a late response cannot clear a newer session', async t => {
  const { submit, send, responses } = await studio(t,'device')
  responses.push(device,grant,profile)
  const login = await submit(start)
  time += 5000
  const { cookie } = await submit(poll,login.cookie)
  const stale = await send('/api/repos', {cookie:'invalid=ignored'})
  assert.equal(stale.status,401)
  assert.deepEqual(stale.cookies,[])
  const previous = await submit(poll,login.cookie)
  assert.equal(previous.status,410)
  assert.deepEqual(previous.cookies,[])
  const end = await submit('/api/logout',cookie)
  assert.match(end.cookies[0],/Max-Age=0/)
  const again = await submit('/api/logout',cookie)
  assert.deepEqual(again.cookies,[])
})

test('imports only defined interface evidence from public source at the pinned commit',async t=>{
  const {send,responses,calls}=await studio(t)
  responses.push(metadata, revision, {tree:[blob('index.html')]},
    '<title>Flow editor</title><button>Draw a line</button><script>privateFunction()</script>')
  const result=await send(source)
  assert.equal(result.status,200)
  assert.deepEqual(result.body.ui,{title:'Flow editor',actions:['Draw a line']})
  assert.doesNotMatch(JSON.stringify(result.body),/privateFunction|<script>/)
  assert.equal(calls.at(-1).url,'https://raw.githubusercontent.com/'+repo+'/'+revision+'/index.html')
})

test('prefers a product editor over an annotated guide, a banner and a mobile screen', async t => {
  const { send, responses, calls } = await studio(t)
  const tree = [
    blob('docs/welcome-screen-overview.png'), blob('public/screenshots/sharing.png'),
    blob('.github/assets/banner-dark.png'), blob('.github/assets/banner/editor-dark.png'),
  ]
  responses.push(metadata, revision, { tree }, Buffer.from(png, 'base64'))
  assert.equal((await send(source)).status, 200)
  assert.ok(calls.at(-1).url.endsWith('/.github/assets/banner/editor-dark.png'))
})

test('guest examples survive a burst of imports and a quota error offers sign-in', async t => {
  const { send, responses, calls } = await studio(t, 'device')
  const demo = '/api/source?repo=vitejs/vite'
  responses.push({ ...metadata, full_name: 'vitejs/vite' }, revision, { tree: [] }, new Response('', { status: 429 }))
  assert.equal((await send(demo)).status, 200)
  time += 600_000
  assert.equal((await send(demo)).status, 200)
  assert.equal(calls.length, 3)
  assert.match((await send(source)).body.error, /Sign in with GitHub/)
})
