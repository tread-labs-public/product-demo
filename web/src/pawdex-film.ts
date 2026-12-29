import type { Film, Scene } from './model'
import { blend, box, compose, ramp, rule, seat, visibleAccent, type Context } from './motion-paint'
import { layer, split } from './daytrip-art'
import { coin, edge, gain, geist, ink, mint, paw, secondary, text } from './pawdex-art'
import { market, markerY, priceChart, spark, type Market } from './pawdex-chart'
import { cardPet, chart, desktop, order, ticket, ticketPet } from './pawdex-ui'

function caption(c: Context, value: string, width: number, y: number, size: number, age: number, centered = false) {
  const block = compose(c, value, width, size, 480, size === 43 && centered ? 1 : 2, geist)
  const u = ramp(age, .21, .72, seat)
  layer(c, 0, y + 32 * (1 - u), 1, () => {
    const lead = block.size * 1.18
    for (const [i, row] of block.lines.entries()) {
      text(c, row, 0, i * lead, block.size, secondary, block.weight, centered ? 'center' : 'left', width, -.011)
    }
  }, u)
}

function hero(c: Context, scene: Scene, age: number, accent: string) {
  const value = scene.headline.trim()
  const cut = value.lastIndexOf(' ') + 1
  geist(c, 117, 630, -.036)
  const scale = Math.min(1, 1630 / Math.max(c.measureText(value).width, 1))
  layer(c, -c.measureText(value).width * .5 * scale, 0, scale, () => {
    const start = c.measureText(value.slice(0, cut)).width
    for (const [i, part] of [value.slice(0, cut), value.slice(cut)].entries()) {
      const rise = ramp(age, -.26 + i * .13, .46 + i * .13, seat)
      layer(c, i ? start : 0, 57 * (1 - rise), 1, () => {
        text(c, part, 0, 0, 117, i ? accent : '#ffffff', 630, 'left', 10000, -.036)
      }, rise)
    }
  })
  caption(c, scene.caption, 1560, 90, 43, age + .08, true)
}

function headline(c: Context, scene: Scene, age: number, accent: string, width: number, size: number, body: number) {
  const parts = split(scene.headline)
  geist(c, size, 620, -.036)
  const widest = Math.max(...parts.map(part => c.measureText(part).width), 1)
  const actual = size * Math.min(1, width / widest)
  const lead = actual * 1.01
  for (const [i, part] of parts.entries()) {
    const u = ramp(age, -.11 + i * .1, .49 + i * .1, seat)
    const y = lead * (i - (parts.length - 1) * .5)
    layer(c, 0, y + 78 * (1 - u), 1, () => {
      const color = i === parts.length - 1 ? accent : '#ffffff'
      text(c, part, 0, 0, actual, color, 620, 'left', width, -.036)
    }, u)
  }
  caption(c, scene.caption, width, lead * parts.length / 2 + 58, body, age)
}

function ticker(c: Context, quote: Market, accent: string, age: number) {
  layer(c, 0, 0, 1, () => {
    rule(c, 0, -79, 690, -79, edge, 2)
    text(c, quote.quote, 0, 0, 58, '#ffffff', 570, 'left', 238, -.011)
    gain(c, quote.change, 254, 2, 32, accent)
    layer(c, 465, 0, 1.55, () => spark(c, 0, quote, accent))
  }, ramp(age, .37, .79))
}

function endCard(c: Context, scene: Scene, age: number, accent: string) {
  const rise = ramp(age, -.08, .59, seat)
  layer(c, 960, 649 + (1 - rise) * 64, 1, () => {
    geist(c, 201, 675, -.038)
    const w = c.measureText(scene.headline).width
    const scale = Math.min(1, 1650 / (w + 216))
    layer(c, -(w + 216) * .5 * scale, 0, scale, () => {
      paw(c, 86, -3, 175, accent, ink)
      text(c, scene.headline, 216, 0, 201, '#ffffff', 675, 'left', w + 1, -.038)
    })
    caption(c, scene.caption, 1600, 180, 56, age + .03, true)
  }, rise)
}

type Camera = { x: number; y: number; z: number }

function travel(a: Camera, b: Camera, t: number) {
  const z = a.z * (b.z / a.z) ** t
  const k = Math.abs(a.z - b.z) < .0001 ? t : (z - a.z) / (b.z - a.z)
  return { x: blend(a.x, b.x, k), y: blend(a.y, b.y, k), z }
}

function render(c: Context, film: Film, time: number) {
  const { scenes, style } = film.plan
  const accent = visibleAccent(/^#[a-f\d]{6}$/i.test(film.plan.accent) ? film.plan.accent : mint)
  const product = time - scenes[0].seconds
  const detail = product - scenes[1].seconds
  const result = detail - scenes[2].seconds
  const end = result - scenes[3].seconds
  const elapsed = detail - Math.min(.65, scenes[2].seconds * .42)
  const speed = style === 'launch' ? .8 : style === 'signal' ? 1.16 : 1
  const show = ramp(product, -.54 * speed, .45 * speed)
  const focus = ramp(detail, -.61 * speed, .29 * speed)
  const proof = ramp(result, -Math.min(1.28 * speed, scenes[2].seconds * .45), -.54)
  const reveal = ramp(result, -.61, .28)
  const close = ramp(end, -.51 * speed, .48 * speed)
  const quote = market(ramp(time, -.16, scenes[0].seconds + scenes[1].seconds + .97, u => u), result, scenes[3].seconds)
  const start = ramp(time, -.16, 1.02, seat)
  const wide = .805 + .054 * start + .019 * ramp(time, .52, scenes[0].seconds)
  const intro = { x: 960 - 900 * wide, y: 641 - 450 * wide + 34 * (1 - start), z: wide }
  const spot = travel(intro, { x: 320, y: 246, z: 1.53 }, show)
  const zoom = (style === 'launch' ? 1.39 : 1.425) + .03 * ramp(detail, .25, scenes[2].seconds - 1)
  const buy = { x: 1391 - (ticket.x + ticket.w / 2) * zoom, y: 539 - (ticket.y + ticket.h / 2) * zoom, z: zoom }
  const chartScale = blend(1.39, .99, reveal)
  const fill = {
    x: blend(960, 626, reveal) - (chart.x + chart.w / 2) * chartScale,
    y: 540 - (chart.y + chart.h / 2) * chartScale,
    z: chartScale,
  }
  const camera = travel(travel(spot, buy, focus), fill, proof)
  const { x, y, z } = camera
  c.fillStyle = ink
  c.fillRect(0, 0, 1920, 1080)

  const context = 1 - ramp(show, .05, .77)
  const queued = ramp(elapsed, .06, .32)
  if (close < 1) {
    layer(c, x, y, z, () => {
      layer(c, 0, 0, 1, () => desktop(c, quote, accent, time), context)
      layer(c, chart.x, chart.y, 1, () => priceChart(c, quote, accent, queued),
        context + ramp(proof, .08, .9) - close)
      layer(c, ticket.x, ticket.y, 1, () => {
        order(c, accent, detail, elapsed, queued, quote.filled)
        if (focus === 1 || show < 1) coin(c, 0, ticketPet.x - ticket.x, ticketPet.y - ticket.y, ticketPet.r, time)
      }, context + focus - proof)
    })
  }

  layer(c, 960, 99 - 140 * show, 1, () => hero(c, scenes[0], time, accent), 1 - ramp(show, 0, .5))
  layer(c, 963 + 102 * (1 - show), 414 - 206 * focus, 1, () => {
    headline(c, scenes[1], product, accent, 835, 172, 49)
    layer(c, 0, 405, 1, () => ticker(c, quote, accent, product))
  }, ramp(show, .43, .87) * (1 - ramp(focus, 0, .35)))
  layer(c, 116, 470 - 154 * proof, 1, () => headline(c, scenes[2], detail + .1, accent, 803, 163, 49),
    ramp(focus, .64, .92) * (1 - ramp(proof, 0, .35)))
  const resultLeft = x + (chart.x + chart.w) * z + 54
  layer(c, resultLeft, 475 - 170 * close, 1, () => headline(c, scenes[3], result + .02, accent, 598, 133, 43),
    ramp(reveal, .52, .92) * (1 - ramp(close, 0, .38)))

  if (focus < 1) {
    const big = 337 + 20 * ramp(product, -.1, scenes[1].seconds - .54)
    const cx = blend(blend(intro.x + cardPet.x * wide, 490, show), buy.x + ticketPet.x * zoom, focus)
    const cy = blend(blend(intro.y + cardPet.y * wide, 533, show), buy.y + ticketPet.y * zoom, focus)
    const r = blend(blend(cardPet.r * wide, big, show), ticketPet.r * zoom, focus)
    coin(c, 0, cx, cy, r, time)
  }

  if (close > 0) {
    for (const i of [1, 2]) {
      const side = i === 1 ? -1 : 1
      const fan = ramp(end, -.12 + .06 * i, .61 + .06 * i, seat)
      coin(c, i, 960 + side * 297 * fan, 317 + 40 * (1 - fan), 136 * fan, time)
    }
    endCard(c, scenes[4], end, accent)
  }
  if (quote.filled) {
    const cx = blend(x + (chart.x + quote.markerX) * z, 960, close)
    const cy = blend(y + (chart.y + markerY) * z, 303, close)
    const r = blend(29 * z * quote.filled, 173, close)
    if (close > 0) {
      const pad = r + 12 * close
      box(c, cx - pad, cy - pad, pad * 2, pad * 2, pad * .36, ink)
    }
    coin(c, 0, cx, cy, r, time)
  }
}

let mosaic: HTMLCanvasElement | undefined

export function drawPawdex(c: Context, film: Film, time: number) {
  c.save()
  c.setTransform(c.canvas.width / 1920, 0, 0, c.canvas.height / 1080, 0, 0)
  const pixel = film.plan.style === 'pixel-ember'
  if (pixel && !mosaic) {
    mosaic = document.createElement('canvas')
    mosaic.width = 800
    mosaic.height = 450
  }
  const brush = pixel ? mosaic!.getContext('2d')! : c
  brush.save()
  brush.setTransform(brush.canvas.width / 1920, 0, 0, brush.canvas.height / 1080, 0, 0)
  brush.lineJoin = 'round'
  brush.lineCap = 'round'
  brush.textBaseline = 'middle'
  render(brush, film, pixel ? Math.floor(time * 15) / 15 : time)
  brush.restore()
  if (pixel) {
    c.imageSmoothingEnabled = false
    c.drawImage(mosaic!, 0, 0, 1920, 1080)
  }
  c.restore()
}
