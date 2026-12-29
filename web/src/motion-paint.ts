import type { Scene } from './model'

export type Context = CanvasRenderingContext2D
export type Paint = string | CanvasGradient

export const paper = '#fcfbf8'
export const mist = '#c1c3ca'
export const blend = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (x: number) => Math.min(1, Math.max(0, x))

// The camera and entrance curves from the package's Pro Max geometry.
export const glide = (u: number) => u ** 3 * (10 + u * (6 * u - 15))
export const seat = (u: number) => 1 - (1 - u) ** 4
export const ramp = (t: number, from: number, to: number, ease = glide) => ease(clamp((t - from) / (to - from)))

export function shade(hex: string, white: number) {
  const values = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  return '#' + values.map(v => Math.round(blend(v, white < 0 ? 0 : 255, Math.abs(white))).toString(16).padStart(2, '0')).join('')
}

export function visibleAccent(hex: string) {
  if (!/^#[\da-f]{6}$/i.test(hex)) return '#ff8537'
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  const level = .213 * r + .715 * g + .072 * b
  return level < 148 ? shade(hex, (148 - level) / (255 - level)) : hex
}

export function linear(c: Context, x: number, y: number, w: number, h: number, ...colors: string[]) {
  const g = c.createLinearGradient(x, y, x + w, y + h)
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  return g
}

export function halo(c: Context, x: number, y: number, rx: number, ry: number, color: string, opacity: number) {
  if (opacity <= 0) return
  c.save()
  c.translate(x, y)
  c.scale(rx, ry)
  c.globalAlpha *= opacity
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
  g.addColorStop(0, color)
  g.addColorStop(.42, color + '65')
  g.addColorStop(1, color + '00')
  c.fillStyle = g
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}

export function box(c: Context, x: number, y: number, w: number, h: number, radius: number, fill: Paint, edge?: Paint, line = 1.5) {
  c.beginPath()
  c.roundRect(x, y, w, h, radius)
  c.fillStyle = fill
  c.fill()
  if (edge) {
    c.strokeStyle = edge
    c.lineWidth = line
    c.stroke()
  }
}

export function stroke(c: Context, color: Paint, width: number) {
  c.lineWidth = width
  c.strokeStyle = color
  c.stroke()
}

export function rule(c: Context, x: number, y: number, x1: number, y1: number, color: Paint, width = 1.5) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(x1, y1)
  stroke(c, color, width)
}

export function disc(c: Context, x: number, y: number, r: number, fill: Paint) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = fill
  c.fill()
}

export function font(c: Context, size: number, weight = 545, tracking = -.022) {
  c.font = weight + ' ' + size + 'px Inter, sans-serif'
  c.letterSpacing = tracking * size + 'px'
}

export function label(c: Context, text: string, x: number, y: number, maxWidth: number, color: Paint, center = false) {
  c.fillStyle = color
  c.textAlign = center ? 'center' : 'left'
  c.fillText(text, x, y, maxWidth)
}

export function shorten(c: Context, text: string, width: number) {
  if (c.measureText(text).width <= width) return text
  const chars = Array.from(text)
  let count = Math.min(chars.length, 100)
  while (count > 0 && c.measureText(chars.slice(0, count).join('') + '…').width > width) count--
  return chars.slice(0, count).join('') + '…'
}

function split(c: Context, words: string[], width: number) {
  const lines: string[] = []
  let row = ''
  for (const word of words) {
    const candidate = row ? row + word : word.trimStart()
    if (row && c.measureText(candidate).width > width) {
      lines.push(row)
      row = word.trimStart()
    } else row = candidate
  }
  if (row) lines.push(row)
  return lines
}

// Find the narrowest measure that keeps the lines balanced, even on a one-word headline.
export function compose(c: Context, value: string, width: number, size: number, weight: number, rows: number, face = font) {
  face(c, size, weight, weight > 500 ? -.035 : -.012)
  const text = value.replace(/\s+/g, ' ').trim()
  const words = text.split(/(?= )/).flatMap(word => {
    if (rows === 1 || c.measureText(word).width < width * 1.3) return [word]
    const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    return Array.from(graphemes.segment(word), part => part.segment)
  })
  const longest = Math.max(...words.map(w => c.measureText(w.trim()).width))
  let lo = longest
  let hi = Math.max(lo, width)
  const initial = split(c, words, hi).length
  const target = Math.min(rows, initial)
  if (initial > rows) hi = c.measureText(text).width
  for (let i = 0; target > 1 && i < 10; i++) {
    const middle = (lo + hi) / 2
    if (split(c, words, middle).length <= target) hi = middle
    else lo = middle
  }
  const lines = split(c, words, hi)
  const scale = Math.min(1, width / Math.max(1, ...lines.map(s => c.measureText(s).width)))
  return { lines, size: Math.floor(size * scale), weight }
}

export function copy(c: Context, scene: Scene, accent: string, age: number, x: number, y: number, width: number, size: number, centered = false) {
  const compact = size <= 90
  const title = compose(c, scene.headline, width, size, 605, compact ? 1 : centered ? 2 : 3)
  const stat = scene.kind === 'result' && /^[\d,.]+ stars?$/i.test(scene.caption)
  const body = compose(c, scene.caption, Math.min(width, compact ? 1620 : 1370), stat ? 78 : compact ? 39 : 46, 445, centered ? 2 : 4)
  const lead = title.size * 1.06
  const gap = body.lines.length && title.lines.length ? (compact ? 16 : 34) : 0
  let top = y - (title.lines.length * lead + gap + body.size * 1.24 * body.lines.length) / 2
  const offset = centered ? .5 : 0
  font(c, title.size, title.weight, -.035)
  let n = 0
  const count = title.lines.join(' ').split(' ').length
  for (const [row, line] of title.lines.entries()) {
    const start = x - c.measureText(line).width * offset
    const parts = /[\u0590-\u08ff]/.test(line) ? [line] : line.split(' ')
    let before = ''
    parts.forEach((word, index) => {
      const u = ramp(age, n * .23 / count, .49 + n * .23 / count, seat)
      const last = title.lines.length === 1 ? index === parts.length - 1 : row === title.lines.length - 1
      const ink = last ? linear(c, start, top, 0, lead, shade(accent, .28), accent) : paper
      c.save()
      c.globalAlpha *= u
      label(c, word, start + c.measureText(before).width, top + lead * .49 + (1 - u) * 60, width, ink)
      c.restore()
      before += word + ' '
      n++
    })
    top += lead
  }
  top += gap
  font(c, body.size, body.weight, -.012)
  body.lines.forEach((line, index) => {
    const u = ramp(age, .12 + index * .055, .61 + index * .055, seat)
    c.save()
    c.globalAlpha *= u
    label(c, line, x, top + body.size * .6 + (1 - u) * 28, width, stat ? paper : mist, centered)
    c.restore()
    top += body.size * 1.24
  })
}
