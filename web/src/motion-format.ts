import { blend, box, disc, font, label, linear, mist, paper, ramp, rule, type Context } from './motion-paint'

export function formatCode(c: Context, accent: string, phase: number) {
  const count = Math.floor(6 * ramp(phase, .1, .54))
  const pressed = ramp(phase, 1.02, 1.1) - ramp(phase, 1.1, 1.19)
  const wrap = ramp(phase, 1.11, 1.48)
  const saved = phase >= 1.54
  const x = -288, cell = 20, limit = x + 26 * cell
  const y = blend(6, -114, wrap)
  c.save()
  c.textBaseline = 'middle'
  box(c, -374, -246, 748, 492, 28, linear(c, 0, -246, 0, 492, '#212328', '#0e1014'), '#ffffff38', 2)
  rule(c, -373, -162, 373, -162, '#ffffff20')
  font(c, 29, 600)
  label(c, '</>', -339, -204, 57, accent)
  label(c, 'render.js', -263, -204, 160, paper)
  if (count && !saved) disc(c, -123, -204, 6, accent)
  c.save()
  c.translate(268, -204)
  c.scale(1 - pressed * .1, 1 - pressed * .1)
  box(c, -74, -26, 148, 52, 13, saved ? '#a9eecc12' : accent, saved ? '#a9eecc44' : accent)
  font(c, 27, 600)
  label(c, saved ? '✓ Saved' : 'Save', 0, 0, 122, saved ? '#a9eecc' : '#101216', true)
  c.restore()

  box(c, -370, y - 27, 740, 54, 4, '#ffffff08')
  rule(c, -307, -161, -307, 172, '#ffffff14')
  rule(c, limit, -161, limit, 172, '#ffffff28')
  rule(c, -373, 173, 373, 173, '#ffffff20')
  font(c, 24, 500)
  label(c, 'JavaScript', -337, 208, 172, mist)
  label(c, 'Print width   26', 146, 208, 202, mist)

  c.font = '500 33px Plex, monospace'
  c.letterSpacing = '0px'
  for (let row = 0; row <= 4; row++) {
    const u = row ? ramp(phase, 1.14 + row * .02, 1.45 + row * .02) : 1
    c.save()
    c.globalAlpha *= ramp(u, .6, 1)
    label(c, String(row + 1), -340, y + 60 * row, 19, row ? '#8a8f99' : mist, true)
    c.restore()
  }
  label(c, 'exportFilm', x, y, 10 * cell, '#8fcaff')
  label(c, '(', x + 10 * cell, y, cell, accent)
  const args = ['scene', 'audio', 'logo'.slice(0, Math.max(0, count - 2))]
  for (const [i, arg] of args.entries()) {
    const u = ramp(phase, 1.11 + i * .035, 1.44 + i * .035)
    const left = x + cell * blend(11 + i * 7, 2, u)
    const top = y + 60 * (i + 1) * u
    label(c, arg, left, top, 5 * cell, ['#cbb0ff', '#9be1c6', '#ffbc92'][i])
    if (i === 0 || (i === 1 && count > 0) || (i === 2 && saved)) label(c, ',', left + arg.length * cell, top, cell, mist)
  }
  const end = ramp(phase, 1.21, 1.55)
  const cursor = x + (23 + count) * cell
  label(c, ');', blend(cursor, x, end), y + 240 * end, 2 * cell, accent)
  if (phase < 1.11) rule(c, cursor, y - 19, cursor, y + 19, paper, 3)
  c.restore()
}
