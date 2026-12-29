import type { Context } from './motion-paint'
import { box, clamp, disc, label, linear, paper, ramp, rule } from './motion-paint'

export function issues(c: Context, accent: string, phase: number) {
  c.save()
  c.lineCap = c.lineJoin = 'round'
  box(c, -370, -239, 740, 490, 34, '#09090b')
  box(c, -370, -248, 740, 490, 34, linear(c, -370, -248, 740, 490, '#303135', '#18191c', '#0d0e11'), '#ffffff36', 2)
  for (const x of [-315, -282, -249]) disc(c, x, -209, 9, '#ffffff54')
  rule(c, -369, -170, 369, -170, '#ffffff1e')
  rule(c, -314, -117, -291, -97, accent, 8)
  rule(c, -291, -97, -314, -77, accent, 8)
  c.font = '500 65px Plex, monospace'
  c.letterSpacing = '-2px'
  c.textBaseline = 'middle'
  const pr = phase >= 1.14
  const count = pr ? 3 + 7 * clamp((phase - 1.14) / .22) : 13 * clamp(phase / .32) - 10 * ramp(phase, 1, 1.14)
  const command = (pr ? 'gh pr view' : 'gh issue list').slice(0, Math.round(count))
  label(c, command, -252, -94, 540, paper)
  const age = Math.min(2, phase) - Number(pr)
  if (age < .37 || age > 1) box(c, -242 + Math.min(540, c.measureText(command).width), -126, 5, 60, 2, accent)
  const node = (x: number, y: number, r: number) => {
    disc(c, x, y, r, accent)
    disc(c, x, y, r - 5, '#1b1c1f')
  }
  for (let i = 0; i < 3; i++) {
    const t = ramp(age, .32 + i * .045, .51 + i * .045) * (1 - ramp(age, 1, 1.14))
    c.save()
    c.globalAlpha *= t
    c.translate(0, 21 + i * 68 + 13 * (1 - t))
    if (!pr) {
      node(-293, 0, 18)
      disc(c, -293, 0, 4, accent)
    } else if (!i) {
      c.strokeStyle = accent
      c.lineWidth = 7
      c.stroke(new Path2D('M-291 0V136 M-237 136V34Q-237 0 -271 0 M-255 -15L-271 0L-255 15'))
      node(-291, 0, 13)
      node(-291, 136, 13)
      node(-237, 136, 13)
    }
    const x = pr ? -184 : -244
    const width = [366, 224, 309][i]
    box(c, x, -10, width * t, 20, 10, '#ffffff80')
    box(c, x + width + 23, -10, 91 * t, 20, 10, '#ffffff2e')
    c.restore()
  }
  c.restore()
}
