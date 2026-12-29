import { layer, line, shape } from './daytrip-art'
import { box, type Context, type Paint } from './motion-paint'
import { drawPet } from './pawdex-pets'

export const ink = '#0e0f11'
export const surface = '#16181b'
export const raised = '#1e2024'
export const edge = '#2e3137'
export const primary = '#ebebeb'
export const secondary = '#c7cad1'
export const muted = '#9196a1'
export const mint = '#66ff99'
export const inverse = '#052e16'
export const loss = '#ff6680'
const pets = ['hamster', 'cat', 'dog'] as const

export function geist(c: Context, size: number, weight = 500, tracking = -.012) {
  c.font = weight + ' ' + size + 'px Geist, sans-serif'
  c.letterSpacing = tracking * size + 'px'
}

export function text(c: Context, value: string, x: number, y: number, size: number, fill: Paint, weight = 500,
  align: CanvasTextAlign = 'left', max = 1920, tracking = -.012) {
  geist(c, size, weight, tracking)
  c.fillStyle = fill
  c.textAlign = align
  c.fillText(value, x, y, max)
}

export function gain(c: Context, change: string, x: number, y: number, size: number, accent: string) {
  layer(c, x, y, size / 24, () => {
    const value = change.replace(/^\+/, '')
    geist(c, 24, 560)
    const w = c.measureText(value).width + 43
    box(c, 0, -18, w, 36, 8, accent + '24')
    line(c, 'M18 8V-7M11 0L18 -7L25 0', accent, 2.2)
    text(c, value, 33, 0, 24, accent, 560)
  })
}

export function paw(c: Context, x: number, y: number, size: number, color: Paint, inner: Paint) {
  layer(c, x, y, size / 64, () => {
    shape(c, 'M-23 11C-13-3 -7-10 0-10C7-10 13-3 23 11C31 23 21 34 10 30Q0 26-10 30C-21 34-31 23-23 11Z', color)
    for (const side of [-1, 1]) {
      for (const i of [0, 1]) {
        const toe = new Path2D()
        toe.ellipse(side * (i ? 25 : 9), i ? -9 : -22, i ? 6.7 : 7.5, i ? 9.5 : 10.8, side * (i ? .48 : .12), 0, 2 * Math.PI)
        c.fillStyle = color
        c.fill(toe)
      }
    }
    shape(c, 'M-15 20L-4 5L1 10L11 0L3 17L-3 12Z', inner)
  })
}

export function coin(c: Context, index: number, x: number, y: number, r: number, time: number) {
  if (r <= 0) return
  c.save()
  c.beginPath()
  c.roundRect(x - r, y - r, r * 2, r * 2, r * .36)
  c.clip()
  drawPet(c, pets[index], x, y, r, time)
  c.restore()
}
