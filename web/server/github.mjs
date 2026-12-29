import { createHash, randomBytes } from 'node:crypto'
import { isIP } from 'node:net'
import { devicePage } from './github-device.mjs'
import { badResponse, githubClient, GithubError } from './github-http.mjs'
import { importSource, listRepos, validOwner, validRepo } from './github-source.mjs'

const routes = new Map([
  ['/api/session', 'GET'],
  ['/api/github/login', 'GET'],
  ['/api/github/callback', 'GET'],
  ['/api/github/device/start', 'POST'],
  ['/api/github/device/poll', 'POST'],
  ['/api/logout', 'POST'],
  ['/api/repos', 'GET'],
  ['/api/source', 'GET'],
])

const sessions = new Map()
const flows = new Map()
const traffic = new Map()
const imports = new Map()
const randomId = () => randomBytes(32).toString('base64url')
const expired = () => new GithubError(410, 'This sign-in expired. Please start again.')

setInterval(() => {
  for (const map of [sessions, flows, traffic, imports]) {
    for (const [key, entry] of map) {
      if (entry.expires <= Date.now()) map.delete(key)
    }
  }
}, 60_000).unref()

export function clientAddress(req) {
  // The platform appends the client at the last hop. A direct server trusts no forwarded headers.
  if (process.env.TRUST_PROXY === '1') {
    const last = req.headers['x-forwarded-for']?.split(',').at(-1)?.trim()
    if (last && isIP(last)) return last
  }
  return req.socket.remoteAddress
}

function limit(key, max, window = 60_000) {
  let entry = traffic.get(key)
  if (!entry || entry.expires <= Date.now()) {
    if (traffic.size >= 8192) throw new GithubError(429, 'Too many requests. Please try again later.')
    entry = { count: 0, expires: Date.now() + window }
    traffic.set(key, entry)
  }
  if (++entry.count > max) {
    const error = new GithubError(429, 'Too many requests. Please try again later.')
    error.retryAfter = Math.ceil((entry.expires - Date.now()) / 1000)
    throw error
  }
}

function json(res, data, status = 200) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

function redirect(res, location) {
  res.writeHead(302, { Location: location })
  res.end()
}

function cookieStore(req, res, url, map, key) {
  const secure = url.protocol === 'https:'
  const name = (secure ? '__Host-' : '') + 'product-demo-' + key
  const cookies = (req.headers.cookie ?? '').split(';').map(part => part.trim())
  const id = cookies.find(part => part.startsWith(name + '='))?.slice(name.length + 1)
  const record = map.get(id)
  const current = () => record?.origin === url.origin && record.expires > Date.now() && map.get(id) === record
  function write(value, seconds) {
    res.appendHeader('Set-Cookie',
      `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure ? '; Secure' : ''}`)
  }
  return {
    get: () => current() ? record : null,
    clear() {
      if (!current()) return
      map.delete(id)
      write('', 0)
    },
    replace(data, seconds) {
      if (current()) map.delete(id)
      if (map.size >= 4096) throw new GithubError(503, 'Sign-in is busy. Please try again later.')
      const next = randomId()
      map.set(next, { ...data, origin: url.origin, expires: Date.now() + seconds * 1000 })
      write(next, seconds)
    },
  }
}

function checkOrigin(req, url) {
  if (url.pathname === '/api/github/callback') return
  const origin = req.headers.origin
  const site = req.headers['sec-fetch-site']
  if (((origin !== undefined || req.method === 'POST') && origin !== url.origin)
    || (site && site !== 'same-origin' && site !== 'none')) {
    throw new GithubError(403, 'Open the studio to make this request.')
  }
}

async function signIn(grant, flowCookie, sessionCookie) {
  if (grant.error) throw new GithubError(403, 'GitHub did not approve this sign-in. Please try again.')
  if (typeof grant.access_token !== 'string' || !/^[\w.-]{1,1024}$/.test(grant.access_token)) throw badResponse()
  // Previously authorized apps can inherit scopes from earlier grants.
  if (grant.scope) throw new GithubError(403, 'Please revoke prior permissions for this app and sign in again.')
  const lifetime = grant.expires_in ?? 28800
  if (!Number.isSafeInteger(lifetime) || lifetime < 1) throw expired()
  const profile = await githubClient(grant.access_token).api('/user')
  if (!validOwner(profile.login)) throw badResponse()
  if (!flowCookie.get()) throw expired()
  const user = { login: profile.login }
  sessionCookie.replace({ token: grant.access_token, user }, Math.min(lifetime, 28800))
  return user
}

async function startDevice(res, clientId, flowCookie) {
  const response = await githubClient().oauth('device/code', { client_id: clientId, scope: '' })
  if (response.error) throw new GithubError(503, 'GitHub device sign-in is unavailable. Check the app settings.')
  const { device_code: code, user_code: userCode, expires_in: expiry, interval = 5 } = response
  if (typeof code !== 'string' || !/^[\w-]{1,256}$/.test(code)
    || typeof userCode !== 'string' || !/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(userCode)
    || !Number.isSafeInteger(expiry) || expiry < 1 || !Number.isSafeInteger(interval) || interval < 1) throw badResponse()
  const expiresIn = Math.min(expiry, 900)
  flowCookie.replace({ code, interval, next: Date.now() + interval * 1000 }, expiresIn)
  json(res, { userCode, verificationUri: 'https://github.com/login/device', expiresIn, interval })
}

async function pollDevice(res, clientId, flowCookie, sessionCookie) {
  const flow = flowCookie.get()
  if (!flow?.code) throw expired()
  const pending = () => json(res, { pending: true, interval: flow.interval })
  if (flow.busy || Date.now() < flow.next) return pending()
  flow.busy = true
  try {
    const grant = await githubClient().oauth('oauth/access_token', {
      client_id: clientId, device_code: flow.code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    })
    if (grant.error === 'slow_down') {
      flow.interval = Math.max(flow.interval + 5, Number.isSafeInteger(grant.interval) ? grant.interval : 0)
      return pending()
    }
    if (grant.error === 'authorization_pending') return pending()
    let user
    try {
      if (grant.error === 'expired_token') throw expired()
      user = await signIn(grant, flowCookie, sessionCookie)
    } finally {
      flowCookie.clear()
    }
    json(res, { pending: false, user })
  } finally {
    flow.next = Date.now() + flow.interval * 1000
    flow.busy = false
  }
}

async function authorize(req, res, url, clientId, secret, flowCookie, sessionCookie) {
  if (!clientId) throw new GithubError(503, 'GitHub sign-in is not configured. You can still import a public repository.')
  const ip = clientAddress(req)
  const redirectUri = url.origin + '/api/github/callback'
  if (url.pathname === '/api/github/login') {
    limit('login:' + ip, 15)
    if (!secret) return devicePage(res)
    const state = randomId()
    const verifier = randomId()
    flowCookie.replace({ state, verifier }, 600)
    const query = new URLSearchParams({
      client_id: clientId, redirect_uri: redirectUri, state, scope: '',
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    })
    return redirect(res, 'https://github.com/login/oauth/authorize?' + query)
  }

  if (url.pathname === '/api/github/callback') {
    const flow = flowCookie.get()
    const states = url.searchParams.getAll('state')
    if (!secret || !flow?.state || flow.busy || states.length !== 1 || states[0] !== flow.state) {
      throw new GithubError(400, 'Invalid or expired sign-in. Please start again.')
    }
    flow.busy = true
    try {
      const codes = url.searchParams.getAll('code')
      if (url.searchParams.has('error') || codes.length !== 1 || !/^[\w.-]{1,512}$/.test(codes[0])) {
        throw new GithubError(400, 'GitHub sign-in was cancelled. Please try again.')
      }
      const grant = await githubClient().oauth('oauth/access_token', {
        client_id: clientId, client_secret: secret, redirect_uri: redirectUri,
        code: codes[0], code_verifier: flow.verifier,
      })
      await signIn(grant, flowCookie, sessionCookie)
    } finally {
      flowCookie.clear()
    }
    return redirect(res, '/studio')
  }

  if (secret) throw new GithubError(404, 'Use the GitHub sign-in link.')
  if (url.pathname === '/api/github/device/start') {
    limit('device:' + ip, 5)
    limit('device', 40, 60_000)
    return startDevice(res, clientId, flowCookie)
  }
  limit('poll:' + ip, 60)
  return pollDevice(res, clientId, flowCookie, sessionCookie)
}

async function source(url, ip, session) {
  const names = url.searchParams.getAll('repo')
  if (names.length !== 1 || !validRepo(names[0])) {
    throw new GithubError(400, 'Enter a GitHub repository in the form owner/name.')
  }
  const repo = names[0].toLowerCase()
  if (session) {
    limit('import:' + session.user.login, 20)
    return importSource(githubClient(session.token), repo)
  }

  // Coalesce anonymous requests only. Three REST reads share one IP quota.
  limit('public:' + ip, 20)
  const cached = imports.get(repo)
  if (cached?.expires > Date.now()) return cached.promise
  limit('import-ip:' + ip, 5)
  limit('anonymous', 18, 3_600_000)
  const promise = importSource(githubClient(), repo)
  const example = repo === 'vitejs/vite' || 'https://github.com/' + repo === 'https://github.com/tread-labs-public/product-demo'
  imports.set(repo, { promise, expires: Date.now() + (example ? 3_600_000 : 120_000) })
  try {
    return await promise
  } catch (error) {
    imports.delete(repo)
    throw error
  }
}

export async function handleGithub(req, res, url) {
  const method = routes.get(url.pathname)
  if (!method) return false
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')

  const flowCookie = cookieStore(req, res, url, flows, 'login')
  const sessionCookie = cookieStore(req, res, url, sessions, 'session')
  const session = sessionCookie.get()
  try {
    if (req.method !== method) {
      res.setHeader('Allow', method)
      throw new GithubError(405, 'Method not allowed.')
    }
    checkOrigin(req, url)
    const secure = url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    const clientId = secure && process.env.GITHUB_CLIENT_ID?.trim()
    if (url.pathname === '/api/session') {
      json(res, { user: session?.user ?? null, configured: Boolean(clientId) })
    } else if (url.pathname === '/api/logout') {
      sessionCookie.clear()
      flowCookie.clear()
      json(res, { user: null })
    } else if (url.pathname === '/api/repos') {
      if (!session) throw new GithubError(401, 'Sign in with GitHub to list your public repositories.')
      limit('repos:' + session.user.login, 10)
      json(res, { repos: await listRepos(githubClient(session.token), session.user.login) })
    } else if (url.pathname === '/api/source') {
      json(res, await source(url, clientAddress(req), session))
    } else {
      await authorize(req, res, url, clientId, process.env.GITHUB_CLIENT_SECRET?.trim(), flowCookie, sessionCookie)
    }
  } catch (error) {
    const failure = error instanceof GithubError ? error : badResponse()
    if (failure.status === 401 && session) sessionCookie.clear()
    if (failure.retryAfter) res.setHeader('Retry-After', failure.retryAfter)
    const guestLimit = failure.status === 429 && url.pathname === '/api/source' && !session && process.env.GITHUB_CLIENT_ID
    json(res, { error: guestLimit
      ? 'Guest imports are busy. Sign in with GitHub to use your own quota, or try again later.'
      : failure.message }, failure.status)
  }
  return true
}
