import type { Film } from './model'
import type { Context, Paint } from './motion-paint'
import type { Icon } from './motion-mark'
import { blend, box, disc, font, halo, label, linear, paper, ramp, rule, seat, shade, shorten } from './motion-paint'

function draw(c: Context, d: string, ink: Paint, width: number, amount = 1, length = 1000, fill?: Paint) {
  if (amount <= 0) return
  const path = new Path2D(d)
  c.save()
  if (fill) {
    c.save()
    c.globalAlpha *= ramp(amount, .38, 1)
    c.fillStyle = fill
    c.fill(path)
    c.restore()
  }
  if (amount < 1) c.setLineDash([length * amount, length])
  c.lineWidth = width
  c.strokeStyle = ink
  c.stroke(path)
  c.restore()
}

function pane(c: Context, w: number, h: number, accent: string, radius = 32) {
  const body = linear(c, -w / 2, -h / 2, w, h, '#313236', '#1a1b1e', '#0d0e11')
  const rim = linear(c, 0, -h / 2, w / 3, h, '#ffffff5e', '#ffffff21', accent + '44')
  box(c, -w / 2, -h / 2 + 9, w, h, radius, '#09090b')
  box(c, -w / 2, -h / 2, w, h, radius, body, rim, 2)
}

function selected(c: Context, x: number, y: number, width: number, height: number, accent: string, amount: number) {
  c.save()
  c.globalAlpha *= amount
  box(c, x, y, width, height, 0, accent + '0b', accent, 2)
  for (const dx of [0, width]) for (const dy of [0, height]) {
    box(c, x + dx - 7, y + dy - 7, 14, 14, 2, '#111214', accent, 3)
  }
  c.restore()
}

function diagram(c: Context, a: string, u: number) {
  for (let i = -10; i <= 10; i++) for (let j = -8; j <= 8; j++) {
    const d = Math.hypot(i, j * 1.26)
    if (d < 10.8) disc(c, i * 40, j * 40, 2.25 * (1 - ramp(d, 6, 11)), '#f3f1ec45')
  }
  const sketch = (d: string, color: string, at: number, until: number, length: number, fill = false) => {
    const amount = ramp(u, at, until)
    draw(c, d, color, 6.5, amount, length, fill ? color + '22' : undefined)
    c.save()
    c.translate(2.8, -2.4)
    c.rotate(.007)
    draw(c, d, color + '88', 2.8, amount, length)
    c.restore()
  }
  sketch('M-341 -70 Q-268 -77 -196 -66 Q-186 -13 -197 69 Q-276 74 -343 64 Q-348 -6 -341 -73Z', a, 0, .23, 596, true)
  sketch('M-309 -22 Q-270 -26 -225 -21 M-309 1 L-254 3 M-308 27 L-237 25', a, .13, .24, 88)
  sketch('M-172 -5 Q-137 -9 -98 0 M-121 -18 L-98 0 -125 11', paper, .19, .29, 152)
  sketch('M-72 -1 Q-18 -58 28 -101 Q82 -59 124 -1 Q81 54 27 98 Q-25 53 -73 -2Z', paper, .23, .46, 573, true)
  sketch('M97 -85 Q129 -176 208 -179 M184 -193 L208 -179 184 -163', paper, .4, .57, 208)
  sketch('M95 86 Q133 176 220 177 M195 159 L220 177 198 194', paper, .5, .66, 206)
  sketch('M238 -248 Q293 -253 362 -245 Q370 -183 363 -116 Q300 -111 236 -120 Q231 -189 238 -248Z', a, .53, .71, 522, true)
  sketch('M261 -184 Q275 -166 293 -154 L339 -212', a, .65, .84, 124)
  sketch('M367 178 C365 263 237 257 239 177 C241 95 371 93 367 181Z', paper, .61, .8, 416, true)
  sketch('M281 156 L323 199 M322 156 L280 198', paper, .73, .84, 67)
  selected(c, 215, -267, 168, 174, a, ramp(u, .8, .92))
  const t = ramp(u, .19, .93)
  c.save()
  c.translate(blend(-279, 355, t), -49 + Math.sin(t * Math.PI * 2) * 117 - t * 78)
  c.globalAlpha *= ramp(u, .15, .22) * (1 - ramp(u, .93, 1))
  draw(c, 'M0 0L12 50L23 32L43 28Z', '#101114', 5, 1, 0, paper)
  c.restore()
}

function codeLines(c: Context, a: string, u: number, flatten: number) {
  const widths = [232, 158, 245, 112, 181, 206]
  widths.forEach((w, i) => {
    const t = ramp(u, i * .045, .18 + i * .045, seat)
    const x = blend(-178 + (i % 3) * 35, -196, flatten)
    const y = -100 + 40 * i
    const ink = i % 3 === 1 ? '#ffffff62' : a
    box(c, x, y - 8, w * t, 16, 8, ink)
    box(c, x + w + 19, y - 8, 79 * t, 16, 8, '#ffffff24')
  })
}

function timeline(c: Context, a: string, u: number, audio: boolean) {
  const fold = ramp(u, .25, .75)
  c.save()
  c.translate(-100 * fold, -83 * fold)
  c.rotate(-.13 * fold)
  pane(c, 520, 332, a)
  codeLines(c, a, u, fold)
  c.restore()
  c.save()
  c.translate(82 * fold, 87 * fold)
  c.rotate(.095 * fold)
  c.scale(.85 + .15 * fold, .85 + .15 * fold)
  c.globalAlpha *= ramp(u, .32, .57)
  pane(c, 535, 315, a, 28)
  if (!audio) {
    const face = linear(c, -115, -89, 168, 186, shade(a, .6), a, shade(a, -.29))
    for (let i = 2; i >= 0; i--) {
      const t = ramp(u, .37 + .045 * i, .71 + .038 * i)
      c.save()
      c.translate(0, -24)
      c.scale(t, t)
      c.translate(15 - i * 24, 0)
      draw(c, 'M-42 -66 Q-42 -87 -22 -76 L80 -13 Q101 0 80 13 L-22 76 Q-42 87 -42 66Z', '#17171a', 5, 1, 0, i ? shade(a, -.22 * i) : face)
      c.restore()
    }
    for (const sign of [-1, 1]) for (let i = -2; i <= 2; i++) {
      box(c, sign * 226 - 11, i * 44 - 35, 22, 22, 4, '#ffffff2c')
    }
  }
  const n = audio ? 56 : 44
  for (let i = 0; i < n; i++) {
    const t = ramp(u, .41 + i * .38 / n, .63 + i * .35 / n, seat)
    const x = 8 * (i - n / 2)
    const envelope = Math.sin(i * .19) ** 2 * .6 + Math.sin(i * .55) ** 2 * .4
    const h = (3 + envelope * (audio ? 98 : 22)) * t
    const y = audio ? 0 : 105
    rule(c, x, y - h, x, y + h, t === 1 ? a : paper, 4.6)
  }
  c.restore()
}

function schedule(c: Context, a: string, u: number) {
  c.save()
  c.rotate(-.055 * (1 - ramp(u, 0, .47)))
  pane(c, 668, 502, a)
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 85
    box(c, x - 8, -273, 16, 64, 8, i % 3 === 0 ? a : '#a6a8aa')
    for (let j = 0; j < 4; j++) box(c, x - 38, j * 94 - 176, 76, 84, 14, '#ffffff0b')
  }
  const appointments = [[-295, -176, 246], [45, -176, 161], [-210, -82, 416], [-295, 12, 161], [-40, 12, 331], [-295, 106, 246]]
  appointments.forEach(([x, y, w], i) => {
    const p = ramp(u, i * .074, .41 + i * .074, seat)
    const b = i === 4 ? paper : shade(a, i % 3 === 0 ? -.4 : .1)
    const sx = blend(-200, x, p)
    const sy = blend(-282 - i * 24, y, p)
    c.save()
    c.globalAlpha *= p
    box(c, sx, sy, blend(215, w, p), 84, 14, b)
    rule(c, sx + 25, sy + 24, sx + 25, sy + 60, '#0a0b0c70', 6)
    c.restore()
  })
  const seal = ramp(u, .62, .97, seat)
  disc(c, 253, 175, 105 * seal, '#111216')
  disc(c, 253, 175, 95 * seal, a)
  draw(c, 'M206 175L242 210L302 141', '#161617', 17, ramp(u, .72, 1), 145)
  c.restore()
}

function find(c: Context, a: string, u: number, search: boolean) {
  const slide = ramp(u, .12, .74)
  for (let i = 2; i >= 0; i--) {
    c.save()
    c.translate(-55 - 31 * i * slide, 37 - 45 * i * slide)
    c.rotate((.034 - .09 * i) * slide)
    pane(c, 430, 512, a, 26)
    c.restore()
  }
  c.save()
  c.translate(-55, 37)
  c.rotate(.034 * slide)
  for (let i = 0; i < 6; i++) {
    const y = i * 68 - 184
    const width = [205, 287, 253, 267, 207, 301][i] * ramp(u, .045 * i, .33 + .045 * i, seat)
    box(c, -158, y, width, i === 0 ? 33 : 21, 7, i === 0 ? a : '#ffffff45')
  }
  c.restore()
  if (search) {
    c.save()
    const lock = ramp(u, .34, .82)
    c.translate(blend(-210, 76, lock), blend(-230, 39, lock))
    c.globalAlpha *= ramp(u, .22, .43)
    rule(c, 122, 119, 258, 255, '#161619', 66)
    rule(c, 122, 119, 258, 255, linear(c, 120, 115, 160, 90, a, shade(a, -.45)), 46)
    disc(c, 0, 0, 171, '#0f1011')
    disc(c, 0, 0, 163, a)
    disc(c, 0, 0, 153, linear(c, -50, -150, 180, 212, '#383b3e', '#16171a'))
    for (const i of [-1, 0, 1]) box(c, -102, i * 69 - 14, i ? 172 : 215, 28, 8, i ? '#ffffff55' : a)
    selected(c, -120, -33, 251, 66, a, ramp(u, .77, .98))
    c.restore()
  } else {
    const rise = ramp(u, .35, .96, seat)
    c.save()
    c.translate(167, 140 - 87 * rise)
    c.rotate(.124 * rise)
    c.globalAlpha *= rise
    pane(c, 290, 380, a, 25)
    box(c, -118, -161, 236, 208, 12, shade(a, -.68))
    disc(c, 60, -107, 28, a)
    draw(c, 'M-110 33L-36 -65L7 -14L51 -59L105 33Z', a, 3, 1, 0, a)
    box(c, -118, 80, 207 * rise, 23, 5, paper)
    box(c, -118, 123, 151 * rise, 16, 5, '#ffffff65')
    c.restore()
  }
}

function picture(c: Context, a: string, u: number) {
  c.save()
  c.rotate(-.07)
  pane(c, 622, 428, a)
  box(c, -283, -187, 566, 374, 17, linear(c, 0, -187, 0, 374, shade(a, -.56), shade(a, .56)))
  disc(c, 126, 66 - 141 * ramp(u, .04, .67), 61, shade(a, .86))

  c.beginPath()
  c.roundRect(-283, -187, 566, 374, 17)
  c.clip()
  for (let i = 0; i < 3; i++) {
    c.save()
    c.translate(0, (1 - ramp(u, i * .08, .56 + i * .08, seat)) * 353)
    const d = [
      'M-300 88L-203 -15L-140 27L-2 -90L192 136L300 -32V211H-300Z',
      'M-300 125L-156 89L-93 118L137 16L229 56L300 21V211H-300Z',
      'M-300 110L-136 133L-6 162L94 140L149 143L300 115V211H-300Z',
    ][i]
    const tone = shade(a, -.31 * i - .15)
    draw(c, d, tone, 2, 1, 0, tone)
    c.restore()
  }
  c.restore()
  c.save()
  c.rotate(-.07)
  const snap = ramp(u, .47, .86)
  selected(c, -301 + 185 * snap, -203 + 49 * snap, 602 - 247 * snap, 406 - 151 * snap, paper, ramp(u, .4, .67))
  c.restore()
  for (let i = 0; i < 4; i++) {
    const pop = ramp(u, .53 + i * .06, .82 + i * .06, seat)
    disc(c, 40 + i * 87, 181, 46 * pop, '#111114')
    disc(c, 40 + i * 87, 181, 39 * pop, shade(a, .66 - .41 * i))
  }
}

function messages(c: Context, a: string, u: number) {
  for (let i = 0; i < 3; i++) {
    const own = i === 1
    const p = ramp(u, i * .22, .48 + i * .22, seat)
    c.save()
    c.globalAlpha *= p
    c.translate(own ? 116 : -115, (i - 1) * 184 + 126 * (1 - p))
    c.scale(.8 + .2 * p, .8 + .2 * p)
    box(c, -235, -79, 470, 158, 53, own ? a : '#25262a', own ? shade(a, .28) : '#ffffff33', 2)
    const ink = own ? '#111214b0' : paper
    if (i === 2) {
      for (let k = 0; k < 3; k++) disc(c, (k - 1) * 66, -31 * Math.sin(Math.PI * ramp(u, .57 + k * .08, .8 + k * .08)), 14, a)
    } else {
      box(c, -180, -31, 354 * p, 20, 10, ink)
      box(c, -180, 13, 205 * p, 20, 10, ink)
    }
    c.restore()
  }
}

export function route(c: Context, a: string, u: number) {
  c.save()
  c.rotate(-.055)
  pane(c, 658, 480, a)
  c.beginPath()
  c.roundRect(-319, -230, 638, 460, 24)
  c.clip()
  draw(c, 'M-388 -175 L-100 -126 L-15 17 L412 -122 M-366 181 L-153 39 L139 120 L398 -58 M135 -315 L210 -95 L118 69 L264 341 M-244 -270 L-199 94 L-52 272 M-134 -260 L-147 -61 L-3 133 L-221 221', '#ffffff13', 15)
  draw(c, 'M-87 -285 C-92 -88 72 -79 60 19 S-144 159 -88 311', a + '28', 57)
  const p = ramp(u, .09, .86)
  draw(c, 'M-203 123L-118 29 Q-111 21 -99 26 L1 62 Q14 66 22 54 L79 -50 Q87 -61 101 -61 L202 -61', a, 13, p, 495)
  disc(c, -203, 123, 27, a)
  disc(c, -203, 123, 14, '#121214')
  c.restore()
  const drop = ramp(u, .63, .94, seat)
  c.save()
  c.rotate(-.055)
  c.globalAlpha *= drop
  c.translate(202, -61 - 107 * (1 - drop))
  draw(c, 'M0 0 Q-61 -64 -61 -97 A61 61 0 1 1 61 -97 Q61 -64 0 0Z', '#111114', 7, 1, 0, paper)
  disc(c, 0, -96, 25, shade(a, -.32))
  c.restore()
}

function browser(c: Context, a: string, u: number) {
  const t = ramp(u, .22, .72)
  c.save()
  c.translate(-95 * t, -93 * t)
  c.rotate(-.09 * t)
  pane(c, 532, 355, a)
  codeLines(c, a, u, 0)
  c.restore()
  c.save()
  c.translate(86 * t, 93 * t)
  c.globalAlpha *= t
  pane(c, 555, 360, a)
  for (let i = 0; i < 3; i++) disc(c, -232 + i * 26, -142, 7.5, i ? '#ffffff45' : a)
  rule(c, -275, -108, 275, -108, '#ffffff20', 2)
  box(c, -233, -50, 205 * t, 35, 5, paper)
  box(c, -233, 16, 159 * t, 17, 5, '#ffffff55')
  box(c, -233, 76, 125 * ramp(u, .5, .84, seat), 49, 24, a)
  const tile = ramp(u, .4, .85, seat)
  const color = linear(c, -65, -48, 135, 119, shade(a, .49), a, shade(a, -.35))
  for (let i = 2; i >= 0; i--) {
    c.save()
    c.translate(138, 44 + (i - 1) * 39 * tile)
    c.scale(tile, tile)
    draw(c, 'M-92 0 L0 -50 L92 0 L0 50Z', '#191a1c', 4, 1, 0, color)
    c.restore()
  }
  c.restore()
}

function terminal(c: Context, film: Film, a: string, u: number) {
  const { fullName } = film.source
  const slug = fullName.split('/').pop() || ''
  if (!/^[a-z\d][\w.-]*\/[\w.-]+$/i.test(fullName) || fullName.length > 28) return proof(c, film, a, u, false)
  pane(c, 707, 386, a)
  draw(c, 'M-293 -132L-273 -116L-293 -99M-261 -99H-238', a, 8)
  const command = 'gh repo clone ' + fullName
  c.font = '500 ' + Math.min(36, Math.floor(1010 / command.length)) + 'px Plex, monospace'
  c.letterSpacing = '-1px'
  const done = ramp(u, 0, .69, seat)
  label(c, command.slice(0, Math.floor(command.length * done)), -310, -30, 619, paper)
  font(c, 42, 520)
  const lift = ramp(u, .64, .95, seat)
  c.save()
  c.globalAlpha *= lift
  c.translate(0, 44 * (1 - lift))
  box(c, -302, 30, 606, 111, 20, '#ffffff0d', '#ffffff1f')
  box(c, -269, 64, 36, 20, 5, a)
  box(c, -269, 71, 63, 45, 6, a)
  label(c, shorten(c, slug, 435), -161, 87, 436, paper)
  c.restore()
}

function proof(c: Context, film: Film, a: string, u: number, chart: boolean) {
  const counts = new Map<string, number>()
  for (const path of film.source.files) {
    const ext = path.match(/\.([A-Za-z]{1,6})$/)?.[1]?.toLowerCase()
    if (ext) counts.set(ext, (counts.get(ext) || 0) + 1)
  }
  const groups = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4)
  if (chart && groups.length > 1) {
    const spacing = 570 / groups.length
    pane(c, 655, 507, a)
    font(c, 37, 525)
    label(c, 'Imported files', -269, -188, 400, paper)
    groups.forEach(([ext, count], i) => {
      const h = count / groups[0][1] * 219
      const x = (i + .5 - groups.length / 2) * spacing
      const p = ramp(u, .06 + .1 * i, .66 + .1 * i, seat)
      const ink = i ? shade(a, -.18 * i) : a
      box(c, x - spacing * .39, 139 - h * p, spacing * .78, h * p, 11, ink)
      font(c, 32, 525)
      label(c, '.' + ext, x, 187, spacing * .94, '#ccccce', true)
      c.save()
      c.globalAlpha *= p
      label(c, String(count), x, 101 - h * p, spacing * .94, paper, true)
      c.restore()
    })
    return
  }
  const connectors = ['M-322 -168 H-97 C33 -168 -20 0 109 0 H211', 'M-322 0 H211', 'M-322 168 H-97 C33 168 -20 0 109 0 H211']
  const tags = groups.map(([ext]) => '.' + ext).slice(0, 3)
  for (const tag of [film.source.language, ...film.source.topics, ...film.source.fullName.split('/')]) {
    if (tag && !tags.includes(tag) && tag.length < 31 && tags.length < 3) tags.push(tag)
  }
  const ports = tags.length === 1 ? [1] : tags.length === 2 ? [0, 2] : [0, 1, 2]
  ports.forEach((i, index) => {
    const y = (i - 1) * 168
    const p = ramp(u, .07 * index, .37 + .07 * index, seat)
    c.save()
    c.globalAlpha *= p
    draw(c, connectors[i], a, 5, ramp(u, .14 + .08 * index, .72 + .08 * index), 630)
    c.translate(-242 - (1 - p) * 90, y)
    pane(c, 238, 104, a, 20)
    font(c, 40, 525)
    label(c, shorten(c, tags[index] || '</>', 201), 0, 0, 201, paper, true)
    c.restore()
  })
  const appear = ramp(u, .43, .89, seat)
  c.save()
  c.translate(220, 0)
  c.scale(.76 + .24 * appear, .76 + .24 * appear)
  c.globalAlpha *= appear
  pane(c, 300, 274, a)
  const glyph = film.source.fullName.split('/').pop()?.match(/[a-z\d]/i)?.[0].toUpperCase() || '</>'
  font(c, 148, 640)
  label(c, glyph, 0, -4, 196, a, true)
  c.restore()
}

export function resultArt(c: Context, film: Film, icon: Icon, accent: string, age: number) {
  const u = Math.min(1, Math.max(0, (age + .09) / Math.min(2.65, film.plan.scenes[3].seconds * .63)))
  halo(c, 0, 0, 508, 437, accent, .105)
  switch (icon) {
    case 'diagram': return diagram(c, accent, u)
    case 'sound':
    case 'play': return timeline(c, accent, u, icon === 'sound')
    case 'date': return schedule(c, accent, u)
    case 'browser': return browser(c, accent, u)
    case 'terminal': return terminal(c, film, accent, u)
    case 'map': return route(c, accent, u)
    case 'picture': return picture(c, accent, u)
    case 'chat': return messages(c, accent, u)
    case 'lens':
    case 'note': return find(c, accent, u, icon === 'lens')
    default: return proof(c, film, accent, u, icon === 'chart')
  }
}
