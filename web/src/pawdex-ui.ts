import { layer, line, mix, shape } from './daytrip-art'
import { box, disc, ramp, rule, seat, type Context } from './motion-paint'
import { coin, edge, gain, ink, inverse, loss, muted, paw, primary, raised, secondary, surface, text } from './pawdex-art'
import { spark, type Market } from './pawdex-chart'

export const cardPet = { x: 103, y: 184, r: 53 }
export const ticket = { x: 1204, y: 276, w: 568, h: 596 }
export const chart = { x: 28, y: 276, w: 1156, h: 596 }
export const ticketPet = { x: ticket.x + 434, y: ticket.y + 473, r: 18 }

function header(c: Context, accent: string, filled: number) {
  paw(c, 57, 54, 46, accent, ink)
  text(c, 'Pawdex', 93, 55, 41, '#ffffff', 670, 'left', 210, -.038)
  text(c, 'Home', 306, 56, 25, muted)
  text(c, 'Coins', 421, 56, 25, primary, 580)
  text(c, 'Portfolio', 528, 56, 25, muted)
  text(c, 'Leaderboard', 671, 56, 25, muted)
  box(c, 889, 22, 383, 64, 19, raised)
  line(c, 'M944 61A12 12 0 1 1 944 45A12 12 0 0 1 944 61L953 70', secondary, 2.6)
  text(c, 'Search anything', 973, 55, 23, muted, 450)
  box(c, 1216, 38, 39, 32, 7, edge)
  text(c, '/', 1235, 55, 20, muted, 480, 'center')
  box(c, 1308, 22, 226, 64, 18, surface)
  line(c, 'M1359 46V44Q1359 41 1356 41H1334Q1331 41 1331 45V65Q1331 68 1335 68H1357Q1360 68 1360 65V61M1332 47H1360V59H1352A4 4 0 0 1 1352 51H1360', primary, 2.2)
  text(c, filled ? '$450.00' : '$500.00', 1377, 55, 24, primary, 560)
  line(c, 'M1492 52L1499 59L1506 52', muted, 2.5)
  disc(c, 1583, 54, 32, surface)
  line(c, 'M1571 54H1595M1583 42V66', primary, 3)
  box(c, 1632, 22, 138, 64, 16, accent)
  text(c, 'Deposit', 1701, 55, 24, inverse, 560, 'center')
}

function markets(c: Context, market: Market, accent: string, time: number) {
  const symbols = ['$NIBS', '$MISO', '$WAGS']
  const quotes = [market.quote, '$0.0312', '$0.0875']
  const changes = [market.change, '+3.41%', '+7.62%']
  for (const [i, symbol] of symbols.entries()) {
    layer(c, 28 + 588 * i, 111, 1, () => {
      box(c, 0, 0, 568, 146, 22, i ? ink : surface, i ? edge : accent, 2)
      if (i) coin(c, i, 75, 73, cardPet.r, time)
      text(c, symbol, 151, 49, 34, '#ffffff', 635)
      if (!i) {
        layer(c, 286, 48, 1, () => {
          c.rotate(Math.PI / 4)
          line(c, 'M-9 -14H9V-10L6 -8V0Q12 3 12 7H-12Q-12 3 -6 0V-8L-9 -10ZM0 7V17', accent, 2.6)
        })
      }
      text(c, quotes[i], 151, 98, 25, secondary, 500)
      gain(c, changes[i], 263, 98, 21, accent)
      layer(c, 402, 75, .94, () => spark(c, i, market, accent))
    })
  }
}

function volume(c: Context, accent: string) {
  box(c, 0, 0, ticket.w, 115, 22, ink, edge, 2)
  for (const [i, label] of ['24h Vol', 'Buys', 'Sells', 'Net Vol'].entries()) {
    const x = [23, 254, 398, 545][i]
    const align = i ? 'right' : 'left'
    text(c, label, x, 32, 21, muted, 450, align)
    text(c, ['$184.2K', '$112.8K', '$71.4K', '+$41.4K'][i], x, 68, 24,
      i === 0 ? secondary : i === 2 ? loss : accent, 540, align)
  }
  rule(c, 25, 94, 337, 94, accent, 4)
  rule(c, 347, 94, 543, 94, loss, 4)
}

function button(c: Context, accent: string, elapsed: number, queued: number, filled: number) {
  const hit = ramp(elapsed, -.13, 0) - ramp(elapsed, 0, .26, seat)
  const approach = ramp(elapsed, -.59, -.08)
  const leave = ramp(elapsed, .13, .49)
  layer(c, 284, 536 + hit * 2, 1 - .043 * hit, () => {
    box(c, -261, -38, 522, 76, 38, accent)
    c.clip()
    layer(c, 0, -64 * queued, 1, () => {
      text(c, 'Buy $NIBS', 0, 0, 29, inverse, 600, 'center')
    }, 1 - queued)
    layer(c, 0, 64 * (1 - queued), 1, () => {
      if (filled) line(c, 'M-91 0L-83 8L-67 -9', inverse, 3.4)
      else {
        disc(c, -95, 0, 13, inverse)
        layer(c, -95, 0, 1, () => {
          c.rotate(ramp(elapsed, .3, 2.1, seat) * Math.PI * 1.5)
          line(c, 'M0 -7V0L6 4', accent, 2.5)
        })
      }
      text(c, filled ? 'Order filled' : 'Order active', 22, 0, 29, inverse, 600, 'center')
    }, queued)
  })
  layer(c, 411 + 81 * (1 - approach) + leave * 56, 544 + 117 * (1 - approach) + leave * 50, 1 - hit * .14, () => {
    c.shadowColor = '#00000088'
    c.shadowBlur = 8
    c.shadowOffsetY = 3
    shape(c, 'M0 0L11 52L22 38L32 56Q34 59 37 57L42 54Q44 53 42 50L32 33L49 31Z', ink, '#ffffff', 3.6)
  }, ramp(approach, .03, .65) * (1 - leave))
}

function amount(c: Context, accent: string, detail: number) {
  const dollars = detail < .08 ? 0 : detail < .23 ? 5 : 50
  const active = ramp(detail, -.05, .07) - ramp(detail, .29, .48)
  layer(c, 0, 0, 1, () => {
    box(c, 23, 315, 522, 123, 15, surface)
    c.clip()
    c.fillStyle = raised
    c.fillRect(23, 315, 522, 69)
    for (const [i, preset] of ['$25', '$100', '$250', '$500'].entries()) {
      text(c, preset, 81 + 116 * i, 411, 22, secondary, 510, 'center')
      rule(c, 139 + 116 * i, 385, 139 + 116 * i, 438, ink, 2)
    }
  })
  if (active) box(c, 23, 315, 522, 123, 15, 'transparent', mix(surface, accent, active), 1.8)
  text(c, 'Amount', 44, 350, 24, muted, 440)
  text(c, '$' + dollars, 152, 350, 26, dollars ? primary : muted, 540)
  box(c, 418, 328, 106, 42, 13, edge)
  text(c, 'USD', 434, 350, 21, secondary, 520)
  line(c, 'M484 346L489 341L494 346M489 341V356M497 353L502 358L507 353M502 358V343', muted, 2)
  line(c, 'M506 417L521 402Q523 400 525 402L528 405Q530 407 528 409L513 424H506ZM517 406L524 413', secondary, 2.4)
  text(c, 'You receive', 24, 471, 22, muted, 460)
  text(c, (dollars * 20).toLocaleString('en-US'), 403, 472, 25, primary, 580, 'right')
  text(c, 'NIBS', 465, 472, 24, primary, 560)
}

export function order(c: Context, accent: string, detail: number, elapsed: number, queued: number, filled: number) {
  volume(c, accent)
  box(c, 0, 131, ticket.w, ticket.h - 131, 22, ink, edge, 2)
  box(c, 23, 153, 215, 63, 14, accent + '24')
  box(c, 252, 153, 215, 63, 14, surface)
  text(c, 'Buy', 130, 185, 25, accent, 560, 'center')
  text(c, 'Sell', 360, 185, 25, primary, 520, 'center')
  line(c, 'M507 173H521L516 181H526L506 197L510 186H501Z', muted, 2.6)
  const active = ramp(detail, -.24, -.09) - ramp(detail, -.08, .06)
  box(c, 23, 235, 522, 65, 15, raised, mix(raised, accent, active), 1.8)
  text(c, 'Limit price', 44, 268, 24, muted, 440)
  text(c, '$0.0500', 188, 268, 26, primary, 540)
  text(c, 'USD', 522, 268, 21, secondary, 520, 'right')
  amount(c, accent, detail)
  button(c, accent, elapsed, queued, filled)
}

export function desktop(c: Context, market: Market, accent: string, time: number) {
  box(c, 0, 0, 1800, 900, 32, ink, '#3f424a', 2)
  header(c, accent, market.filled)
  markets(c, market, accent, time)
}
