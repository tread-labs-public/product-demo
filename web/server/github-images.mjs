import { basename, dirname, join } from 'node:path/posix'

const maxBytes = 2 * 1024 * 1024
const imageExtension = /\.(?:png|jpe?g|webp)$/i
const screenshot = /(?:^|[-_ /.])(?:screen[-_ ]?shots?|preview|dashboard|demo|screen|editor|interface|showcase|hero|ui)(?=$|[-_ /.0-9])/i
const decoration = /(?:badge|favicon|icon|logo|avatar|sponsor|banner|shield|donate|button)/i

function imageRank(path, linked) {
  const name = basename(path)
  if (decoration.test(name) || /(?:^|\/)(?:icons?|logos?|sponsors?|badges?)(?:\/|$)/i.test(path)) return 0
  if (!linked && !screenshot.test(path)) return 0
  let score = linked ? 5 : 0
  if (screenshot.test(path)) score += 2
  if (/(?:^|[-_ .])(?:editor|dashboard|interface|screen[-_ ]?shot|preview)(?:$|[-_ .0-9])/i.test(name)) score += 4
  if (/(?:^|\/)screenshots?\//i.test(path)) score += 2
  if (/(?:^|[-_ .])(?:annotated|overview|diagram|guide|schema|tests?|fixture)(?:$|[-_ .0-9])/i.test(name)) score -= 2
  return Math.max(score, 1)
}

function allowedSize(width, height) {
  return width >= 240 && height >= 120 && width <= 8192 && height <= 8192 && width * height <= 16_000_000
}

function jpegSize(bytes) {
  if (bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return
  for (let i = 2; i + 9 < bytes.length;) {
    if (bytes[i++] !== 0xff) return
    while (bytes[i] === 0xff) i++
    if (i + 8 >= bytes.length) return
    const marker = bytes[i++]
    const length = bytes.readUInt16BE(i)
    if (length < 2 || i + length > bytes.length || marker === 0xda) return
    if ([0xc0, 0xc1, 0xc2].includes(marker) && length >= 8) {
      return [bytes.readUInt16BE(i + 5), bytes.readUInt16BE(i + 3)]
    }
    i += length
  }
}

function webpSize(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'RIFF' || bytes.toString('latin1', 8, 12) !== 'WEBP') return
  if (bytes.readUInt32LE(4) + 8 !== bytes.length) return
  for (let i = 12; i + 8 < bytes.length;) {
    const type = bytes.toString('latin1', i, i + 4)
    const size = bytes.readUInt32LE(i + 4)
    i += 8
    if (i + size > bytes.length) return
    if (type === 'VP8X') {
      if (size !== 10 || bytes[i] & 2) return
      if (!allowedSize(bytes.readUIntLE(i + 4, 3) + 1, bytes.readUIntLE(i + 7, 3) + 1)) return
    }
    if (type === 'VP8 ' && size >= 10 && bytes.readUIntBE(i + 3, 3) === 0x9d012a) {
      return [bytes.readUInt16LE(i + 6) & 0x3fff, bytes.readUInt16LE(i + 8) & 0x3fff]
    }
    if (type === 'VP8L' && size >= 5 && bytes[i] === 0x2f) {
      const dimensions = bytes.readUInt32LE(i + 1)
      return [(dimensions & 0x3fff) + 1, ((dimensions >>> 14) & 0x3fff) + 1]
    }
    i += size + (size % 2)
  }
}

function imageData(bytes) {
  if (bytes.length < 32) return
  let type
  let dimensions
  if (bytes.toString('hex', 0, 16) === '89504e470d0a1a0a0000000d49484452') {
    if (bytes.toString('hex', bytes.length - 8) !== '49454e44ae426082') return
    if (!bytes.includes('IDAT') || bytes.includes('acTL')) return
    type = 'png'
    dimensions = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)]
  } else if (bytes[0] === 0xff) {
    type = 'jpeg'
    dimensions = jpegSize(bytes)
  } else {
    type = 'webp'
    dimensions = webpSize(bytes)
  }
  if (!dimensions || !allowedSize(...dimensions)) return
  return `data:image/${type};base64,${bytes.toString('base64')}`
}

function readmeImages(readme, path, repo) {
  const paths = new Set()
  const images = /!\[[^\]\n]{0,256}\]\(\s*<?([^\s)>]{1,512})|<img\b[^>]{0,512}?\bsrc\s*=\s*["']([^"']{1,512})["']/gi
  for (const match of readme.matchAll(images)) {
    const src = (match[1] ?? match[2]).split(/[?#]/, 1)[0]
    if (!imageExtension.test(src)) continue
    try {
      const file = decodeURIComponent(src)
      if (/^https:\/\/raw\.githubusercontent\.com\//i.test(file)) {
        const [, , , owner, name, , ...tail] = file.split('/')
        if (`${owner}/${name}`.toLowerCase() === repo.toLowerCase()) paths.add(tail.join('/'))
      } else if (!/^(?:[a-z]+:|\/\/)/i.test(file)) {
        paths.add(file.startsWith('/') ? file.slice(1) : join(dirname(path), file))
      }
    } catch {
      // A malformed escape in one link should not hide the other images.
    }
  }
  return paths
}

export async function getScreenshot(client, repo, revision, files, readme, readmePath) {
  // A README can rank real files, but cannot supply a request URL or a revision.
  const linked = readmeImages(readme, readmePath, repo)
  const candidates = []
  for (const { path, size } of files) {
    if (size > maxBytes || !imageExtension.test(path)) continue
    const rank = imageRank(path, linked.has(path))
    if (rank) candidates.push({ path, rank })
  }
  candidates.sort((a, b) => b.rank - a.rank)
  for (const { path } of candidates.slice(0, 2)) {
    try {
      const bytes = await client.raw(repo, revision, path, { format: 'bytes', limit: maxBytes })
      const image = imageData(bytes)
      if (image) return image
    } catch {
      // A missing or oversized optional image must not block an import.
    }
  }
}
