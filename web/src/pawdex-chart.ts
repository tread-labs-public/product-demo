import { layer, line, shape } from './daytrip-art'
import { blend, box, disc, linear, ramp, rule, seat, stroke, type Context } from './motion-paint'
import { edge, gain, ink, inverse, muted, primary, secondary, surface, text } from './pawdex-art'

// Price ticks are hundredths of a cent. All views share the same quote and fill.
const history = [
  423, 430, 425, 424, 428, 427, 432, 433, 425, 432, 428, 434, 443, 440, 453, 450, 452, 447, 452, 461,
  460, 466, 472, 467, 476, 473, 469, 459, 461, 455, 452, 443, 450, 445, 453, 461, 458, 467, 465, 469,
  480, 478, 490, 493, 491, 505, 514, 501, 508, 502, 489, 493, 486, 486, 477, 480, 475, 476, 469, 473,
  477, 473, 484, 482, 491, 497, 489, 494, 504, 498, 502, 516, 513, 530, 544, 539, 549, 552, 542, 548,
  541, 535, 537, 525, 532, 519, 516, 500, 508, 505, 511, 503, 514, 509, 522, 530, 527, 521, 526, 524,
  536, 535, 544, 548, 543, 558, 563, 555, 561, 553, 543, 547, 537, 543, 538, 532, 535, 522, 530, 528,
  537, 534, 546, 543, 541, 550, 557, 555, 561, 569, 560, 563, 556, 560, 556, 560, 561, 558, 549, 554,
  550, 545, 548, 540, 529, 533, 521, 515, 519, 506,
]
const fillIndex = history.length
const prices = [...history, 500, 508, 504, 514, 517, 526, 523, 537, 529, 539, 534, 532, 538, 542, 552, 549, 557, 554, 560]
const lastX = 952
const plotY = (tick: number) => 179 + (580 - tick) * 2
const plotX = (offset: number) => lastX + 7.65 * offset
export const markerY = plotY(500) + 90

function tickAt(index: number) {
  const i = Math.floor(index)
  return blend(prices[i], prices[i + 1] ?? prices[i], index - i)
}

export function market(progress: number, result: number, seconds: number) {
  const drop = ramp(result, -.53, 0)
  const bounce = ramp(result, .19, Math.min(seconds * .55, 1.75), u => 1 - (1 - u) ** 2)
  const index = 120 + progress * 20 + 10 * drop + 18 * bounce
  const tick = Math.round(tickAt(index))
  return {
    index, cap: '$' + (tick / 10).toFixed(1) + 'M',
    quote: '$' + (tick / 10000).toFixed(4), change: '+' + (tick / 4.8 - 100).toFixed(2) + '%',
    markerX: plotX(fillIndex - index), filled: ramp(result, 0, .33, seat),
  }
}

export type Market = ReturnType<typeof market>

export function spark(c: Context, id: number, quote: Market, color: string) {
  const end = [quote.index, 95, 48][id]
  const center = [531, 511, 470][id]
  const y = (i: number) => (center - tickAt(i)) * .59
  c.beginPath()
  for (let i = 0; i <= 36; i++) c.lineTo(i * 4, y(end - 36 + i))
  stroke(c, color, 3)
  disc(c, 144, y(end), 4.5, color)
}

function chartHeader(c: Context, market: Market, accent: string) {
  text(c, 'Nibs', 34, 46, 33, '#ffffff', 650)
  layer(c, 124, 46, 1, () => {
    shape(c, 'M0 -15L5 -12H11L13 -6L16 0L13 6L11 12H5L0 15L-5 12H-11L-13 6L-16 0L-13 -6L-11 -12H-5Z', accent)
    line(c, 'M-6 0L-2 4L6 -4', inverse, 3)
  })
  text(c, '$NIBS', 155, 48, 25, muted)
  box(c, 242, 37, 15, 15, 3, ink, muted, 2.3)
  box(c, 249, 44, 15, 15, 3, ink, muted, 2.3)
  text(c, market.quote, 32, 107, 56, '#ffffff', 620, 'left', 220, -.03)
  gain(c, market.change, 269, 107, 26, accent)
  rule(c, 435, 44, 435, 122, edge)
  for (const [i, label] of ['Market cap', 'Holders'].entries()) {
    const x = 468 + 161 * i
    text(c, label, x, 60, 23, muted, 450)
    text(c, i ? '12,846' : market.cap, x, 104, 30, primary, 570)
  }
  box(c, 779, 59, 286, 53, 27, ink, edge, 2)
  box(c, 784, 64, 65, 43, 22, '#fafafa')
  for (const [i, period] of ['1H', '1D', '1W', 'All'].entries()) {
    text(c, period, 816 + 70 * i, 86, 22, i ? secondary : ink, 530, 'center')
  }
  line(c, 'M1092 80V72H1100M1110 72H1118V80M1118 91V99H1110M1100 99H1092V91', secondary, 2.6)
}

function plot(c: Context, market: Market, accent: string) {
  const { index, quote } = market
  const priceY = plotY(tickAt(index))
  const start = index - 120
  const figures = ['1h ago', '45m', '30m', '15m', 'Now']
  for (let i = 0; i < 5; i++) {
    const x = plotX(30 * i - 120)
    text(c, figures[i], x, 552, 21, muted, 450, i === 0 ? 'left' : i === 4 ? 'right' : 'center')
    const tick = 580 - i * 40
    const y = plotY(tick)
    c.setLineDash([2, 9])
    rule(c, 35, y, 1001, y, edge)
    c.setLineDash([])
    layer(c, 1108, y, 1, () => {
      text(c, '$' + (tick / 10000).toFixed(4), 0, 0, 21, muted, 450, 'right')
    }, ramp(Math.abs(y - priceY), 34, 46))
  }
  c.beginPath()
  c.moveTo(plotX(-120), plotY(tickAt(start)))
  for (let i = Math.ceil(start); i < index; i++) c.lineTo(plotX(i - index), plotY(prices[i]))
  c.lineTo(lastX, priceY)
  stroke(c, accent, 4.5)
  c.lineTo(lastX, 519)
  c.lineTo(plotX(-120), 519)
  c.fillStyle = linear(c, 0, 174, 0, 345, accent + '27', accent + '0e', accent + '00')
  c.fill()
  c.setLineDash([6, 9])
  rule(c, 34, priceY, 986, priceY, accent + '75', 2)
  c.setLineDash([])
  disc(c, lastX, priceY, 21, accent + '14')
  disc(c, lastX, priceY, 14, accent + '32')
  disc(c, lastX, priceY, 7.5, accent)
  layer(c, 987, priceY, 1, () => {
    shape(c, 'M0 0L15 -10V10Z', accent)
    box(c, 8, -21, 128, 42, 21, accent)
    text(c, quote, 72, 0, 23, inverse, 610, 'center')
  })
}

export function priceChart(c: Context, market: Market, accent: string, pending: number) {
  box(c, 0, 0, 1156, 596, 22, ink, edge, 2)
  chartHeader(c, market, accent)
  plot(c, market, accent)
  layer(c, 0, plotY(500), 1, () => {
    c.setLineDash([10, 7])
    rule(c, 36, 0, 950, 0, secondary, 2)
    c.setLineDash([])
    box(c, 35, -21, 191, 42, 10, surface, secondary)
    text(c, 'Limit  $0.0500', 130, 0, 22, primary, 550, 'center')
  }, pending * (1 - market.filled))
  layer(c, market.markerX, plotY(500), 1, () => {
    rule(c, 0, 0, 0, 60, accent, 2.5)
    disc(c, 0, 0, 12, ink)
    disc(c, 0, 0, 8, accent)
    box(c, -254, 52, 292, 76, 19, surface, accent, 2)
    line(c, 'M-234 90L-227 97L-214 83', accent, 3)
    text(c, 'Filled at $0.05', -202, 90, 24, accent, 580)
  }, market.filled)
}
