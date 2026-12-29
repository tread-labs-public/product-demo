import { checkFilms } from './showcase.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn } from 'node:child_process'
import { existsSync, statSync } from 'node:fs'
import { createServer } from 'node:net'

function silentWav() {
  const file = Buffer.alloc(44 + 16000)
  file.write('RIFF')
  file.writeUInt32LE(file.length - 8, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(8000, 24)
  file.writeUInt32LE(16000, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(file.length - 44, 40)
  return file
}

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
    const captions = await page.request.get(origin + '/films/' + film + '.en.vtt')
    assert.match(captions.headers()['content-type'], /^text\/vtt/)
    assert.match(await captions.text(), /^WEBVTT[\s\S]*-->/)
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
  const previewSizes = new Set()
  for (const name of ['Launch', 'Pro Max', 'Signal', 'Pixel Ember']) {
    const eye = button('Preview ' + name)
    await eye.hover()
    const video = page.locator('.style-popover:popover-open video')
    await video.waitFor()
    await video.evaluate(v => v.readyState >= 2 || new Promise((resolve, reject) => {
      v.onloadeddata = () => resolve(true)
      v.onerror = () => reject(Error('Could not play ' + v.src))
    }))
    assert.ok(await video.evaluate(v => v.muted && v.duration > 10 && v.textTracks.length === 1))
    previewSizes.add(await video.evaluate(v => [v.offsetWidth, v.offsetHeight].join('x')))
    await eye.click()
    await page.mouse.move(0, 0)
    await page.keyboard.press('Escape')
    await video.waitFor({ state: 'detached' })
  }
  assert.equal(previewSizes.size, 1)
  await field('Repository').fill('example/notebook')
  await button('Create storyboard').click()
  await field('Headline').fill('From a blank page')
  await button('Undo').click()
  await button('Redo').click()
  assert.equal(await field('Headline').inputValue(), 'From a blank page')
  const clip = silentWav()
  await field('Music file').setInputFiles({ name: 'silent.wav', mimeType: 'audio/wav', buffer: clip })
  await page.getByText('This clip is silent.', { exact: false }).waitFor()
  clip.writeInt16LE(1600, 8044)
  for (const type of ['Music', 'Voiceover']) {
    await field(type + ' file').setInputFiles({ name: type + '.wav', mimeType: 'audio/wav', buffer: clip })
    await field(type + ' volume').waitFor()
  }
  await field('Music volume').fill('32')
  await button('Play preview').click()
  await button('Pause preview').click()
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
  assert.equal(await field('Music volume').inputValue(), '32')
  assert.equal(await field('Voiceover volume').inputValue(), '100')
  await button('Remove music').click()
  await button('Remove voiceover').click()
  await button('Add music').waitFor()
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth))
  await button('Back').click()
  await button('Delete film').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete film' }).click()
  await page.locator('.empty').waitFor()
  assert.deepEqual(errors, [])
  console.log('Browser checks passed.', info)
  await checkFilms(browser, origin)
} finally {
  await browser?.close()
  server.kill()
}
