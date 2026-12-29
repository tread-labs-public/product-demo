import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'

let browser, server, origin
before(async () => {
  const probe = createServer().listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  probe.close()
  origin = 'http://127.0.0.1:' + port
  const args = process.argv.includes('--dev') ? ['--dev'] : []
  server = spawn(process.execPath, ['server/index.mjs', ...args], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, PORT: String(port), APP_ORIGIN: origin, GITHUB_CLIENT_ID: '' },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error('Studio failed to start')
    }),
  ])
  browser = await chromium.launch({ channel: 'chrome', headless: true })
})

after(async () => {
  await browser?.close()
  server?.kill()
})

const user = { login: 'example' }
const source = {
  fullName: 'example/notebook',
  description: 'Write notes and share pages.',
  language: 'TypeScript',
  topics: ['markdown'],
  stars: 100,
  files: ['src/app.tsx', 'src/Notes.tsx'],
  revision: '9'.repeat(40),
  readme: '# Notebook\n## Features\n- Drag a note into a folder.\n- Export your notebook as a PDF.',
}
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const headline = (page) => page.getByLabel('Headline', { exact: true })
const confirm = (page, name) => button(page.getByRole('dialog'), name).click()
const notes = (page) => page.getByRole('list', { name: 'Timed comments' })
const guest = (page) => page.getByText('This browser · Guest').waitFor()

async function studio(t) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 840 } })
  context.setDefaultTimeout(8000)
  const errors = []
  context.on('weberror', (error) => errors.push(error.error().message))
  t.after(async () => {
    await context.close()
    assert.deepEqual(errors, [])
  })
  let current = user
  await context.route('**/api/session', (route) =>
    route.fulfill({ json: { configured: true, user: current } }),
  )
  await context.route('**/api/repos', (route) => route.fulfill({ json: { repos: [source.fullName] } }))
  await context.route('**/api/source?*', (route) => route.fulfill({ json: source }))
  await context.route('**/api/logout', (route) => {
    current = null
    return route.fulfill({ json: {} })
  })
  return async (prepare) => {
    const page = await context.newPage()
    if (prepare) await prepare(page)
    await page.goto(origin + '/studio')
    return page
  }
}

async function draft(open) {
  const page = await open()
  await page.getByLabel('Repository', { exact: true }).fill(source.fullName)
  await button(page, 'Create storyboard').click()
  await headline(page).waitFor()
  return page
}

async function edit(page) {
  await button(page, 'Edit draft').click()
  await headline(page).waitFor()
}

async function saved(page, action) {
  await page.evaluate(() => {
    window.written = false
    const channel = new BroadcastChannel('product-demo-library')
    channel.onmessage = (event) => {
      if (event.data !== 'saved') return
      channel.close()
      window.written = true
    }
  })
  await action()
  await page.waitForFunction(() => window.written)
}

async function assertEmpty(page) {
  const remaining = await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('product-demo-library')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const tx = db.transaction(['drafts', 'videos', 'notes'])
    const counts = ['drafts', 'videos', 'notes'].map((name) => tx.objectStore(name).count())
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error)
    })
    db.close()
    const legacy = Object.keys(localStorage).filter((key) => key.startsWith('product-demo:comments:'))
    return [...counts.map((count) => count.result), legacy.length]
  })
  assert.deepEqual(remaining, [0, 0, 0, 0], 'Deleted drafts, videos and notes must stay deleted')
}

test('confirming an old delete dialog preserves the newer edit', async (t) => {
  const open = await studio(t)
  const editor = await draft(open)
  const home = await open()
  await button(home, 'Delete film').click()
  await saved(editor, () => headline(editor).fill('Saved in another tab'))
  await confirm(home, 'Delete film')
  await home.getByRole('alert').filter({ hasText: 'changed in another tab' }).waitFor()
  await home.reload()
  await edit(home)
  assert.equal(await headline(home).inputValue(), 'Saved in another tab')
})

test('the next edit retries a failed save against the last durable revision', async (t) => {
  const open = await studio(t)
  const editor = await draft(open)
  const home = await open()
  await button(home, 'Edit draft').waitFor()
  await editor.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (...args) {
      const req = put.apply(this, args)
      if (this.name === 'drafts') {
        IDBObjectStore.prototype.put = put
        req.addEventListener('success', () => this.transaction.abort())
      }
      return req
    }
  })
  await headline(editor).fill('First edit')
  const warning = editor.getByRole('alert').filter({ hasText: 'could not save' })
  await warning.waitFor()
  await saved(editor, () => headline(editor).fill('Recovered edit'))
  await warning.waitFor({ state: 'hidden' })
  await home.reload()
  await edit(home)
  assert.equal(await headline(home).inputValue(), 'Recovered edit')
  assert.equal(await editor.getByRole('dialog').count(), 0)
})

async function comment(page, text) {
  await button(page, 'Comment here').click()
  await page.getByRole('textbox', { name: /^Comment at / }).fill(text)
  await button(page, 'Post').click()
}

async function watch(page) {
  await button(page, 'Watch').click()
  await page.waitForFunction(() => document.querySelector('video')?.duration > 0)
}

test('review follows the selected scene and keeps the last cut separate from later edits', async (t) => {
  const open = await studio(t)
  const page = await draft(open)
  const title = page.getByLabel('Film title')
  const download = page.getByRole('link', { name: 'Download video' })
  const comments = page.getByRole('region', { name: 'Review comments' })
  async function render() {
    await button(page, 'Render film').click()
    await download.waitFor({ timeout: 120000 })
    await page.waitForFunction(() => document.querySelector('video')?.duration > 0)
  }

  await title.fill('First cut')
  const seconds = Number(await page.getByLabel('Scene duration').inputValue())
  await render()
  const frame = Math.round(seconds * 30) + 15
  await page.locator('video').evaluate((video, frame) => { video.currentTime = (frame + 0.5) / 30 }, frame)
  await page.locator(`[role="slider"][aria-valuenow="${frame}"]`).waitFor()
  await comment(page, 'Hold this shot')
  await notes(page).getByText('Hold this shot').waitFor()

  await button(page, 'Edit video').click()
  await comments.getByText('Hold this shot').waitFor()
  const position = async () => Number(await page.getByLabel('Playhead').inputValue())
  assert.equal(await position(), seconds + 0.5)
  await button(page, 'Previous scene').click()
  await page.getByLabel('Scene duration').fill('5')
  await title.fill('Renamed draft')
  await comments.getByText('Hold this shot').click()
  assert.equal(await position(), 5.5)

  await button(page, 'Back').click()
  await button(page, 'Last cut').click()
  await page.getByRole('heading', { name: 'First cut' }).waitFor()
  await page.getByRole('status').filter({ hasText: 'Renamed draft' }).waitFor()
  assert.match(await download.getAttribute('download'), /^First cut\.(mp4|webm)$/)
  await notes(page).getByText('Hold this shot').click()
  await button(page, 'Edit video').click()
  assert.equal(await position(), 5.5)

  await render()
  assert.match(await download.getAttribute('download'), /^Renamed draft\.(mp4|webm)$/)
  await page.reload()
  await watch(page)
  await notes(page).getByText('Earlier cut', { exact: false }).waitFor()
  await notes(page).getByText('Hold this shot').click()
  await page.locator('[role="slider"][aria-valuenow="165"]').waitFor()
  await notes(page).getByRole('button', { name: /^Delete comment/ }).click()
  await notes(page).waitFor({ state: 'hidden' })
  await page.reload()
  await watch(page)
  await comment(page, 'New note')
  await notes(page).getByText('New note').waitFor()
  assert.equal(await notes(page).getByRole('listitem').count(), 1)
})

test('two players and a stale editor share one export without losing or restoring comments', async (t) => {
  const open = await studio(t)
  const first = await draft(open)
  // Model a suspended tab that misses every notification from the other player.
  const second = await open((page) =>
    page.addInitScript(() => {
      window.BroadcastChannel = undefined
    }),
  )
  await edit(second)
  await saved(first, async () => {
    await button(first, 'Render film').click()
    await first.getByRole('link', { name: 'Download video' }).waitFor({ timeout: 120000 })
  })
  await button(second, 'Back').click()
  await watch(second)

  await comment(first, 'Hold this frame')
  await notes(first).getByText('Hold this frame').waitFor()
  assert.equal(await notes(second).getByText('Hold this frame').count(), 0)
  await comment(second, 'Keep this cut')
  await notes(second).getByText('Keep this cut').waitFor()
  await first.reload()
  await watch(first)
  await notes(first).getByText('Hold this frame').waitFor()
  await notes(first).getByText('Keep this cut').waitFor()
  assert.equal(await notes(first).getByRole('listitem').count(), 2)

  await notes(first)
    .getByRole('listitem')
    .filter({ hasText: 'Hold this frame' })
    .getByRole('button', { name: /^Delete comment/ })
    .click()
  await notes(first).getByText('Hold this frame').waitFor({ state: 'hidden' })
  await notes(second).getByText('Hold this frame').waitFor()
  await comment(second, 'Check the ending')
  await notes(second).getByText('Check the ending').waitFor()
  await first.reload()
  await watch(first)
  await notes(first).getByText('Check the ending').waitFor()
  await notes(first).getByText('Keep this cut').waitFor()
  assert.equal(await notes(first).getByRole('listitem').count(), 2)

  await button(first, 'Edit video').click()
  const home = await open()
  await button(home, 'Delete film').click()
  await confirm(home, 'Delete film')
  await home.locator('.empty').waitFor()
  await headline(first).fill('Stale change')
  await button(first, 'Save a copy').waitFor()
  await comment(second, 'Late comment')
  await second.getByRole('alert').waitFor()
  await assertEmpty(home)
})

test('sign out interrupts an active render even when the browser refuses navigation', async (t) => {
  const open = await studio(t)
  const editor = await draft(open)
  const home = await open()
  await button(home, 'Edit draft').waitFor()
  await button(home, 'Sign out').click()
  await home.getByRole('checkbox').check()
  editor.on('dialog', (dialog) => dialog.dismiss())
  await editor.evaluate(() => {
    window.addEventListener('beforeunload', (event) => {
      event.preventDefault()
      event.returnValue = true
    })
  })
  await button(editor, 'Render film').click()
  await editor.waitForFunction(() => document.querySelector('progress')?.value > 0)
  await confirm(home, 'Delete and sign out')
  await Promise.all([guest(home), guest(editor)])
  assert.equal(await button(editor, 'Sign out').count(), 0)
  assert.equal(await button(editor, 'Cancel render').count(), 0)
  await assertEmpty(editor)
})

test('a late session response cannot sign a second tab back in', { timeout: 20000 }, async (t) => {
  const open = await studio(t)
  const editor = await draft(open)
  const pending = Promise.withResolvers()
  const late = await open((page) =>
    page.route('**/api/session', (route) => pending.resolve(route), { times: 1 }),
  )
  const request = await pending.promise
  await button(editor, 'Sign out').click()
  await confirm(editor, 'Sign out')
  await guest(editor)
  await request.fulfill({ json: { configured: true, user } })
  await late.waitForLoadState('networkidle')
  await guest(late)
  assert.equal(await button(late, 'Sign out').count(), 0)
  assert.equal(await button(late, 'Edit draft').count(), 0)
})

test('failed sign out preserves the session and the films marked for removal', async (t) => {
  const open = await studio(t)
  const editor = await draft(open)
  const home = await open((page) =>
    page.route('**/api/logout', (route) =>
      route.fulfill({ status: 503, json: { error: 'Sign out failed.' } }),
    ),
  )
  await button(home, 'Edit draft').waitFor()
  await button(home, 'Sign out').click()
  await home.getByRole('checkbox').check()
  await confirm(home, 'Delete and sign out')
  await home.getByRole('alert').filter({ hasText: 'Sign out failed.' }).waitFor()
  await button(home, 'Sign out').waitFor()
  await editor.reload()
  await edit(editor)
})
