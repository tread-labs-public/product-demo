import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'

const types = {
  '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.vtt': 'text/vtt; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webm': 'video/webm',
}

export function originFor(host, configured) {
  if (!host || !/^(?:[a-z0-9.-]+|\[::1\])(?::\d{1,5})?$/i.test(host)) return
  const local = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(host)
  try {
    const origin = new URL((local ? 'http://' : 'https://') + host).origin
    if (configured && origin !== new URL(configured).origin) return
    return origin
  } catch {
    return
  }
}

export function byteRange(header, size) {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header)
  if (!match || !(match[1] || match[2])) return false
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  return start <= end && start < size ? { start, end } : false
}

export async function serve(req, res, url, dir) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
  const path = ['/', '/studio', '/studio/', '/examples', '/examples/'].includes(url.pathname) ? '/index.html' : url.pathname
  const mime = types[extname(path)]
  if (!mime || !/^\/(?:[\w-]+\/)*[\w-]+(?:\.en)?\.[a-z0-9]+$/.test(path)) return res.writeHead(404).end()
  const file = join(dir, path)
  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) return res.writeHead(404).end()
  const { size } = info
  const range = byteRange(req.headers.range, size)
  if (range === false) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end()
  const { start, end } = range || { start: 0, end: size - 1 }
  res.setHeader('Content-Type', mime)
  res.setHeader('Content-Length', end - start + 1)
  res.setHeader(
    'Cache-Control',
    path.startsWith('/assets/')
      ? 'public,max-age=31536000,immutable'
      : path === '/index.html'
        ? 'no-cache'
        : 'public,max-age=3600',
  )
  res.setHeader('Accept-Ranges', 'bytes')
  if (range) {
    res.statusCode = 206
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size)
  }
  if (req.method === 'HEAD' || !size) return res.end()
  await pipeline(createReadStream(file, { start, end }), res)
}
