import { illustration } from './illustration'
import type { Film, Style } from './model'
import type { Context } from './motion-paint'
import { blend, box, disc, halo, linear, ramp, rule, seat, shade, stroke } from './motion-paint'

const paths = {
  map: 'M12 22Q4 14 4 9A8 8 0 1 1 20 9Q20 14 12 22Z M14 9A2 2 0 1 0 10 9A2 2 0 1 0 14 9',
  browser: 'M2 6Q2 3 5 3H19Q22 3 22 6V18Q22 21 19 21H5Q2 21 2 18Z M2 9H22 M8 9V21',
  diagram: 'M1 9H7V15H1Z M7 12H11Q14 12 14 7V5H17 M11 12Q14 12 14 17V19H17 M17 2H23V8H17Z M23 19A3 3 0 1 0 17 19A3 3 0 1 0 23 19',
  play: 'M4 4.6Q4 2.2 6.2 3.5L20 10.9Q22 12 20 13.1L6.2 20.5Q4 21.8 4 19.4Z',
  lens: 'M17 10A7 7 0 1 0 3 10A7 7 0 1 0 17 10 M15.2 15.2L21 21',
  chart: 'M4 20V14 M12 20V4 M20 20V9',
  date: 'M3 6Q3 4 5 4H19Q21 4 21 6V19Q21 21 19 21H5Q3 21 3 19Z M3 9H21 M8 2V6 M16 2V6 M8 15L11 18L16 13',
  note: 'M4 3H14L20 9V21H4Z M14 3V9H20 M8 13H16 M8 17H13',
  sound: 'M2 10V14 M7 6V18 M12 2V22 M17 8V16 M22 10V14',
  picture: 'M2 7Q2 4 5 4H19Q22 4 22 7V17Q22 20 19 20H5Q2 20 2 17Z M2 17L9 10L19 20 M14 15L18 11L22 15 M15 8H15.1',
  chat: 'M3 6Q3 3 6 3H18Q21 3 21 6V14Q21 17 18 17H11L4 21V16Q3 15 3 14Z M8 10H8.1 M12 10H12.1 M16 10H16.1',
  terminal: 'M3 5L10 12L3 19 M13 19H21',
  code: 'M6 7L1 12L6 17 M18 7L23 12L18 17 M14 3L10 21',
}
export type Icon = keyof typeof paths

const subjects: [RegExp, Icon][] = [
  [/\b(?:whiteboards?|draw(?:ing|ings)?|sketch\w*|diagrams?|diagramming|flowcharts?|infinite canvas|mindmaps?)\b/i, 'diagram'],
  [/\b(?:motion|videos?|films?|movies?|footage|mp4|animations?|editing suite|close-up)\b/i, 'play'],
  [/\b(?:audio|sounds?|voice|speech|transcription|podcasts?|music|waveforms?|listen|hear)\b/i, 'sound'],
  [/\b(?:calendar|tasks?|planner|planning|schedul\w*|todos?|time zones?|timezones?|clocks?|kanban|deadlines?)\b/i, 'date'],
  [/\b(?:search\w*|indexing|lookup|regex|gitignore)\b/i, 'lens'],
  [/\b(?:charts?|metrics?|analytics|graphs?|dashboards?|plots?|visualization|observability)\b/i, 'chart'],
  [/\b(?:chat|email|messages?|inbox|conversations?|messaging)\b/i, 'chat'],
  [/\b(?:images?|photos?|canvas|pictures?|drawing|graphics?|pixels?|photography)\b/i, 'picture'],
  [/\b(?:notes?|text editor|notebook|writing|markdown|documents?|typography|books?|epubs?|reading)\b/i, 'note'],
  [/\b(?:maps?|routes?|locations?|places|geospatial|geographic)\b/i, 'map'],
  [/\b(?:cli|command.line|terminal|shell)\b/i, 'terminal'],
  [/\b(?:browser|web|components?|framework|react|interface|frontend|css|html)\b/i, 'browser'],
]

export function subject(film: Film): Icon {
  const { source, plan } = film
  const drawing = illustration(film)
  if (drawing) return ({ chart: 'chart', format: 'code', map: 'map', api: 'code', issues: 'terminal', build: 'browser' } as const)[drawing]
  const scenes = plan.scenes.slice(0, 4).map(s => source.files.includes(s.caption) ? '' : s.headline + ' ' + s.caption)
  const contexts = [source.description, source.topics.join(' '), source.fullName, ...scenes.slice(1)]
  for (const text of contexts) {
    const icon = subjects.find(([match]) => match.test(text.replace(/[_/]/g, ' ')))?.[1]
    if (icon) return icon
  }
  return 'code'
}

const tiles = new Map<Icon, number[][]>()

function pixels(c: Context, glyph: Icon, ink: CanvasGradient, state: number) {
  let points = tiles.get(glyph)
  if (!points) {
    points = []
    c.save()
    c.resetTransform()
    c.lineWidth = 2.65
    const outline = new Path2D(paths[glyph])
    for (let x = 0; x < 18; x++) {
      for (let y = 0; y < 18; y++) {
        if (c.isPointInStroke(outline, (x + .5) * 4 / 3, (y + .5) * 4 / 3)) points.push([x, y])
      }
    }
    c.restore()
    tiles.set(glyph, points)
  }
  c.fillStyle = ink
  for (const [x, y] of points) {
    const size = 4 / 3 * ramp(state, (x * 17 + y * 13) % 19 / 34, 1, seat)
    c.fillRect((x + .5) * 4 / 3 - size / 2, (y + .5) * 4 / 3 - size / 2, size, size)
  }
}

function play(c: Context, accent: string, age: number) {
  const face = new Path2D('M5 3Q5 0 7.5 1.6L19.5 10Q22.5 12 19.5 14L7.5 22.4Q5 24 5 21Z')
  for (let i = 2; i >= 0; i--) {
    const u = ramp(age, i * .06, i * .06 + .54, seat)
    c.save()
    c.translate(2 - i * 3.3 - 3 * (1 - u), 0)
    c.globalAlpha *= u
    c.fillStyle = linear(c, 3, 0, 9, 22, shade(accent, .73 - i * .24), accent, shade(accent, -.23 - i * .18))
    c.strokeStyle = '#171719'
    c.lineWidth = 1.4
    c.stroke(face)
    c.fill(face)
    c.restore()
  }
}

function emblem(c: Context, icon: Icon, accent: string, style: Style, age: number) {
  const state = ramp(age, .02, .69, seat)
  c.save()
  c.scale(2.3, 2.3)
  c.translate(-12, -12)
  const ink = linear(c, 5, 1, 8, 21, shade(accent, .82), shade(accent, .18), accent)
  if (style === 'pixel-ember') pixels(c, icon, ink, state)
  else if (icon === 'play') play(c, accent, age)
  else {
    c.lineWidth = icon === 'chart' ? 4.3 : 2.35
    c.strokeStyle = ink
    if (icon === 'chart' || icon === 'sound') {
      const chart = icon === 'chart'
      const heights = chart ? [6, 16, 11] : [4, 12, 20, 12, 4]
      heights.forEach((height, i) => {
        const x = chart ? 4 + 8 * i : 2 + 5 * i
        const u = ramp(age, .11 * i, .64 + .11 * i, seat)
        const wave = Math.sin(12 * age + i * 1.6) * (1 - ramp(age, .6, 1.5))
        const length = height * u * (chart ? 1 : 1 - .26 * wave)
        const bottom = chart ? 20 : 12 + length / 2
        rule(c, x, bottom, x, bottom - length, ink, c.lineWidth)
      })
    } else {
      if (state < 1) c.setLineDash([90 * state, 100])
      c.stroke(new Path2D(paths[icon]))
    }
  }
  c.restore()
}

function constellation(c: Context, accent: string, spread: number, age: number) {
  const amount = ramp(age, 0, .92, seat) * spread
  const theta = .24 + ramp(age, 0, 1.25, seat) * .55
  const radius = 76 + 37 * amount
  const n = 6
  c.save()
  c.globalAlpha *= amount
  c.rotate(theta)
  for (let i = 0; i < n; i++) {
    c.rotate(2 * Math.PI / n)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, -radius)
    c.lineTo(Math.sin(2 * Math.PI / n) * radius, -radius / 2)
    stroke(c, accent + '73', .4)
    disc(c, 0, -radius, 6.4, shade(accent, -.76))
    disc(c, 0, -radius, 5.5, accent)
    disc(c, 0, -radius, 4.6, '#101013')
    disc(c, 0, -radius, 2, accent)
  }
  c.restore()
}

function tiers(c: Context, accent: string, style: Style, spread: number, age: number) {
  const pixel = style === 'pixel-ember'
  const radius = pixel ? 1 : 25
  const u = ramp(age, 0, .73, seat) * spread
  for (let i = 3; i >= 1; i--) {
    c.save()
    c.globalAlpha *= (.89 - i * .18) * u
    if (style === 'pro-max') {
      c.translate(-i * 13 * u, i * 13 * u)
      c.rotate(-.04 * i * u)
    } else if (pixel) c.translate(-i * 10 * u, i * 10 * u)
    else c.rotate(-.18 * i * u)
    box(c, -50, -50, 100, 100, radius, linear(c, 0, -50, 0, 100, shade(accent, -.52), shade(accent, -.85)), accent, .6)
    c.restore()
  }
}

export function mark(c: Context, style: Style, icon: Icon, accent: string, x: number, y: number, size: number, age: number, spread: number) {
  c.save()
  c.translate(x, y)
  c.scale(size / 100, size / 100)
  halo(c, 0, 0, 170, 170, accent, .18)
  if (style === 'signal') constellation(c, accent, spread, age)
  else tiers(c, accent, style, spread, age)
  const r = style === 'pixel-ember' ? 1 : 25
  const rim = linear(c, -50, -50, 72, 100, shade(accent, .55), accent + '82', '#ffffff21', accent + '9d')
  const plate = linear(c, -37, -50, 50, 102, shade(accent, -.57), '#27282a', '#101114', shade(accent, -.87))
  box(c, -50, -50, 100, 100, r, plate, rim, .65)
  if (r === 1) {
    for (const i of [-1, 1]) rule(c, -44, i * 46, 44, i * 46, '#ffffff20', .65)
  } else box(c, -47, -47, 94, 94, r - 2, '#00000005', '#ffffff0f', .4)
  emblem(c, icon, accent, style, age)
  c.restore()
}

export function tileCut(c: Context, age: number, accent: string) {
  if (Math.abs(age) >= .36) return
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 9; j++) {
      const k = ((i * 7 + j * 11) % 17) / 17
      const u = 1 - ramp(Math.abs(age + .045 * (k - .5)), .01, .21 + .12 * k)
      if (u === 0) continue
      const w = 122 * u
      c.fillStyle = shade(accent, blend(-.86, -.56, k))
      c.fillRect(i * 120 + 60 - w / 2, j * 120 + 60 - w / 2, w, w)
    }
  }
}
