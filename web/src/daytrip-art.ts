import { blend, box, disc, font, label, linear, rule, shade, type Context, type Paint } from './motion-paint'

export const cream = '#fff8e7'
export const lemon = '#eaff61'
export const navy = '#151233'
export const coral = '#ff684c'
export const cyan = '#60f7eb'

export function shape(c: Context, path: string, fill: Paint, edge?: Paint, weight = 1) {
  const p = new Path2D(path)
  c.fillStyle = fill
  c.fill(p)
  if (edge) {
    c.lineWidth = weight
    c.strokeStyle = edge
    c.stroke(p)
  }
}

export function line(c: Context, path: string, color: Paint, weight: number) {
  c.strokeStyle = color
  c.lineWidth = weight
  c.stroke(new Path2D(path))
}

export function layer(c: Context, x: number, y: number, scale: number, draw: () => void, alpha = 1) {
  if (alpha <= 0 || scale <= 0) return
  c.save()
  c.translate(x, y)
  c.scale(scale, scale)
  c.globalAlpha *= Math.min(1, alpha)
  draw()
  c.restore()
}

export function random(seed: number) {
  return () => {
    seed = Math.imul(1664525, seed) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}

export function mix(a: string, b: string, t: number) {
  return '#' + [1, 3, 5].map(i => Math.round(blend(
    parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), t,
  )).toString(16).padStart(2, '0')).join('')
}

export function split(text: string, proportion = .5) {
  const words = text.trim().split(/\s+/)
  if (words.length < 2) return [text]
  const target = text.length * proportion
  let best = 1
  for (let i = 2; i < words.length; i++) {
    if (Math.abs(words.slice(0, i).join(' ').length - target) <
      Math.abs(words.slice(0, best).join(' ').length - target)) best = i
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')]
}

export function type(c: Context, text: string, x: number, y: number, size: number, color: Paint, weight = 600, width = 1920, center = false, tracking = -.011) {
  font(c, size, weight, tracking)
  label(c, text, x, y, width, color, center)
}

export function mono(c: Context, text: string, x: number, y: number, size: number, color: Paint, center = false, spacing = 0) {
  c.font = '500 ' + size + 'px Plex, monospace'
  c.letterSpacing = spacing + 'px'
  label(c, text, x, y, 1920, color, center)
}

export function pin(c: Context, r: number, accent: string, point = 1) {
  layer(c, 0, 0, r / 100, () => {
    const y = 100 + point * 54
    const d = 'M-78 62 A100 100 0 1 1 78 62 Q46 ' + (94 + 17 * point) + ' 12 ' + (y - 5 * point) +
      ' Q0 ' + (y + 5 * point) + ' -12 ' + (y - 5 * point) + ' Q-46 ' + (94 + 17 * point) + ' -78 62Z'
    shape(c, d, linear(c, -33, -100, 66, 235, shade(accent, .33), accent, shade(accent, -.12)), '#ffffff81', 2.1)
  })
}

export function logo(c: Context, x: number, y: number, size: number, accent: string) {
  layer(c, x, y, size / 100, () => {
    pin(c, 45, accent)
    disc(c, 0, 0, 26, navy)
    disc(c, 0, 0, 14, lemon)
    rule(c, -34, 5, 34, 5, accent, 6)
    rule(c, -28, 15, 28, 15, accent, 5)
  })
}

export function tower(c: Context, x: number, base: number, scale: number, accent: string) {
  layer(c, x, base, scale, () => {
    const towerInk = '#282050'
    const steel = '#56448b'
    const light = '#ffceb5'
    shape(c, 'M-65 0 Q-22 -263 -17 -576 L17 -576 Q21 -263 65 0Z', '#372967')
    shape(c, 'M-17 0 L-7 -575 L6 -575 L19 0Z', towerInk)
    for (let i = 0; i < 28; i++) {
      const y = -i * 20
      const w = 17 + 48 * (1 - i / 28) ** 2
      rule(c, -w, y, w, y, towerInk, 4)
      for (let j = -1; j < 2; j++) {
        const a = w * (j * 2 - 1) / 3
        const b = w * (j * 2 + 1) / 3
        rule(c, a, y, b * .96, y - 20, j === -1 ? '#ed9384' : steel, 2.5)
        rule(c, b, y, a * .96, y - 20, j === -1 ? light : '#8e7ec1', 2.2)
      }
    }
    for (const s of [-1, 1]) {
      line(c, 'M' + 65 * s + ' 0 Q' + 22 * s + ' -263 ' + 17 * s + ' -576', s < 0 ? light : towerInk, 5)
      rule(c, s * 20, 0, s * 5, -552, towerInk, 3.5)
    }
    box(c, -11, -688, 22, 130, 3, towerInk)
    box(c, -5, -762, 10, 105, 3, '#332860')
    rule(c, 0, -746, 0, -820, towerInk, 4)
    for (let i = 0; i < 17; i++) {
      const y = -598 - i * 11
      const w = 14 - .63 * i
      rule(c, -w, y, w, y, i % 3 ? steel : light, 3)
    }
    for (const [y, w] of [[-555, 36], [-433, 59]]) {
      layer(c, 0, y, w / 60, () => {
        shape(c, 'M-29 44 L-60 -29 L-47 -34 L47 -34 L60 -29 L29 44Z', towerInk)
        shape(c, 'M-48 0 L48 0 L43 12 L-43 12Z', accent)
        for (let i = -10; i <= 10; i++) rule(c, i * 5, -22, i * 4.6, -10, light, 2.6)
        rule(c, -58, -29, 58, -29, cream, 4)
        rule(c, -36, 30, 36, 30, '#7963b6', 5)
        rule(c, -49, 0, 49, 0, cream, 3)
      })
    }
    disc(c, 0, -820, 4.5, '#ff6146')
  })
}

export function pagoda(c: Context, x: number, base: number, scale: number) {
  layer(c, x, base, scale, () => {
    const dark = '#171137'
    const tile = '#32224c'
    rule(c, 0, -463, 0, -645, dark, 5)
    for (let i = 0; i < 9; i++) {
      const w = 14 - i * .65
      rule(c, -w, -531 - i * 9, w, -531 - i * 9, '#492453', 5)
    }
    disc(c, 0, -624, 5, '#ffbe5a')
    disc(c, 0, -636, 3, '#ffbe5a')
    for (let i = 4; i >= 0; i--) {
      layer(c, 0, -89 * i, 1 - i * .075, () => {
        box(c, -103, -107, 206, 108, 0, '#b33245')
        for (let j = -3; j <= 3; j++) {
          box(c, j * 28 - 12, -81, 24, 70, 0, j % 2 ? '#5d2040' : '#ff7942')
          for (let k = 0; k < 3; k++) box(c, j * 28 - 10 + k * 7, -61, 5, 37, 0, j % 2 ? '#ffb052' : '#ffe8a0')
        }
        box(c, -121, -27, 242, 9, 0, dark)
        for (let j = -10; j <= 10; j++) rule(c, j * 12, -24, j * 12, -1, dark, 3)
        box(c, -128, -9, 256, 12, 0, '#f55536')
        box(c, -124, -2, 248, 10, 0, dark)
        shape(c, 'M-185 -117 Q-132 -99 -89 -120 L0 -166 L89 -120 Q132 -99 185 -117 L117 -72 L-117 -72Z', dark)
        for (let k = -7; k <= 7; k++) box(c, 18 * k - 6, -91, 12, 14, 1, '#df4930')
        shape(c, i === 4 ? 'M-185 -119 Q-108 -108 -19 -218 L0 -243 L19 -218 Q108 -108 185 -119 Q88 -82 0 -89 Q-88 -82 -185 -119Z'
          : 'M-185 -119 Q-118 -106 -67 -157 L67 -157 Q118 -106 185 -119 Q88 -82 0 -89 Q-88 -82 -185 -119Z', tile)
        line(c, 'M-186 -120 Q-147 -86 0 -90 Q147 -86 186 -120', '#ff7747', 6)
        line(c, 'M-185 -125 Q-149 -94 0 -96 Q149 -94 185 -125', '#ffbb64', 2)
        for (const s of [-1, 1]) {
          rule(c, s * 164, -107, s * 164, -84, '#cc4a38', 2)
          disc(c, s * 164, -82, 4, '#ffb258')
        }
      })
    }
  })
}
