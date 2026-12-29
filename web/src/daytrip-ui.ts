import { blend, box, disc, font, label, linear, ramp, rule, seat, shade, type Context } from './motion-paint'
import { cream, cyan, layer, lemon, line, logo, mono, navy, shape, split, type } from './daytrip-art'
import { drawMap, pictogram, stopColor, stops } from './daytrip-map'
import type { Plan } from './model'

const ink = '#151327'
const mist = '#b4afcc'

function stopRow(c: Context, i: number, accent: string, sort: number, lift: number) {
  const stop = stops[i]
  const hue = stopColor(i, accent)
  const rank = blend(i, [1, 0, 2][i], sort)
  const y = 409 + rank * 144
  layer(c, 336 + lift * 31, y, 1 + lift * .055, () => {
    if (lift > 0) {
      c.shadowColor = '#06061dbb'
      c.shadowBlur = 17
      c.shadowOffsetY = 12
    }
    box(c, -283, -63, 566, 126, 26, linear(c, 0, -60, 0, 123, '#302c46', '#25223a'), lift > 0 ? hue : '#ffffff21', 1.6)
    c.shadowColor = 'transparent'
    for (let j = 0; j < 6; j++) disc(c, -255 + j % 2 * 9, -10 + Math.floor(j / 2) * 10, 2.9, '#9b95b0')
    box(c, -220, -42, 84, 84, 23, hue, '#ffffff36', 1.5)
    layer(c, -178, 0, .89, () => pictogram(c, i, navy))
    type(c, stop.name, -109, -17, 34, cream, 660, 249)
    type(c, stop.district, -109, 21, 26, mist, 470, 215, false, -.016)
    mono(c, sort < .5 ? stops[[1, 0, 2][i]].time : stop.time, 201, 0, 28, cream, true)
  })
}

function panel(c: Context, plan: Plan, age: number, detail: number, press: number, sort: number) {
  const { scenes, accent } = plan
  const beat = ramp(detail, -.09, .24)
  const hit = ramp(detail, press - .095, press) - ramp(detail, press, press + .19, seat)
  const sorted = sort >= .96
  c.fillStyle = linear(c, 667, 0, 65, 0, '#0906239c', '#0c092700')
  c.fillRect(667, 0, 65, 1080)
  box(c, 0, -8, 670, 1096, 0, linear(c, 0, 0, 0, 1080, '#232038', ink, '#0f0e22'), '#ffffff33', 2)
  logo(c, 78, 79, 57, accent)
  type(c, 'Daytrip', 121, 80, 44, cream, 728)
  for (const dx of [-14, 0, 14]) disc(c, 592 + dx, 80, 4.6, mist)
  rule(c, 52, 145, 618, 145, '#ffffff29')
  for (const i of [1, 2]) {
    const { headline, caption } = scenes[i]
    layer(c, 50, 224 + 78 * (i - 1 - beat), 1, () => {
      const lines = headline.length > 21 ? split(headline) : [headline]
      const size = lines.length > 1 ? 44 : Math.min(78, 1170 / headline.length)
      lines.forEach((line, n) => type(c, line, 0, lines.length === 1 ? -6 : -35 + n * 47, size, cream, 720, 570, false, -.014))
      font(c, 34, 470)
      if (c.measureText(caption).width > 573) {
        split(caption).forEach((line, n) => type(c, line, 1, 53 + n * 31, 25, mist, 490, 563, false, -.01))
      } else label(c, caption, 1, 63, 566, mist)
    }, i === 1 ? 1 - ramp(beat, 0, .48) : ramp(beat, .52, 1))
  }
  for (const i of [2, 0, 1]) {
    const show = ramp(age, -.14 + .093 * i, .47 + .093 * i, seat)
    layer(c, 0, 50 * (1 - show), 1, () => stopRow(c, i, accent, sort, i === 1 && sort < 1 ? Math.sin(Math.PI * sort) : 0), show)
  }
  rule(c, 52, 802, 618, 802, '#ffffff29')
  line(c, 'M63 876 V849 Q63 838 74 838 H91 Q102 838 102 849 V876 Z M65 861 H100 M82 839 V861 M71 876 L65 884 M94 876 L100 884', mist, 3.2)
  disc(c, 73, 869, 2.4, mist)
  disc(c, 92, 869, 2.4, mist)
  type(c, 'Travel time', 121, 861, 34, mist, 480)
  type(c, Math.round(68 - sort * 24) + ' min', 471, 861, 44, sorted ? lemon : cream, 660, 152)
  layer(c, 335, 976, 1 - .052 * hit, () => {
    box(c, -285, -54, 570, 108, 54, sorted ? lemon : linear(c, -282, -54, 533, 74, shade(accent, .26), accent), '#ffffff55', 2)
    const text = sorted ? 'Route optimized' : 'Optimize route'
    font(c, 39, 690, -.01)
    const left = -c.measureText(text).width * .5 + 35
    label(c, text, left, -1, 400, navy)
    if (sorted) line(c, 'M-193 0 L-180 13 L-156 -14', navy, 6)
    else layer(c, left - 43, 0, 1, () => {
      line(c, 'M-14 14 H10 A8 8 0 0 0 10 -2 H-11 A8 8 0 0 1 -11 -18 H10', navy, 4)
      disc(c, -14, 14, 6.5, navy)
      disc(c, 13, -18, 6.5, navy)
    })
  })
  const approach = ramp(detail, press - .57, press - .065)
  const leave = ramp(detail, press + .12, press + .47)
  layer(c, 483 + 225 * (1 - approach) + 51 * leave, 991 - 121 * (1 - approach) + 63 * leave, 1 - .15 * hit, () => {
    c.shadowColor = '#070514a1'
    c.shadowBlur = 10
    shape(c, 'M0 0 L12 61 L26 43 L50 43Z', navy, cream, 4)
  }, ramp(approach, 0, .35) * (1 - leave))
}

export function planner(c: Context, plan: Plan, age: number, detail: number, handoff: number) {
  const style = plan.style
  const seconds = plan.scenes[2].seconds
  const press = Math.min(.65, seconds * .42)
  const seek = ramp(detail, -.37, press - .07)
  const release = ramp(detail, press + .08, press + Math.min(.97, seconds * .31))
  const sort = ramp(detail, press + .1, press + Math.min(seconds * .40, 1.16))
  const push = (seek - release) * (style === 'pro-max' ? .79 : style === 'signal' ? .12 : .47)
  c.save()
  c.scale(1 + push, 1 + push)
  c.translate(-52 * push, -1050 * push / (1 + push))
  const enter = ramp(age, .04, Math.min(1.52, plan.scenes[1].seconds * .47))
  drawMap(c, style, plan.accent, age, enter, sort, handoff)
  panel(c, plan, age, detail, press, sort)
  if (sort > .68) {
    const u = ramp(sort, .68, 1, seat)
    layer(c, 1251, 996 + 80 * (1 - u), 1, () => {
      box(c, -180, -44, 360, 88, 44, '#121127', '#ffffff37', 2)
      type(c, '68 min', -107, -2, 34, mist, 570, 140, true)
      line(c, 'M-23 0 H20 M8 -12 L20 0 L8 12', cyan, 4)
      type(c, '44 min', 100, -2, 37, lemon, 690, 140, true)
    }, u)
  }
  c.restore()
}
