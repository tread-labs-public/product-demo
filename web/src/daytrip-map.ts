import type { Style } from './model'
import { blend, box, disc, halo, linear, ramp, rule, type Context } from './motion-paint'
import { cream, cyan, layer, lemon, line, mix, mono, navy, pin, random, shape, type } from './daytrip-art'

export const stops = [
  { name: 'Sensō-ji', district: 'Asakusa', time: '12:30', x: 988, y: 340 },
  { name: 'Coffee', district: 'Kiyosumi', time: '09:00', x: 1320, y: 885 },
  { name: 'Tokyo Skytree', district: 'Sumida', time: '17:30', x: 1620, y: 412 },
]

export function stopColor(i: number, accent: string) {
  return [lemon, cyan, accent][i]
}

export function pictogram(c: Context, index: number, color: string) {
  if (index === 0) {
    shape(c, 'M-5 -29 H5 Q11 -20 30 -17 Q21 -9 0 -10 Q-21 -9 -30 -17 Q-11 -20 -5 -29Z', color)
    shape(c, 'M-14 -11 H14 Q21 -3 34 -3 Q27 4 0 4 Q-27 4 -34 -3 Q-21 -3 -14 -11Z', color)
    for (const x of [-20, -8, 8, 20]) rule(c, x, 5, x, 22, color, 6)
    rule(c, -27, 24, 27, 24, color, 6)
    rule(c, 0, -32, 0, -24, color, 4)
  } else if (index === 1) {
    shape(c, 'M-26 -10 H19 V0 Q19 18 2 20 H-9 Q-26 18 -26 0Z', color)
    line(c, 'M13 -7 H23 C36 -7 34 9 15 9 M-28 26 H24', color, 5)
    for (const x of [-14, -3, 8]) line(c, 'M' + x + ' -18 q-4 -5 0 -11', color, 4)
  } else {
    disc(c, 0, 4, 21, color)
    for (let k = 0; k < 7; k++) {
      const theta = k * Math.PI / 6
      rule(c, 28 * Math.cos(theta), 4 - 28 * Math.sin(theta), 34 * Math.cos(theta), 4 - 34 * Math.sin(theta), color, 4.4)
    }
    rule(c, -34, 12, 34, 12, color, 5)
    rule(c, -29, 22, 29, 22, color, 5)
  }
}

function grid(c: Context, path: string, x: number, y: number, angle: number, seed: number, signal: boolean) {
  const next = random(seed)
  c.save()
  c.clip(new Path2D(path))
  c.translate(x, y)
  c.rotate(angle)
  const land = signal ? ['#153341', '#133442', '#113244', '#183948'] : ['#2b2455', '#28234c', '#27224b', '#2b2853']
  const block = signal ? '#204954' : '#36305e'
  for (let i = -11; i < 12; i++) {
    const top = i * 79
    for (let j = -8; j < 9; j++) {
      const left = j * 114
      const w = j % 4 === 0 ? 105 : 110
      const h = i % 4 === 0 ? 70 : 75
      const park = next() > .94
      box(c, left, top, w, h, 4, park ? '#22514c' : land[Math.floor(next() * 4)])
      if (park) {
        for (let k = 0; k < 14; k++) disc(c, left + 12 + next() * 79, top + 11 + next() * 45, 5 + next() * 7, '#266252')
      } else {
        for (let k = 0; k < 3; k++) {
          const col = left + k * 34 + 4
          const cut = 15 + next() * 28
          const width = 16 + next() * 12
          box(c, col, top + 5, width, cut, 2, block)
          box(c, col, top + 11 + cut, 29, h - cut - 17, 2, block)
        }
      }
    }
  }
  c.restore()
}

const river = 'M1458 -140 C1476 46 1266 135 1277 316 C1289 478 1419 539 1275 667 C1168 762 1047 740 1011 931 L947 1210'
const canals = [
  'M1291 303 Q1460 239 1592 263 L2042 357',
  'M1343 545 L1857 659 Q1901 669 1940 617',
  'M1176 739 L1820 887 L2020 834',
  'M1546 583 L1425 1144',
  'M2014 485 L1704 404 Q1665 399 1656 435 L1628 558',
  'M1104 847 L1020 824 L774 954 L553 915',
]
const roads = [
  'M600 230 L1012 483 L1332 519 L1537 474 L2000 587',
  'M640 742 L1004 469 L1024 208 L1132 -80',
  'M670 545 L1265 616 Q1332 622 1391 645 L1985 781',
  'M722 1151 L926 865 L1250 792 L1632 876 L1843 974 L2003 1007',
  'M579 30 L889 234 L1125 299 L1468 355 L1710 369 L2004 262',
  'M898 1160 L939 966 Q960 897 952 796 L904 483 L896 122 L990 -30',
  'M1447 1150 L1692 166 L1665 -70',
  'M720 1100 L721 721 L754 338 L760 -72',
  'M1119 1153 L1181 837 L1072 454 L1257 125 L1280 -40',
  'M1743 1160 L1900 288 L1833 -50',
  'M582 883 L865 809 L1239 452 L1347 405 L1940 81',
]
const rail = 'M661 1040 L848 749 Q880 698 950 698 L1126 694 Q1170 693 1202 673 L1586 401 Q1635 363 1656 321 L1872 -87'

function cartography(c: Context, signal: boolean) {
  c.fillStyle = signal ? '#2f5963' : '#49416f'
  c.fillRect(0, -100, 2200, 1300)
  grid(c, 'M520 -40 H1510 L1321 602 L981 495 L440 750Z', 1005, 325, .145, 9, signal)
  grid(c, 'M500 699 L980 464 L1334 592 L1060 1230 H480Z', 916, 824, -.43, 10, signal)
  grid(c, 'M1457 -50 H2054 V1190 H958 L1044 864 L1337 587 L1264 288Z', 1630, 536, .224, 17, signal)
  for (const path of canals) {
    line(c, path, '#122a51', 27)
    line(c, path, '#279cc1', 16)
  }
  line(c, river, '#1b2a56', 103)
  line(c, river, '#28c2d4', 90)
  line(c, river, linear(c, 0, 0, 0, 1080, '#3383e3', '#14bccd', '#237fd2'), 80)
  c.setLineDash([7, 16])
  line(c, river, '#f0fcff79', 2.5)
  c.setLineDash([])
  for (const path of roads) {
    line(c, path, '#201d40', 13)
    line(c, path, signal ? '#53818c' : '#68598b', 8)
    line(c, path, signal ? '#305666' : '#4d426a', 5)
  }
  line(c, rail, '#11172f', 11)
  line(c, rail, '#a79ccc', 5)
  c.setLineDash([10, 10])
  line(c, rail, '#312958', 3.7)
  c.setLineDash([])
  for (const [x, y] of [[885, 710], [1123, 695], [1365, 559], [1676, 285]]) {
    box(c, x - 14, y - 8, 28, 16, 7, '#8d91bc', '#312958', 4)
  }
  for (const [name, x, y] of [
    ['UENO', 794, 116], ['TAITŌ', 818, 412], ['KURAMAE', 832, 542],
    ['RYŌGOKU', 1778, 838], ['SUMIDA', 1610, 113], ['KŌTŌ', 1690, 995],
    ['NIHONBASHI', 830, 1016], ['OSHIAGE', 1787, 518],
  ] as const) {
    c.shadowColor = '#0f1133'
    c.shadowBlur = 6
    mono(c, name, x, y, 22, '#d1caecaa', true, 4.5)
    c.shadowBlur = 0
  }
  for (const [num, x, y] of [[6, 1166, 143], [14, 1826, 747], [4, 816, 627], [10, 963, 955], [6, 1746, 251]]) {
    box(c, x - 17, y - 14, 34, 28, 9, '#395290', '#a8b5df', 1.6)
    mono(c, String(num), x, y, 16, cream, true)
  }
}

let atlas: { signal: boolean; image: HTMLCanvasElement } | undefined

function streets(c: Context, signal: boolean) {
  if (atlas?.signal !== signal) {
    const image = document.createElement('canvas')
    image.width = 2400
    image.height = 1800
    const ctx = image.getContext('2d')!
    ctx.scale(1.5, 1.5)
    ctx.translate(-480, 60)
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    cartography(ctx, signal)
    atlas = { signal, image }
  }
  c.drawImage(atlas.image, 480, -60, 1600, 1200)
}

const oldPath = [
  [988, 340], [930, 460], [1221, 713], [1326, 546], [1444, 365], [879, 560], [960, 728],
  [1020, 866], [1160, 756], [1320, 885], [1411, 951], [1665, 882], [1549, 713],
  [1420, 491], [1265, 779], [1458, 773], [1714, 768], [1769, 546], [1620, 412],
]
const newPath = [
  [1320, 885], [1291, 864], [1254, 828], [1190, 813], [1057, 782], [1030, 737], [1015, 629],
  [1001, 521], [975, 470], [988, 340], [1041, 337], [1109, 348], [1191, 370],
  [1273, 392], [1320, 409], [1383, 397], [1450, 382], [1555, 407], [1620, 412],
]

function along(points: number[][], t: number) {
  const section = Math.min(2, Math.floor(t * 3))
  const u = t * 3 - section
  const [a, b, d, e] = points.slice(section * 3, section * 3 + 4)
  return [0, 1].map(i => (1 - u) ** 3 * a[i] + 3 * u * (1 - u) ** 2 * b[i] +
    3 * u ** 2 * (1 - u) * d[i] + u ** 3 * e[i])
}

function route(c: Context, u: number, enter: number, flow: number, accent: string, signal: boolean) {
  const points = u === 1 ? newPath : oldPath.map(([x, y], i) => {
    const [tx, ty] = newPath[i <= 9 ? 9 - i : i]
    return [blend(x, tx, u), blend(y, ty, u)]
  })
  c.beginPath()
  c.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i += 3) {
    if (i === 10 && u > 0 && u < 1) {
      const [x, y] = along(points, 1 - u)
      c.moveTo(x, y)
    }
    const [a, b, d] = points.slice(i, i + 3)
    c.bezierCurveTo(a[0], a[1], b[0], b[1], d[0], d[1])
  }
  c.save()
  if (enter < 1) c.setLineDash([Math.max(.01, enter * 2980), 3500])
  c.strokeStyle = navy
  c.lineWidth = 30
  c.stroke()
  const hue = mix(mix('#ff6046', accent, .25), signal ? cyan : lemon, u)
  c.strokeStyle = hue
  c.lineWidth = 19
  c.stroke()
  if (enter >= 1) {
    c.setLineDash([4, 32])
    c.lineDashOffset = -flow * 69
    c.strokeStyle = u > .95 ? '#201e424a' : '#fffae8c7'
    c.lineWidth = 6
    c.stroke()
  }
  c.restore()
}

function marker(c: Context, i: number, accent: string, size: number, opacity: number) {
  const stop = stops[i]
  layer(c, stop.x, stop.y, size, () => {
    const hue = stopColor(i, accent)
    halo(c, 0, -42, 108, 99, hue, .28)
    disc(c, 0, 0, 14, navy)
    disc(c, 0, 0, 8, cream)
    layer(c, 0, -93, 1, () => {
      c.shadowColor = '#06061d99'
      c.shadowBlur = 16
      c.shadowOffsetY = 8
      pin(c, 60, hue)
      c.shadowColor = 'transparent'
      pictogram(c, i, navy)
    })
    const w = [190, 202, 261][i]
    layer(c, 0, -204, 1, () => {
      box(c, -w / 2, -31, w, 62, 22, '#13112ff7', '#ffffff4f', 1.8)
      type(c, i === 1 ? stop.district : stop.name, 0, 0, 32, cream, 660, w - 32, true)
    }, opacity)
  })
}

export function drawMap(c: Context, style: Style, accent: string, age: number, enter: number, sort: number, handoff: number) {
  const signal = style === 'signal'
  streets(c, signal)
  if (enter > .01) route(c, sort, enter, age, accent, signal)
  if (sort > .79) {
    for (const [x, y, minutes] of [[1006, 607, 26], [1301, 379, 18]]) {
      const show = ramp(sort, minutes === 26 ? .79 : .88, 1)
      layer(c, x, y + (1 - show) * 23, .88 + .12 * show, () => {
        box(c, -67, -29, 134, 58, 29, '#16132f', signal ? cyan : lemon, 2.5)
        type(c, minutes + ' min', 0, 0, 28, cream, 640, 112, true)
      }, show)
    }
  }
  for (const i of [0, 1, 2]) {
    const appear = i === 2 ? handoff : ramp(enter, i * .35, i * .35 + .34)
    marker(c, i, accent, appear, appear)
  }
}
