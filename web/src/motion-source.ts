import type { Film, Source } from './model'
import type { Context } from './motion-paint'
import { blend, box, disc, font, halo, label, linear, mist, paper, ramp, rule, seat, shade, shorten, stroke } from './motion-paint.ts'

function branch(c: Context, x: number, y: number, size: number, ink: string) {
  c.save()
  c.translate(x, y)
  c.scale(size / 48, size / 48)
  c.beginPath()
  c.moveTo(-12, -10)
  c.lineTo(-12, 10)
  c.moveTo(-12, 10)
  c.bezierCurveTo(-11, -3, 11, 6, 12, -8)
  stroke(c, ink, 4.5)
  for (const [dx, dy] of [[-12, -15], [-12, 15], [12, -13]]) {
    c.beginPath()
    c.arc(dx, dy, 5.5, 0, Math.PI * 2)
    stroke(c, ink, 4.5)
  }
  c.restore()
}

function topics(source: Source) {
  const seen = new Set<string>()
  return [source.language, ...source.topics].filter(value => {
    const key = value.toLowerCase()
    if (!value || seen.has(key) || value.length > 34 || !/^[\p{L}\d +#.-]+$/u.test(value)) return false
    seen.add(key)
    return true
  })
}

export function paths(film: Film) {
  const details = film.plan.scenes[2].caption
  const files = film.source.files.filter(path => /^[\p{L}\d _./-]+$/u.test(path)
    && !/(?:^|\/)\.|secret|credential|password|token|[\w-]{32,}|\.lock$/i.test(path))
  const phrase = film.plan.scenes[2].headline + ' ' + details
  const terms = new Set(phrase.toLowerCase().match(/[\p{L}\d]{4,}/gu))
  let featured = ''
  let best = -1
  for (const path of files) {
    if (path === details) return { featured: path, files }
    const tokens = path.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/[\p{L}\d]{4,}/gu)
    const hits = tokens?.filter(token => terms.has(token)).length || 0
    const priority = /^(src|app|lib|packages?|examples)\//i.test(path) ? 3 : Number(path.includes('/'))
    const score = hits * 5 + priority + Number(/\.(tsx?|jsx?|mjs|py|go|rs|java|vue|swift)$/i.test(path))
    if (score > best) {
      featured = path
      best = score
    }
  }
  return { featured, files }
}

function fileList(c: Context, files: string[], accent: string, age: number) {
  const entries = new Set<string>()
  for (const path of files) {
    if (/^[\p{L}\d_-][\p{L}\d_ .-]{0,55}(\/|$)/u.test(path)) {
      entries.add(path.replace(/\/.*/, '/'))
    }
    if (entries.size === 7) break
  }
  let i = 0
  for (const entry of entries) {
    c.save()
    const u = ramp(age, i * .055, i * .055 + .4, seat)
    c.translate(43, 145 + i * 76 + 30 * (1 - u))
    c.globalAlpha *= u
    const folder = entry.endsWith('/')
    if (i === 0) box(c, -24, -33, 355, 66, 11, accent + '18')
    if (folder) {
      box(c, 0, -14, 18, 14, 4, accent)
      box(c, 0, -10, 34, 24, 4, shade(accent, -.16))
      box(c, 0, -6, 34, 20, 4, accent)
    } else {
      box(c, 3, -15, 24, 30, 4, '#ffffff08', '#b4b6bf', 2.5)
      for (const y of [-4, 4]) rule(c, 10, y, 20, y, '#b4b6bf', 2)
    }
    font(c, 30, 465, -.01)
    label(c, shorten(c, entry.replace(/\/$/, ''), 262), 56, 0, 262, folder ? paper : mist)
    c.restore()
    i++
  }
}

function tree(c: Context, path: string, accent: string, width: number, age: number, focus: number) {
  const pieces = path.split('/')
  const nodes = pieces.length > 4 ? [pieces[0], '…', ...pieces.slice(-2)] : pieces
  const distance = 75 + 6 * focus
  c.save()
  c.translate(86, 390 - (nodes.length - 1) * distance / 2)
  nodes.forEach((part, i) => {
    const last = i === nodes.length - 1
    const u = ramp(age, .18 + .095 * i, .77 + .095 * i, seat)
    c.save()
    c.globalAlpha *= u
    c.translate(63 * i, distance * i)
    if (i) {
      c.beginPath()
      c.moveTo(-63, -distance + 23)
      c.lineTo(-63, -18)
      c.quadraticCurveTo(-63, 0, -46, 0)
      c.lineTo(-22, 0)
      stroke(c, accent + '86', 2.5)
    }
    c.translate(30 * (1 - u), 0)
    if (last) {
      box(c, -13, -17, 26, 34, 4, accent + '26', accent, 3)
      rule(c, -5, -4, 5, -4, accent, 2.5)
      rule(c, -5, 4, 5, 4, accent, 2.5)
    } else {
      box(c, -16, -15, 19, 16, 4, accent)
      box(c, -16, -10, 36, 25, 4, accent)
    }
    const available = width - 190 - i * 63
    font(c, (last ? 54 : 43) + 10 * focus, last ? 585 : 470)
    label(c, shorten(c, part, available), 43, 0, available, last ? paper : mist)
    c.restore()
  })
  c.restore()
}

function overview(c: Context, source: Source, accent: string, width: number, age: number, featured: string, focus: number) {
  const [language, ...tags] = topics(source)
  const title = language || (featured ? 'Project files' : 'Repository')
  halo(c, width * .8, 125, width, 570, accent, .095)
  font(c, 61, 610, -.03)
  label(c, shorten(c, title, width - 120), 60, 183, width - 120, paper)
  const tagList = tags.length ? tags : [source.fullName.split('/')[0]]
  let x = 60
  font(c, 32, 525, -.02)
  for (const [index, tag] of tagList.slice(0, 4).entries()) {
    const text = shorten(c, tag, width - 166)
    const w = c.measureText(text).width + 46
    if (x + w > width - 60) break
    c.save()
    const u = ramp(age, .38 + .07 * index, .8 + .07 * index, seat)
    c.globalAlpha *= u
    c.translate(x, 594 + 20 * (1 - u))
    box(c, 0, -29, w, 58, 29, accent + '14', accent + '38')
    label(c, text, w / 2, 0, w, shade(accent, .14), true)
    c.restore()
    x += w + 14
  }
  if (featured) tree(c, featured, accent, width, age, focus)
  else {
    branch(c, 129, 388, 138, accent)
    font(c, 67, 545)
    label(c, shorten(c, source.fullName, width - 310), 246, 390, width - 310, paper)
  }
}

function repository(c: Context, film: Film, accent: string, age: number, focus: number) {
  const { source } = film
  const { files, featured } = paths(film)
  const w = 1400, h = 680
  box(c, 0, 0, w, h, 34, linear(c, 0, 0, w, h, '#202125', '#101114', '#191a1e'), '#ffffff32', 2)
  c.save()
  c.clip()
  rule(c, 0, 96, w, 96, '#ffffff22')
  branch(c, 60, 49, 42, accent)
  font(c, 38, 555)
  label(c, shorten(c, source.fullName, 930), 104, 49, 930, paper)
  if (/^[a-f\d]{7,64}$/i.test(source.revision)) {
    font(c, 29, 480, .015)
    disc(c, 1092, 48, 7, accent)
    label(c, source.revision.slice(0, 7), 1114, 49, 144, mist)
  }
  const left = featured ? 395 * (1 - focus) : 0
  if (left) {
    c.save()
    c.globalAlpha *= 1 - focus
    c.translate(left - 395, 0)
    fileList(c, [featured, ...files], accent, age)
    c.restore()
    rule(c, left, 96, left, h, '#ffffff22')
  }
  c.translate(left, 0)
  overview(c, source, accent, w - left, age, featured, focus)
  c.restore()
}

function pointer(c: Context, x: number, y: number, frames: number) {
  const approach = ramp(frames, -16, 0)
  const leave = ramp(frames, 3, 10)
  if (!approach || leave === 1) return
  c.save()
  c.globalAlpha *= approach * (1 - leave)
  c.translate(x - (1 - approach) * 170 + leave * 24, y + (1 - approach) * 310 + leave * 85)
  const dip = 1 - .18 * ramp(frames, -1, 0) * (1 - ramp(frames, 2, 3))
  c.scale(dip, dip)
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(10, 58)
  c.lineTo(23, 43)
  c.lineTo(37, 67)
  c.lineTo(49, 60)
  c.lineTo(34, 36)
  c.lineTo(54, 33)
  c.closePath()
  c.fillStyle = paper
  c.fill()
  stroke(c, '#141418', 3)
  c.restore()
}

function expand(c: Context, x: number, y: number, accent: string, frames: number) {
  if (frames > 10) return
  c.save()
  c.globalAlpha *= 1 - ramp(frames, 2, 8)
  c.translate(x, y)
  const down = 1 - .045 * ramp(frames, 0, 2) * (1 - ramp(frames, 2, 5))
  c.scale(down, down)
  box(c, -33, -33, 66, 66, 17, frames < -3 ? '#292a2e' : shade(accent, -.68), frames < -3 ? '#ffffff38' : accent)
  for (let i = 0; i < 2; i++) {
    c.rotate(Math.PI)
    rule(c, 1, -14, 14, -14, paper, 3.6)
    rule(c, 14, -14, 14, -1, paper, 3.6)
    rule(c, 4, -4, 14, -14, paper, 3.6)
  }
  c.restore()
  pointer(c, x + 7, y + 8, frames)
}

export function screen(c: Context, film: Film, accent: string, age: number, detailAge: number, move: number, image?: HTMLImageElement) {
  const shot = image?.naturalWidth && image.naturalHeight ? image : undefined
  const w = shot?.naturalWidth || 1400
  const h = shot?.naturalHeight || 680
  const frames = (detailAge - Math.min(.65, film.plan.scenes[2].seconds * .42)) * 30
  const focus = ramp(frames, 2, 18, seat)
  const wide = Math.min(1550 / w, 696 / h)
  const side = Math.min(1040 / w, 795 / h) * (shot ? .88 : 1)

  // Travel in log zoom space, with the same interpolation for the pan as the package camera.
  const ratio = side / wide
  const k = Math.abs(1 - ratio) < .0001 ? move : (ratio ** move - 1) / (ratio - 1)
  const creep = ramp(age, .4, film.plan.scenes[1].seconds - .45) * (1 - move)
  const zoom = blend(wide, side, k) * (1 + (shot ? .2 : .055) * focus + .03 * creep)
  const width = w * zoom, height = h * zoom
  const x = blend(960, 1308, k) - width / 2
  const y = blend(652, 540, k) - height / 2
  halo(c, x + width * .5, y + height, width * .7, 95, '#000000', .66)
  c.save()
  c.translate(x, y)
  if (shot) {
    box(c, -10, -10, width + 20, height + 20, 16, '#111215', '#ffffff45', 2)
    c.imageSmoothingQuality = 'high'
    c.drawImage(shot, 0, 0, width, height)
  } else {
    c.scale(zoom, zoom)
    repository(c, film, accent, age, focus)
  }
  c.restore()
  const pixel = film.plan.style === 'pixel-ember'
  if ((pixel || film.plan.style === 'launch') && frames > 3) {
    c.save()
    c.globalAlpha *= ramp(frames, 3, 8) * (1 - ramp(frames, 21, 32))
    c.lineCap = 'butt'
    const gap = 24 + (1 - focus) * 40
    const arm = pixel ? 45 : 37
    const edge = pixel ? 12 : 3
    for (const dx of [-1, 1]) {
      for (const dy of [-1, 1]) {
        const px = x + width / 2 + dx * (width / 2 + gap)
        const py = y + height / 2 + dy * (height / 2 + gap)
        rule(c, px + dx * edge / 2, py, px - dx * arm, py, accent, edge)
        rule(c, px, py, px, py - dy * arm, accent, edge)
      }
    }
    c.restore()
  }
  const hand = shot ? [x + width + 47, y + 24] : [x + width - 62 * zoom, y + 48 * zoom]
  expand(c, hand[0], hand[1], accent, frames)
}
