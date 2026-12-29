import { blend, box, disc, font, label, linear, mist, paper, ramp, rule, seat, type Context } from './motion-paint'

function windowFrame(c: Context, title: string, accent: string) {
  box(c, -376, -248, 752, 496, 32, linear(c, -350, -236, 600, 460, '#2b2d32', '#101115'), '#ffffff38', 2)
  for (let i = 0; i < 3; i++) disc(c, -325 + i * 30, -200, 9, i ? '#ffffff40' : accent)
  font(c, 29, 525)
  label(c, title, 12, -200, 410, paper, true)
  rule(c, -375, -154, 375, -154, '#ffffff24')
}

export function api(c: Context, accent: string, phase: number) {
  const docs = ramp(phase, 1.04, 1.46)
  windowFrame(c, docs < .5 ? 'Example endpoint' : 'Interactive docs', accent)
  c.font = '500 41px Plex, monospace'
  c.letterSpacing = '-1px'
  c.save()
  c.globalAlpha *= 1 - ramp(docs, 0, .6)
  const route = '@app.get("/items/{id}")'
  label(c, route.slice(0, Math.ceil(route.length * ramp(phase, 0, .37, seat))), -308, -57, 646, '#b6c8ee')
  label(c, 'def item(', -308, 41, 210, paper)
  label(c, '):', 87, 41, 55, paper)
  c.restore()
  c.save()
  c.globalAlpha *= ramp(docs, .4, 1)
  box(c, -325, -106, 650, 299, 20, accent + '0d', accent + '60', 2)
  box(c, -292, -78, 124, 64, 12, accent)
  font(c, 31, 680)
  label(c, 'GET', -230, -46, 92, '#0c0e10', true)
  font(c, 38, 560)
  label(c, '/items/{id}', -131, -46, 385, paper)
  rule(c, -324, 15, 324, 15, accent + '44')
  box(c, 48, 63, 233, 81, 14, '#0e1016', '#ffffff33')
  c.restore()
  const typed = ramp(phase, .19, .5, seat)
  c.globalAlpha *= typed
  const x = blend(-95, -273, docs), y = blend(41, 105, docs)
  label(c, 'id', x, y, 50, paper)
  label(c, docs < .5 ? ': int' : 'integer', x + blend(48, 83, docs), y, 182, accent)
  if (phase > 1.55) label(c, '1', 82, 105, 122, paper)
}

export function build(c: Context, accent: string, phase: number) {
  const pack = ramp(phase, 1, 1.56)
  const replace = ramp(phase, .21, .51)
  windowFrame(c, pack > .5 ? 'Static assets' : 'Dev server', accent)
  for (let i = 0; i < 3; i++) {
    const t = ramp(phase, 1 + .045 * i, 1.48 + .045 * i)
    const x = blend(-195 + i * 195, 0, t)
    const y = blend(42, (i - 1) * 110 + 44, t)
    const w = blend(169, 623, t), h = blend(215, 88, t)
    const update = i === 1 ? replace : 0
    c.save()
    c.translate(x, y - 34 * Math.sin(update * Math.PI))
    const ink = i === 1 && update > .5 ? accent : mist
    box(c, -w / 2, -h / 2, w, h, 15, ink + '12', ink + '82', 2)
    if (t < .5) {
      c.globalAlpha *= 1 - ramp(t, .05, .38)
      font(c, 36, 650)
      label(c, ['< >', update > .5 ? 'v2' : 'v1', '{ }'][i], 0, -33, 98, ink, true)
      for (let j = 0; j < 3; j++) box(c, -51, 20 + j * 20, j === 2 ? 59 : 102, 8, 4, ink + '86')
    } else {
      c.globalAlpha *= ramp(t, .8, 1)
      font(c, 37, 535)
      label(c, ['index.html', 'app.js', 'app.css'][i], -w / 2 + 36, 0, 330, paper)
      label(c, ['< >', 'JS', '{ }'][i], w / 2 - 78, 0, 92, ink, true)
    }
    c.restore()
  }
}
