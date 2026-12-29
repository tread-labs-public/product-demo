import type { Film, Scene } from './model.ts'
import { box, compose, disc, halo, ramp, rule, seat, shorten, stroke, type Context } from './motion-paint.ts'
import { paths } from './motion-source.ts'
import { readable, scratchDesign, type ScratchDesign } from './scratch.ts'

function move(c: Context, design: ScratchDesign, progress: number, distance: number) {
  const { travel } = design
  if (travel === 'in' || travel === 'out') {
    const zoom = Math.exp((travel === 'in' ? 1 : -1) * progress * distance / 1400)
    c.scale(zoom, zoom)
  } else if (travel === 'left' || travel === 'right') {
    c.translate(progress * distance * (travel === 'left' ? -1 : 1), 0)
  } else if (travel !== 'fade') {
    c.translate(0, progress * distance * (travel === 'up' ? -1 : 1))
  }
}

function backdrop(c: Context, design: ScratchDesign, progress: number) {
  const { background, accent, secondary, align, outline } = design
  c.fillStyle = background
  c.fillRect(0, 0, 1920, 1080)
  if (design.textOnly) return
  c.save()
  c.translate(960, 540)
  move(c, design, progress - 2, 42)
  if (align === 'right') c.scale(-1, 1)
  if (design.gradient) {
    halo(c, 830, -410, 1570, 1180, accent, .55)
    halo(c, -800, 530, 1510, 1080, secondary, .4)
  }
  if (design.grid || design.dots) {
    const ink = readable(accent, background, 2)
    for (let i = -13; i <= 13; i++) {
      if (design.grid) {
        rule(c, i * 96, -864, i * 96, 864, ink + '20')
        rule(c, -1248, i * 96, 1248, i * 96, ink + '20')
      }
      if (design.dots) {
        for (let j = -9; j <= 9; j++) disc(c, i * 96, j * 96, 4, ink + '4d')
      }
    }
  }
  if (design.waves) {
    for (let i = 0; i < 13; i++) {
      c.beginPath()
      c.moveTo(-1300, 674 - i * 21)
      c.bezierCurveTo(-260, 220 - i * 12, 170, 1010 - i * 35, 1340, 38 - i * 12)
      stroke(c, (i === 12 ? accent : secondary) + (i === 12 ? '88' : '3b'), i === 12 ? 4 : 2)
    }
  }
  if (design.circles || design.blocks) {
    for (const side of [1, -1]) {
      c.save()
      c.translate(side * 928, -side * 524)
      const color = side === 1 ? accent : secondary
      if (design.circles) {
        for (const r of outline ? [249, 302, 355] : [302]) {
          c.beginPath()
          c.arc(0, 0, r, 0, 2 * Math.PI)
          if (outline) stroke(c, color, 4)
          else {
            c.fillStyle = color
            c.fill()
          }
        }
      }
      if (design.blocks) {
        c.rotate(Math.PI / 6)
        if (design.circles) c.translate(-side * 338, side * 22)
        box(c, -177, -177, 354, 354, design.rounded ? 60 : 0, outline ? 'transparent' : color, color, 5)
      }
      c.restore()
    }
  }
  c.restore()
}

function typeface(design: ScratchDesign, title: boolean) {
  return (c: Context, size: number, weight = 450) => {
    const mono = design.family.startsWith('Plex')
    const tracking = title && design.spaced ? .065 : mono ? -.02 : title ? -.038 : -.012
    c.font = (title && design.italic ? 'italic ' : '') + weight + ' ' + size + 'px ' + design.family
    c.letterSpacing = size * tracking + 'px'
  }
}

function words(c: Context, scene: Scene, design: ScratchDesign, age: number, leaving: number, compact: boolean) {
  const { align, background } = design
  const centered = align === 'center'
  const stacked = centered && compact
  const width = compact && !stacked ? 771 : 1590
  const title = typeface(design, true)
  const caption = typeface(design, false)
  const headline = design.uppercase ? scene.headline.toUpperCase() : scene.headline
  const heading = compose(c, headline, width, (stacked ? 92 : compact ? 127 : 184) * design.size,
    design.weight, stacked ? 1 : centered ? 2 : 3, title)
  const body = compose(c, scene.caption, Math.min(width, stacked ? 1550 : 1330), stacked ? 42 : 52, 450, compact && !stacked ? 4 : 3, caption)
  const lead = heading.size * 1.09
  const gap = stacked ? 18 : 40
  const height = lead * heading.lines.length + gap + body.size * 1.26 * body.lines.length
  const scale = Math.min(1, (stacked ? 270 : 822) / height)
  const ink = design.ink
  const accent = readable(design.accent, background, 3.35)
  const origin = centered ? 0 : align === 'left' ? -.5 : .5

  c.save()
  c.translate(centered ? 960 : align === 'left' ? 113 + width / 2 : 1807 - width / 2, stacked ? 189 : 540)
  move(c, design, leaving, compact ? 156 : 214)
  c.scale(scale, scale)
  let y = -height / 2
  function line(text: string, step: number, delay: number, color: string, stagger = false) {
    const length = c.measureText(text).width
    const x = origin * (width - length)
    const staged = stagger && design.travel !== 'fade' && !/[\u0590-\u08ff]/.test(text)
    const parts = staged ? text.split(' ') : [text]
    let prefix = ''
    c.fillStyle = color
    for (const [i, word] of parts.entries()) {
      const start = delay + .14 * i / parts.length
      const enter = ramp(age, start, start + .56, seat)
      const offset = staged ? c.measureText(prefix).width + (c.measureText(word).width - length) / 2 : 0
      c.save()
      c.globalAlpha *= enter * (1 - leaving)
      move(c, design, enter - 1, compact ? 119 : 182)
      c.fillText(word, x + offset, y + step / 2, width)
      c.restore()
      prefix += word + ' '
    }
    y += step
  }
  title(c, heading.size, heading.weight)
  heading.lines.forEach((text, i) => {
    const emphasis = !design.coloredText && i === heading.lines.length - 1
    line(text, lead, .095 * i, emphasis ? accent : ink, heading.lines.length === 1)
  })
  y += gap
  caption(c, body.size, body.weight)
  const captionColor = design.coloredText ? readable(design.accent, background) : ink
  body.lines.forEach((text, i) => line(text, body.size * 1.26, .14 + heading.lines.length * .055 + .05 * i, captionColor))
  c.restore()
}

function sourcePath(c: Context, design: ScratchDesign, parts: string[], age: number, press: number, focus: number) {
  const ink = design.ink
  const accent = readable(design.accent, design.background)
  const face = typeface(design, false)
  const step = 126
  const depth = parts.length - 1
  const inset = 76
  const labels = parts.map((part, i) => {
    face(c, i === depth ? 62 : 48, i === depth ? design.weight : 450)
    const text = shorten(c, part, 768 - inset * i)
    return { text, right: 39 + i * inset + c.measureText(text).width }
  })
  const width = Math.max(...labels.map(label => label.right))
  const size = design.align === 'center' ? Math.min(1.42, 1070 / width) : 1
  c.scale(size, size)
  c.translate(-width / 2, -step * depth / 2)
  labels.forEach(({ text }, i) => {
    const active = i === depth
    const enter = ramp(age, .08 * i, .08 * i + .49, seat)
    c.save()
    c.translate(i * inset, i * step)
    c.globalAlpha *= enter * (active ? 1 : 1 - focus * .53)
    if (i) {
      c.beginPath()
      c.moveTo(-inset, 23 - step)
      c.lineTo(-inset, -21)
      c.quadraticCurveTo(-inset, 0, 21 - inset, 0)
      c.lineTo(-24, 0)
      stroke(c, accent + '95', 3)
    }
    move(c, design, enter - 1, 44)
    if (active) c.scale(1 - press * .045, 1 - press * .045)
    const radius = 11 + (active ? focus * 6 : 0)
    if (design.blocks) box(c, -radius, -radius, 2 * radius, 2 * radius, 1, accent)
    else disc(c, 0, 0, radius, accent)
    face(c, active ? 62 : 48, active ? design.weight : 450)
    c.fillStyle = active ? accent : ink
    c.fillText(text, 39, 0)
    c.restore()
  })
}

function itinerary(scenes: Scene[]) {
  if (!/\broute\b/i.test(scenes[2].headline) || !/\b(order|shorter|optimi[sz]e)\b/i.test(scenes[2].headline + ' ' + scenes[2].caption)) return
  const stops = scenes[0].caption.split(/[.,·]/).map(s => s.trim()).filter(Boolean)
  if (stops.length === 3 && stops.every(s => s.length <= 15)) return stops
}

function route(c: Context, design: ScratchDesign, stops: string[], age: number, press: number, focus: number) {
  const horizontal = design.align === 'center'
  const color = readable(design.accent, design.background, 3.35)
  const span = horizontal ? 502 : 273
  const bend = (1 - focus) * (horizontal ? 115 : 152)
  const face = typeface(design, false)
  c.save()
  if (!horizontal) c.rotate(Math.PI / 2)
  for (const side of [-1, 1]) {
    c.beginPath()
    c.moveTo(side * span, bend)
    c.bezierCurveTo(side * (span - 2 * bend), bend, side * (span / 2 + bend), -bend, 0, -bend)
    stroke(c, color, design.outline ? 3 : 7)
  }
  c.restore()
  stops.forEach((stop, i) => {
    const u = ramp(age, i * .09, i * .09 + .42, seat)
    const x = (i - 1) * span, y = i === 1 ? -bend : bend
    c.save()
    c.translate(horizontal ? x : -y, horizontal ? y : x)
    c.globalAlpha *= u
    const scale = u * (i === 1 ? 1 - press * .2 : 1)
    c.scale(scale, scale)
    if (design.blocks) box(c, -26, -26, 52, 52, 3, color)
    else disc(c, 0, 0, 28, color)
    disc(c, 0, 0, 11, design.background)
    face(c, 56, design.weight)
    c.textAlign = horizontal ? 'center' : 'left'
    c.fillStyle = design.ink
    c.fillText(stop, horizontal ? 0 : 53, horizontal ? 86 : 0, horizontal ? 415 : 228)
    c.restore()
  })
}

function product(c: Context, film: Film, design: ScratchDesign, age: number[], shot?: HTMLImageElement) {
  if (design.textOnly || age[1] < -.3 || age[3] > .15) return false
  const stops = shot ? undefined : itinerary(film.plan.scenes)
  const path = shot || stops ? '' : paths(film).featured
  if (!shot && !path && !stops) return false
  const parts = path.split('/')
  const reveal = ramp(age[1] + .22, 0, .6, seat)
  const leaving = ramp(age[3], -.36, .11)
  // The press stays on the soundtrack's tap, even when the brief changes the speed of the entrances.
  const frames = (age[2] * design.speed - .65) * 30
  const press = ramp(frames, -2, 0) - ramp(frames, 0, 4)
  const focus = ramp(frames, 2, 20, seat)
  const centered = design.align === 'center'
  c.save()
  c.translate(centered ? 960 : design.align === 'left' ? 1398 : 522, centered ? 670 : 540)
  move(c, design, reveal - 1 + leaving, 334)
  c.globalAlpha *= reveal * (1 - leaving)
  const zoom = design.travel === 'out' ? 1 - .072 * focus : design.travel === 'fade' ? 1 : .93 + .07 * focus
  c.scale(zoom, zoom)
  if (shot) {
    const scale = Math.min((centered ? 1540 : 877) / shot.naturalWidth, (centered ? 625 : 865) / shot.naturalHeight)
    const width = shot.naturalWidth * scale, height = shot.naturalHeight * scale
    c.imageSmoothingQuality = 'high'
    c.drawImage(shot, -width / 2, -height / 2, width, height)
  } else if (stops) {
    route(c, design, stops, age[1] + .22, press, focus)
  } else {
    sourcePath(c, design, parts.length <= 4 ? parts : [parts[0], '…', ...parts.slice(-2)], age[1] + .22, press, focus)
  }
  c.restore()
  return true
}

export function drawScratch(c: Context, film: Film, time: number, image?: HTMLImageElement) {
  const { scenes, styleBrief, accent } = film.plan
  const design = { ...scratchDesign(typeof styleBrief === 'string' ? styleBrief : '') }
  if (/^#[\da-f]{6}$/i.test(accent)) {
    if (design.secondary === design.accent) design.secondary = accent
    design.accent = accent
  }
  const age = scenes.map(scene => {
    const start = time
    time -= scene.seconds
    return start / design.speed
  })
  c.save()
  c.setTransform(c.canvas.width / 1920, 0, 0, c.canvas.height / 1080, 0, 0)
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  backdrop(c, design, age.reduce((sum, t) => sum + ramp(t, -.42, .5), -1))
  c.textAlign = 'left'
  const media = product(c, film, design, age, image?.naturalWidth && image.naturalHeight ? image : undefined)
  c.textAlign = 'center'
  scenes.forEach((scene, i) => {
    const entrance = age[i] + (i === 0 ? .095 : .07)
    const exit = i < scenes.length - 1 ? ramp(age[i + 1], -.36, .09) : 0
    if (entrance > 0 && exit < 1) words(c, scene, design, entrance, exit, media && (i === 1 || i === 2))
  })
  c.restore()
}
