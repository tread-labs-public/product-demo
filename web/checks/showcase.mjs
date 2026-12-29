import assert from 'node:assert/strict'
import { checkFeatured } from './featured.mjs'

export async function checkFilms(browser, origin) {
  const page = await browser.newPage({ viewport: { width: 393, height: 852 } })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', req => {
    if (req.url().includes('/api/source?')) errors.push('Sample sent to GitHub')
  })
  try {
    await checkFeatured(page, origin)
    await page.goto(origin + '/examples')
    const list = page.locator('.gallery-grid button')
    await list.first().waitFor()
    const total = await list.count()
    assert.ok(total >= 4)
    const clips = new Set()
    for (let i = 0; i < total; i++) {
      const item = list.nth(i)
      await item.click()
      const player = page.locator('dialog[open] video')
      await player.waitFor()
      await page.waitForFunction(() => {
        const video = document.querySelector('dialog[open] video')
        return video && video.readyState >= 2 && video.currentTime > 0
      })
      const info = await player.evaluate(v => [v.currentSrc, v.videoWidth, v.videoHeight, v.textTracks.length])
      assert.equal(info[1] / info[2], 16 / 9)
      assert.equal(info[3], 1, info[0])
      clips.add(info[0])
      assert.equal(await item.locator('img').evaluate(img => img.naturalWidth >= 700), true)
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
      if (i === 0) {
        const deepLink = page.url()
        await page.reload()
        await player.waitFor()
        assert.equal(page.url(), deepLink)
        assert.equal(await player.evaluate(v => v.src), info[0])
      }
      const closed = await player.elementHandle()
      await page.keyboard.press('Escape')
      // Chrome finishes the media load algorithm after the dialog leaves the document.
      try {
        await page.waitForFunction(
          v => !v.isConnected && !v.hasAttribute('src') && v.paused && v.networkState === v.NETWORK_EMPTY,
          closed, { timeout: 3000 },
        )
      } catch (cause) {
        const state = await closed.evaluate(v => [v.isConnected, v.getAttribute('src'), v.paused, v.networkState])
        throw new Error('Closed player did not release ' + info[0] + ' ' + JSON.stringify(state), { cause })
      } finally {
        await closed.dispose()
      }
    }
    assert.equal(clips.size, total)
    await page.getByRole('searchbox').fill('no film has this exact name')
    await page.getByRole('button', {name:'Clear filters'}).click()
    await page.getByRole('button', { name:'Pro Max', exact:true }).click()
    assert.ok(await list.count() < total)
    await list.first().click()
    await page.getByRole('link', {name:'Use this style'}).click()
    await page.locator('input[value="pro-max"]:checked').waitFor({state:'attached'})
    await page.getByRole('button', { name:'Daytrip', exact:true }).click()
    await page.getByRole('radio', {name:'Start from scratch'}).check()
    const style = page.getByRole('textbox', {name:'Describe your style'})
    await page.getByRole('button', {name:'Create storyboard'}).click()
    assert.ok(await style.evaluate(el => !el.validity.valid))
    const brief = 'Warm cream paper, coral highlights, serif type, glide up'
    await style.fill(brief)
    await page.getByRole('button', {name:'Create storyboard'}).click()
    const back = page.getByRole('button', {name:'Back', exact:true})
    await back.waitFor()
    assert.equal(await style.inputValue(), brief)
    await style.clear()
    assert.equal(await page.getByRole('button', {name:'Render film'}).isDisabled(), true)
    await back.click()
    assert.equal(await style.inputValue(), brief)
    assert.equal(await page.getByLabel('Repository', {exact:true}).inputValue(), 'Example/Daytrip')
    assert.deepEqual(errors, [])
    console.log(total + ' films played, with unique links. Sample and custom style checks passed.')
  } finally {
    await page.close()
  }
}
