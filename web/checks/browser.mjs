import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { createServer } from 'node:net'

const probe = createServer().listen(0, '127.0.0.1')
await once(probe, 'listening')
const port = probe.address().port
probe.close()
const origin = 'http://127.0.0.1:' + port
const server = spawn(process.execPath, ['server/index.mjs'], {
  env: { ...process.env, PORT: String(port), APP_ORIGIN: origin, GITHUB_CLIENT_ID: '' },
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
try {
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => {
      throw Error('Startup failed')
    }),
  ])
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 840 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const button = (name) => page.getByRole('button', { name, exact: true })
  const field = (name) => page.getByLabel(name, { exact: true })
  const brief = {
    fullName: 'example/notebook',
    description: 'Write notes and share pages.',
    language: 'TypeScript',
    topics: ['markdown'],
    stars: 100,
    files: ['src/app.tsx', 'src/Notes.tsx'],
    revision: '9'.repeat(40),
    readme: '# Notebook\n## Features\n- Drag a note into a folder.\n- Export your notebook as a PDF.',
  }
  await page.route('**/api/source?*', (route) => route.fulfill({ json: brief }))
  await page.goto(origin)
  assert.equal(await page.locator('.install code').innerText(), 'npm install -D @tread-labs/product-demo')
  for (const film of ['trailer', 'tutorial', 'pro-max', 'launch', 'signal', 'pixel-ember']) {
    const path = 'dist/films/' + film + '.mp4'
    assert.ok(existsSync(path) && statSync(path).size > 20000, film + ' video is missing')
    const res = await page.request.get(origin + '/films/' + film + '.mp4', {
      headers: { Range: 'bytes=0-127' },
    })
    assert.equal(res.status(), 206)
    assert.equal((await res.body()).subarray(4, 8).toString(), 'ftyp')
  }
  await button('Watch tutorial').click()
  await page.waitForFunction(() => document.querySelector('video')?.duration > 0)
  await page.keyboard.press('Escape')
  await page.locator('.pitch a').click()
  await field('Repository').fill('example/notebook')
  await button('Create storyboard').click()
  await field('Headline').fill('From a blank page')
  await button('Undo').click()
  await button('Redo').click()
  assert.equal(await field('Headline').inputValue(), 'From a blank page')
  await button('Render film').click()
  await button('Cancel render').click()
  await button('Render film').click()
  const link = page.getByRole('link', { name: 'Download video' })
  await link.waitFor({ timeout: 120000 })
  await page.waitForFunction(() => document.querySelector('video')?.duration > 0)
  const info = await page
    .locator('video')
    .first()
    .evaluate((v) => [v.videoWidth, v.videoHeight, v.duration])
  assert.ok(info[0] >= 1280 && info[1] >= 720 && Math.abs(info[2] - 16.6) < 0.15, JSON.stringify(info))
  await page.reload()
  await page.setViewportSize({ width: 360, height: 780 })
  await button('Watch').click()
  await link.waitFor()
  await button('Edit video').click()
  assert.equal(await field('Headline').inputValue(), 'From a blank page')
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth))
  await button('Back').click()
  await button('Delete film').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete film' }).click()
  await page.locator('.empty').waitFor()
  assert.deepEqual(errors, [])
  console.log('Browser checks passed.', info)
} finally {
  await browser?.close()
  server.kill()
}
