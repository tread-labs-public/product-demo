import { blend, box, disc, font, label, linear, mist, paper, ramp, rule, seat, shade, stroke, type Context } from './motion-paint'

export function chart(c: Context, accent: string, phase: number) {
  const mode = ramp(phase, 1, 1.23)
  const line = ramp(phase, 1.2, 1.59)
  const points = [24, 52, 38, 76, 48, 64, 92].map((value, i) => ({
    x: -238 + i * 90, y: 164 - 3 * value * ramp(phase, i * .039, .36 + i * .039, seat),
  }))
  c.save()
  box(c, -376, -254, 752, 508, 35, linear(c, -300, -254, 500, 508, '#26272c', '#101115'), '#ffffff30', 2)
  font(c, 32, 620)
  label(c, 'Example data', -332, -197, 300, paper)
  box(c, 126, -226, 210, 58, 29, '#090a0c', '#ffffff17')
  box(c, 131 + mode * 100, -221, 100, 48, 24, accent)
  font(c, 25, 590)
  label(c, 'Bar', 181, -197, 86, mode < .5 ? '#101115' : mist, true)
  label(c, 'Line', 281, -197, 86, mode < .5 ? mist : '#101115', true)
  font(c, 24, 490)
  for (let i = 0; i <= 4; i++) {
    const y = 164 - i * 75
    label(c, String(i * 25), -311, y, 54, mist, true)
    rule(c, -278, y, 342, y, i ? '#ffffff20' : '#ffffff50')
  }
  if (line) {
    c.save()
    c.globalAlpha *= line
    c.beginPath()
    c.moveTo(points[0].x, points[0].y)
    for (const [i, { x, y }] of points.entries()) {
      if (i) c.bezierCurveTo(x - 51, points[i - 1].y, x - 39, y, x, y)
    }
    stroke(c, accent, 7)
    c.lineTo(302, 164)
    c.lineTo(-238, 164)
    c.fillStyle = linear(c, 0, -130, 0, 294, accent + '75', accent + '00')
    c.fill()
    c.restore()
  }
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
  points.forEach(({ x, y }, i) => {
    label(c, days[i], x, 205, 80, paper, true)
    const t = ramp(phase, 1.07 + i * .027, 1.42 + i * .027)
    const w = blend(56, 26, t)
    const fill = linear(c, x, y, 0, 164 - y + 26, shade(accent, .24), accent, shade(accent, -.38))
    box(c, x - w / 2, y - 13 * t, w, blend(164 - y, 26, t), 13, fill)
    disc(c, x, y, 7 * t, '#16171b')
  })
  c.restore()
}
