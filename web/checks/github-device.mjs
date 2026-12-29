import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { devicePage } from '../server/github-device.mjs'

const origin = 'https://studio.example.invalid'
const login = origin + '/api/github/login'
const start = { userCode: 'H8KG-TY2R', expiresIn: 900, interval: 5, verificationUri: 'https://other.invalid' }
let browser

before(async () => { browser = await chromium.launch({ channel: 'chrome', headless: true }) })
after(async () => browser?.close())

function documentResponse() {
  const headers = {}
  let body
  devicePage({
    setHeader(name, value) { headers[name.toLowerCase()] = value },
    end(html) { body = html },
  })
  return { headers, body }
}

async function open(t, ...responses) {
  const context = await browser.newContext({ reducedMotion: 'reduce', serviceWorkers: 'block' })
  const errors = []
  const calls = []
  context.setDefaultTimeout(5000)
  context.on('weberror', event => errors.push(event.error().message))
  t.after(async () => {
    await context.close()
    assert.deepEqual(errors, [])
  })
  await context.route('**/*', async route => {
    const request = route.request()
    const url = request.url()
    if (url === login) return route.fulfill(documentResponse())
    if (url === origin + '/studio') return route.fulfill({ body: 'Studio' })
    const action = url.slice(url.lastIndexOf('/') + 1)
    if (!['start', 'poll'].includes(action) || url !== origin + '/api/github/device/' + action ||
      request.method() !== 'POST' || request.postData() || !responses.length) {
      errors.push('Unexpected request to ' + url)
      return route.abort()
    }
    calls.push(action)
    const response = await responses.shift()
    if (!response) return route.abort()
    return route.fulfill(response)
  })
  const page = await context.newPage()
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText(text) {
        if (window.blockCopy) throw Error('Unavailable')
        window.copied = text
      },
    } })
  })
  await page.clock.install({ time: 100000 })
  await page.clock.pauseAt(101000)
  await page.goto(login)
  return { page, calls }
}

test('each page restricts styles and scripts to its own fresh nonce', () => {
  const { headers, body } = documentResponse()
  const nonce = /<script nonce="([^"]+)"/.exec(body)[1]
  assert.ok(body.includes('<style nonce="' + nonce + '">'))
  assert.ok(!documentResponse().body.includes(nonce))
  assert.equal(headers['content-security-policy'], [
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
    "connect-src 'self'", "style-src 'nonce-" + nonce + "'", "script-src 'nonce-" + nonce + "'",
  ].join('; '))
})

test('the code fits narrow screens and supports keyboard copy, manual selection and cancel', async t => {
  const { page, calls } = await open(t, { json: start })
  const code = page.locator('code')
  const copy = page.getByRole('button', { name: 'Copy code' })
  const verify = page.getByRole('link', { name: /Open GitHub/ })
  await copy.waitFor()
  assert.equal(await code.innerText(), start.userCode)
  assert.equal(await page.getByRole('timer').innerText(), '15:00')
  assert.equal(await verify.getAttribute('href'), 'https://github.com/login/device')
  assert.equal(await verify.getAttribute('rel'), 'noopener noreferrer')
  assert.equal(await verify.getAttribute('target'), '_blank')
  for (const width of [1280, 480, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 800 })
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    const box = await copy.boundingBox()
    const text = await code.boundingBox()
    assert.ok(box.width >= 44 && box.height >= 44 && text.x + text.width <= box.x)
    assert.ok(await code.evaluate(node => node.scrollWidth <= node.clientWidth))
    assert.equal(await page.evaluate(() => document.getAnimations().length), 0)
  }
  await page.keyboard.press('Tab')
  assert.ok(await copy.evaluate(node => node.matches(':focus-visible')))
  await page.keyboard.press('Enter')
  await page.getByText('Code copied', { exact: true }).waitFor({ state: 'attached' })
  assert.equal(await page.evaluate(() => window.copied), start.userCode)
  await page.evaluate(() => { window.blockCopy = true })
  await page.keyboard.press('Space')
  await page.getByText(/Code selected/).waitFor()
  assert.equal(await page.evaluate(() => window.getSelection().toString()), start.userCode)
  await page.keyboard.press('Tab')
  assert.ok(await verify.evaluate(node => node.matches(':focus-visible')))
  await page.keyboard.press('Escape')
  await page.getByText('Sign-in canceled').waitFor()
  assert.equal(await code.textContent(), '')
  await page.clock.fastForward(15000)
  assert.deepEqual(calls, ['start'])
  await page.getByRole('link', { name: 'Back to Studio' }).click()
  await page.waitForURL(origin + '/studio')
})

test('expired codes disappear and a retry follows the updated polling interval', async t => {
  const { page, calls } = await open(t,
    { json: { ...start, expiresIn: 2 } },
    { json: { ...start, userCode: 'ABCD-WXYZ', interval: 1 } },
    { json: { pending: true, interval: 3 } },
    { json: { pending: false, user: { login: 'example' } } },
  )
  await page.getByText(start.userCode).waitFor()
  await page.clock.fastForward(2000)
  await page.getByText('Your code expired').waitFor()
  assert.equal(await page.locator('code').textContent(), '')
  await page.keyboard.press('Enter')
  await page.getByText('ABCD-WXYZ').waitFor()
  const poll = page.waitForResponse('**/device/poll')
  await page.clock.fastForward(1000)
  await (await poll).finished()
  await page.getByText('Waiting for approval').waitFor()
  await page.clock.fastForward(2000)
  assert.deepEqual(calls, ['start', 'start', 'poll'])
  await page.clock.fastForward(1000)
  await page.waitForURL(origin + '/studio')
  assert.deepEqual(calls, ['start', 'start', 'poll', 'poll'])
})

test('network failures, denial and an expired session all offer a fresh attempt', async t => {
  const { page } = await open(t, null, { json: start },
    { status: 403, json: { error: 'GitHub did not approve this sign-in.' } },
    { json: start }, { status: 410, json: { error: 'Expired' } })
  await page.getByText('Check your connection and try again.').waitFor()
  for (const message of ['GitHub did not approve this sign-in.', 'Your code expired']) {
    await page.getByRole('button', { name: 'Try again' }).click()
    await page.getByText(start.userCode).waitFor()
    await page.clock.fastForward(5000)
    await page.getByText(message).waitFor()
    assert.equal(await page.locator('code').textContent(), '')
    assert.equal(await page.getByRole('link', { name: /Open GitHub/ }).count(), 0)
  }
})

test('canceling while a code is being requested ignores late replies', async t => {
  const pending = Promise.withResolvers()
  const { page, calls } = await open(t, pending.promise, { json: start })
  await page.getByText('Requesting your code…').waitFor()
  await page.getByRole('button', { name: 'Cancel' }).click()
  pending.resolve({ json: { ...start, userCode: 'LATE-CODE' } })
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByText(start.userCode).waitFor()
  assert.deepEqual(calls, ['start', 'start'])
  assert.equal(await page.locator('code').textContent(), start.userCode)
})

test('a late poll cannot redirect a canceled page', async t => {
  const pending = Promise.withResolvers()
  const { page, calls } = await open(t, { json: start }, pending.promise)
  await page.getByText(start.userCode).waitFor()
  const poll = page.waitForRequest('**/device/poll')
  await page.clock.fastForward(5000)
  await poll
  await page.getByRole('button', { name: 'Cancel' }).click()
  pending.resolve({ json: { pending: false } })
  await page.clock.fastForward(15000)
  await page.getByText('Sign-in canceled').waitFor()
  assert.equal(page.url(), login)
  assert.deepEqual(calls, ['start', 'poll'])
})
