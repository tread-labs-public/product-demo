import type { Film, Scene } from './model'
import { blend, clamp, disc, font, halo, linear, ramp, rule, seat, visibleAccent, type Context } from './motion-paint'
import { cream, layer, logo, mix, navy, pin, random, split, type } from './daytrip-art'
import { blossom, city, sky, sun } from './daytrip-city'
import { pictogram } from './daytrip-map'
import { planner } from './daytrip-ui'

function heading(c: Context, scene: Scene, hue: string, elapsed: number, result: boolean) {
  const intro = scene.headline === 'A day in Tokyo'
  const number = scene.headline === '24 minutes saved'
  const parts = intro ? ['A day in', 'Tokyo'] : number ? ['24', 'minutes saved'] : split(scene.headline, .42)
  const size = intro ? [166, 310] : number ? [369, 111] : [171, 194]
  const start = result ? .04 : -.08
  const max = 851
  const sizes = parts.map((part, i) => {
    font(c, size[i], 785, -.022)
    return size[i] * Math.min(1, max / Math.max(1, c.measureText(part).width))
  })
  const total = sizes.reduce((a, b) => a + b, 0)
  let y = 461 - total * .49
  parts.forEach((part, index) => {
    const s = sizes[index]
    const accent = number ? index === 0 : index === parts.length - 1
    const age = elapsed - start - index * .127
    const u = ramp(age, 0, .68, seat)
    const value = number && index === 0 ? String(Math.round(24 * ramp(age, -.04, .84, seat))) : part
    layer(c, 100, y + .5 * s + (1 - u) * 122, 1, () => {
      const ink = accent ? linear(c, 0, -s * .38, 0, s * .87, mix(hue, cream, .34), hue) : cream
      type(c, value, 0, 0, s, ink, 785, max, false, -.022)
    }, ramp(age, 0, .24))
    y += s * .97
  })
  const show = ramp(elapsed, start + .27, start + .88, seat)
  const lines = scene.caption.length > 35 ? split(scene.caption) : [scene.caption]
  lines.forEach((row, i) => {
    layer(c, 112, y + 70 + 43 * i + 32 * (1 - show), 1, () => {
      type(c, row, 0, 0, lines.length === 1 ? 48 : 35, cream, 490, 923, false, -.01)
    }, show)
  })
}

function clock(c: Context, age: number, x: number, y: number, radius: number, hue: string) {
  const progress = ramp(age, -.08, .87, seat)
  layer(c, x, y, radius / 310, () => {
    for (let i = 0; i < 60; i++) {
      c.rotate(Math.PI / 30)
      rule(c, 0, -299, 0, i % 5 ? -288 : -273, '#522356aa', i % 5 ? 3 : 6)
    }
    c.beginPath()
    c.arc(0, 0, 258, -Math.PI * .5, -Math.PI * (.5 + .8 * progress), true)
    c.strokeStyle = '#ff5038'
    c.lineWidth = 11
    c.stroke()
    c.rotate(-Math.PI * .8 * progress)
    rule(c, 0, 0, 0, -234, navy, 13)
    disc(c, 0, 0, 26, navy)
    disc(c, 0, 0, 12, hue)
  }, ramp(age, -.14, .24))
}

function evening(c: Context, hue: string, close: number) {
  layer(c, 0, 0, 1, () => {
    c.fillStyle = linear(c, 0, 0, 0, 1080, '#0d0929', '#20124a', '#3e1e6b')
    c.fillRect(0, 0, 1920, 1080)
    halo(c, 960, 400, 803, 625, hue, .18)
    const next = random(986)
    for (let i = 0; i < 100; i++) {
      const x = next() * 1920
      const y = next() * 990
      if (x < 420 || x > 1500 || y < 182) disc(c, x, y, 1 + next(), '#efe9ff72')
    }
  }, close)
}

function endCard(c: Context, scene: Scene, age: number, hue: string) {
  const rise = ramp(age, .19, .68, seat)
  layer(c, 960, 551 + 83 * (1 - rise), 1, () => {
    const lines = scene.headline.length > 21 ? split(scene.headline) : [scene.headline]
    const size = lines.length > 1 ? 112 : Math.min(238, 3110 / scene.headline.length)
    lines.forEach((line, i) => type(c, line, 0, (i - (lines.length - 1) * .5) * 118, size, cream, 760, 1600, true, -.024))
  }, rise)
  const show = ramp(age, .33, .86, seat)
  layer(c, 960, 761 + 47 * (1 - show), 1, () => {
    const lines = scene.caption.length > 52 ? split(scene.caption) : [scene.caption]
    lines.forEach((line, i) => type(c, line, 0, i * 61, 56, hue, 510, 1600, true, -.01))
  }, show)
}

function daylight(c: Context, hue: string, age: number, seconds: number, result: boolean, handoff: number, close: number) {
  const pan = clamp(age / seconds)
  const x = blend(blend((result ? 1340 : 1326) - pan * 32, 1620, handoff), 960, close)
  const y = blend(blend((result ? 407 : 433) + pan * 33, 319, handoff), 259, close)
  const r = blend(blend((result ? 335 : 311) + pan * 20, 60, handoff), 92.25, close)
  const morph = Math.max(handoff, close)
  layer(c, 0, 0, 1, () => {
    sun(c, x, y, r, hue)
    if (result) clock(c, age, x, y, r, hue)
  }, 1 - ramp(morph, .29, .73))
  layer(c, x, y, 1, () => {
    pin(c, r, hue, morph)
    layer(c, 0, 0, r / 60, () => pictogram(c, 2, navy), ramp(handoff, .35, .95))
    if (close > 0) layer(c, 0, 0, 1, () => logo(c, 0, 0, r / .45, hue), ramp(close, .44, .91))
  }, ramp(morph, .08, .56))
}

function foreground(c: Context, scene: Scene, hue: string, age: number, result: boolean, handoff: number, close: number) {
  c.save()
  c.beginPath()
  c.rect(0, result ? 1080 * handoff : 0, 1920, 1080 * (1 - handoff))
  c.clip()
  c.translate(0, 1080 * handoff * (result ? 1 : -1))
  layer(c, 0, -160 * close, 1, () => {
    if (result) {
      c.translate(94, 355)
      c.scale(1, .71)
    }
    city(c, age, hue, result)
    if (!result) blossom(c, age)
  }, 1 - ramp(Math.max(handoff, close), 0, .39))
  layer(c, 0, -156 * close, 1, () => {
    c.fillStyle = linear(c, 0, 0, 1160, 0, '#110d33e6', '#171044c9', '#210e5091', '#250c4000')
    c.fillRect(0, 0, 1920, 1080)
    logo(c, 139, 111, 76, hue)
    type(c, 'Daytrip', 197, 113, 56, cream, 730)
    heading(c, scene, hue, age, result)
  }, 1 - ramp(Math.max(close, handoff), .01, .46))
  c.restore()
}

function render(c: Context, film: Film, time: number) {
  const { scenes, style } = film.plan
  const accent = visibleAccent(film.plan.accent)
  const plan = { ...film.plan, accent }
  const product = time - scenes[0].seconds
  const detail = product - scenes[1].seconds
  const result = detail - scenes[2].seconds
  const end = result - scenes[3].seconds
  const show = ramp(product, -.44, .38)
  const save = ramp(result, -.43, .38)
  const close = ramp(end, -.38, .43)
  const outro = save > 0
  const handoff = outro ? 1 - save : show
  const age = outro ? result : time
  const scene = scenes[outro ? 3 : 0]
  if (style === 'launch' && product < -.44) {
    const zoom = 1 + .076 * (1 - ramp(time, 0, scenes[0].seconds - .44, seat))
    c.translate(472, 320)
    c.scale(zoom, zoom)
    c.translate(-472, -320)
  }
  if (handoff < 1) {
    if (close < 1) sky(c, age, accent, outro, style)
    evening(c, accent, close)
  }
  if (show > 0 && save < 1) {
    c.save()
    c.translate(0, (1 - show - save) * 1080)
    c.beginPath()
    c.rect(0, 0, 1920, 1080)
    c.clip()
    planner(c, plan, product, detail, ramp(handoff, .935, 1))
    c.restore()
  }
  if (handoff < 1) {
    daylight(c, accent, age, scene.seconds, outro, handoff, close)
    if (close < 1) foreground(c, scene, accent, age, outro, handoff, close)
  }
  if (close > 0) endCard(c, scenes[4], end, accent)
}

let mosaic: HTMLCanvasElement | undefined

export function drawDaytrip(c: Context, film: Film, time: number) {
  c.save()
  c.setTransform(c.canvas.width / 1920, 0, 0, c.canvas.height / 1080, 0, 0)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.textBaseline = 'middle'
  if (film.plan.style === 'pixel-ember') {
    if (!mosaic) {
      mosaic = document.createElement('canvas')
      mosaic.width = 640
      mosaic.height = 360
    }
    const pixels = mosaic.getContext('2d')!
    pixels.setTransform(1 / 3, 0, 0, 1 / 3, 0, 0)
    pixels.lineCap = 'round'
    pixels.lineJoin = 'round'
    pixels.textBaseline = 'middle'
    render(pixels, film, Math.floor(time * 15) / 15)
    c.imageSmoothingEnabled = false
    c.drawImage(mosaic, 0, 0, 1920, 1080)
  } else render(c, film, time)
  c.restore()
}
