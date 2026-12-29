import { drawDaytrip } from './daytrip-film'
import { drawPawdex } from './pawdex-film'
import type { Film, Style } from './model'
import type { Context } from './motion-paint'
import { blend, copy, halo, linear, ramp, seat, stroke, visibleAccent } from './motion-paint'
import { mark, subject, tileCut } from './motion-mark'
import { resultArt, route } from './motion-result'
import { screen } from './motion-source'
import { illustration } from './illustration'
import { chart } from './motion-chart'
import { formatCode } from './motion-format'
import { issues } from './motion-terminal'
import { api, build } from './motion-web'
import { drawScratch } from './motion-scratch'

const drawings = {
  chart, issues, api, build, format: formatCode,
  map: (c: Context, accent: string, phase: number) => route(c, accent, ramp(phase, .12, .6) * .24 + ramp(phase, 1, 1.6) * .76),
}

function horizon(c: Context, accent: string, top: number) {
  const radius = 4065
  halo(c, 960, top + 55, 1270, 535, accent, .27)
  halo(c, 960, top + 25, 990, 152, accent, .33)
  c.beginPath()
  c.arc(960, top + radius, radius, Math.PI * 1.4, Math.PI * 1.6)
  c.lineTo(2260, 1300)
  c.lineTo(-340, 1300)
  c.fillStyle = linear(c, 0, top, 0, 365, '#171717', '#070809', '#07080900')
  c.fill()
  stroke(c, linear(c, 0, 0, 1920, 0, accent + '1a', accent, accent + '1a'), 2)
}

function air(c: Context, accent: string, style: Style, time: number, open: number, right: number, turn: number, close: number) {
  c.fillStyle = '#070809'
  c.fillRect(0, 0, 1920, 1080)
  const focal = 960 + 382 * (right - turn) - 448 * (turn - close)
  const stage = open - turn
  const spread = style === 'pro-max' ? .56 : 1
  halo(c, focal, 334 + 150 * stage, 1250, 930, accent, (.068 + stage * .12) * spread)
  halo(c, 960, 0, 1650, 840, '#c4ccdc', .045)
  if (style === 'launch') {
    if (open < 1) {
      c.save()
      c.globalAlpha *= 1 - ramp(open, .45, .98)
      horizon(c, accent, 1098 - ramp(time, 0, .94, seat) * 206 - open * 1100)
      c.restore()
    }
    if (close > 0) horizon(c, accent, 1210 - close * 318)
  }
  if (style === 'signal') {
    c.save()
    c.globalAlpha = .29 - stage * .17
    for (const x of [0, 1920]) {
      for (let i = 0; i < 4; i++) {
        const y = 300 + i * 146 - 50 * right
        c.beginPath()
        c.moveTo(x, y)
        c.bezierCurveTo(blend(x, focal, .37), y, blend(x, focal, .29), 216 + i * 8, focal, 216 + i * 8)
        stroke(c, linear(c, x, 0, focal - x, 0, accent + '16', accent, accent + '26'), 1.7)
      }
    }
    c.restore()
  }
  if (style === 'pixel-ember') {
    c.save()
    c.fillStyle = accent
    for (let i = 0; i < 110; i++) {
      const x = i * 139 % 128
      const y = (i * 137 + i * i * 7) % 72
      const d = Math.hypot((x - 64) / 64, (y - 36) / 40)
      c.globalAlpha = .18 * ramp(d, .59, 1.32) * ramp(time, (i % 7) * .04, .65, seat)
      c.fillRect(15 * x, 15 * y, 15 + i % 3 * 15, 15 + i % 3 * 15)
    }
    c.restore()
  }
}

export function drawFrame(c: Context, film: Film, timeInSeconds: number, image?: HTMLImageElement) {
  if (!film.source.revision && !film.image && !film.source.screenshot && !image && film.plan.style !== 'scratch') {
    if (film.source.fullName === 'Example/Pawdex') return drawPawdex(c, film, Math.max(0, timeInSeconds))
    if (film.source.fullName === 'Example/Daytrip') return drawDaytrip(c, film, Math.max(0, timeInSeconds))
  }
  if (film.plan.style === 'scratch') return drawScratch(c, film, Math.max(0, timeInSeconds), image)
  const { style, scenes } = film.plan
  const accent = visibleAccent(film.plan.accent)
  const time = Math.max(0, timeInSeconds)
  const product = time - scenes[0].seconds
  const detail = product - scenes[1].seconds
  const result = detail - scenes[2].seconds
  const end = result - scenes[3].seconds
  const open = ramp(product, -.39, .32)
  const right = ramp(detail, -.36, .39)
  const turn = ramp(result, -.3, .32)
  const close = ramp(end, -.36, .42)
  const drawing = illustration(film)
  const lift = drawing ? ramp(detail, .18, .64) : 0

  c.save()
  c.setTransform(c.canvas.width / 1920, 0, 0, c.canvas.height / 1080, 0, 0)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.textBaseline = 'middle'
  air(c, accent, style, time, open, right, turn, close)

  if (product < 0) {
    c.save()
    c.globalAlpha *= 1 - ramp(product, -.36, -.04)
    c.translate(0, -520 * open)
    const reveal = ramp(time, 0, .55, seat)
    const glyph = subject(film)
    if (style === 'pro-max') {
      mark(c, style, glyph, accent, 1460, 473 + 80 * (1 - reveal), 416 + reveal * 67, time + .12, 1)
      copy(c, scenes[0], accent, time + .11, 122, 540, 796, 136)
    } else {
      mark(c, style, glyph, accent, 960, 207 + 48 * (1 - reveal), (style === 'signal' ? 98 : 134) + reveal * 32, time + .12, .58)
      copy(c, scenes[0], accent, time + .11, 960, 569, 1640, 151, true)
    }
    c.restore()
  }

  if (product > -.25 && result < .26) {
    const arrive = ramp(product, -.25, .41, seat)
    c.save()
    c.globalAlpha *= arrive * (1 - ramp(result, -.25, .12)) * (1 - lift)
    c.translate(turn * 765, 780 * (1 - arrive))
    if (lift < 1) screen(c, film, accent, product + .07, detail, right, image)
    c.restore()

    if (detail < .15) {
      c.save()
      c.globalAlpha *= 1 - ramp(detail, -.25, .15)
      copy(c, scenes[1], accent, product + .02, 960, 147 - 202 * right, 1650, 87, true)
      c.restore()
    }
    if (detail > .05) {
      c.save()
      c.globalAlpha *= 1 - ramp(result, -.34, -.12)
      copy(c, scenes[2], accent, detail - .05, 100, 540 - turn * 260, 618, 102)
      c.restore()
    }
  }

  if (drawing && lift > 0 && close < .93) {
    const phase = result < 0 ? Math.max(0, detail - .42) / (scenes[2].seconds - .42)
      : 1 + Math.min(1, result / scenes[3].seconds)
    const x = blend(blend(1308, 520, turn), 960, close)
    const y = blend(540 + 64 * (1 - lift), 216, close)
    const size = blend(1.13 - .13 * turn, .23, close)
    c.save()
    c.translate(x, y)
    c.scale(size, size)
    c.globalAlpha *= lift * (1 - ramp(close, .52, .93))
    halo(c, 0, 0, 508, 437, accent, .105)
    drawings[drawing](c, accent, phase)
    c.restore()
  }

  if (result > -.17) {
    const arrive = ramp(result, -.17, .52, seat)
    const glyph = subject(film)
    const release = ramp(result, .34, scenes[3].seconds - .6)
    const x = blend(520, 960, close) - 364 * (1 - arrive)
    const y = blend(540, 216, close)
    const size = blend(.93 + release * .088, .23, close)
    const switchArt = ramp(close, .52, .93)
    c.save()
    c.translate(x, y)
    c.globalAlpha *= arrive
    if (!drawing && switchArt < 1) {
      c.save()
      c.globalAlpha *= 1 - switchArt
      c.scale(size, size)
      resultArt(c, film, glyph, accent, result)
      c.restore()
    }
    if (switchArt > 0) {
      c.globalAlpha *= switchArt
      mark(c, style, glyph, accent, 0, 0, 690 * size, 1.5, 0)
    }
    c.restore()

    if (end < .07) {
      c.save()
      c.globalAlpha *= 1 - ramp(end, -.3, .07)
      copy(c, scenes[3], accent, result - .1, 1032, 540 - close * 240, 787, 115)
      c.restore()
    }
    if (end > .15) copy(c, scenes[4], accent, end - .15, 960, 568, 1640, 147, true)
  }
  if (style === 'pixel-ember') {
    tileCut(c, product, accent)
    tileCut(c, result, accent)
  }
  c.restore()
}
