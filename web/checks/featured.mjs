import assert from 'node:assert/strict'

const featured = [
  ['Launch', 'launch', 'launch'],
  ['Pro Max', 'film-01', 'pro-max'],
  ['Signal', 'film-24', 'signal'],
  ['Pixel Ember', 'film-26', 'pixel-ember'],
]

export async function checkFeatured(page, origin) {
  await page.goto(origin)
  const cards = page.locator('.reel button')
  assert.equal(await cards.count(), featured.length)
  for (const [i, [name, key, style]] of featured.entries()) {
    const card = cards.nth(i)
    const prefix = '/' + (key.startsWith('film-') ? 'showcase' : 'films') + '/' + key
    assert.equal(await card.locator('strong').innerText(), name)
    assert.equal(await card.locator('img').evaluate(img => new URL(img.src).pathname), prefix + '.jpg')
    const duration = await card.locator('time').innerText()
    await card.click()
    const modal = page.getByRole('dialog')
    const video = modal.locator('video')
    await page.waitForFunction(() => document.querySelector('dialog[open] video')?.currentTime > 0)
    const [src, captions, length] = await video.evaluate(v =>
      [new URL(v.currentSrc).pathname, new URL(v.querySelector('track').src).pathname, v.duration])
    assert.equal(src, prefix + '.mp4')
    assert.equal(captions, prefix + '.en.vtt')
    const [m, s] = duration.split(':').map(Number)
    assert.ok(Math.abs(length - m * 60 - s) < 1, name + ' duration')
    const next = modal.getByRole('link', { name: 'Use this style' })
    assert.equal(await next.getAttribute('href'), '/studio?style=' + style)
    await page.keyboard.press('Escape')
    await modal.waitFor({ state: 'detached' })
  }

  await cards.nth(1).click()
  await page.getByRole('link', { name: 'Use this style' }).click()
  const button = name => page.getByRole('button', { name, exact: true })
  const input = name => page.getByLabel(name, { exact: true })
  await button('Pawdex').click()
  assert.ok(await page.getByRole('radio', { name: 'Pro Max' }).isChecked())
  assert.equal(await input('Repository').inputValue(), 'Example/Pawdex')
  await input('What should we show?').fill('16 seconds in #66ffa1')
  await button('Create storyboard').click()
  assert.equal(await input('Film title').inputValue(), 'Pawdex')
  assert.equal(await input('Custom accent').inputValue(), '#66ffa1')
  await page.getByRole('radio', { name: 'Start from scratch' }).check()
  await page.getByRole('radio', { name: 'Pro Max' }).check()
  assert.equal(await input('Custom accent').inputValue(), '#66ffa1')
  await input('Headline').fill('Who ate the dip?')
  await button('Next scene').click()
  await button('Previous scene').click()
  assert.equal(await input('Headline').inputValue(), 'Who ate the dip?')
  assert.ok(await button('Render film').isEnabled())
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await button('Back').click()
  assert.equal(await input('Repository').inputValue(), 'Example/Pawdex')
  console.log('All four featured films and the editable Pawdex sample passed.')
}
