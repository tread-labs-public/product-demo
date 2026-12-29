import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { originFor, serve } from './http.mjs'

// Public device client identifier. Self-hosted copies can supply their own.
process.env.GITHUB_CLIENT_ID ??= 'Ov23li7KitdcKaafbPCE'
const { handleGithub } = await import('./github.mjs')
const dev = process.argv.includes('--dev')
const port = Number(process.env.PORT || 4185)
const dir = fileURLToPath(new URL('../dist/', import.meta.url))
const server = createServer(async (req, res) => {
  try {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    if (!dev)
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "base-uri 'none'",
          "frame-ancestors 'none'",
          "object-src 'none'",
          "img-src 'self' data: blob:",
          "media-src 'self' blob:",
          "connect-src 'self' blob:",
          "worker-src 'self' blob:",
          "style-src 'self' 'unsafe-inline'",
          "form-action 'self'",
        ].join('; '),
      )
    const origin = originFor(req.headers.host, process.env.APP_ORIGIN)
    if (!origin || !/^\/(?![\\/])/.test(req.url)) return res.writeHead(400).end()
    const url = new URL(req.url, origin)
    if (url.origin !== origin) return res.writeHead(400).end()
    if (url.pathname.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store')
      if (await handleGithub(req, res, url)) return
      res.writeHead(404, { 'Content-Type': 'application/json' }).end('{"error":"Unknown endpoint."}')
      return
    }
    if (vite) {
      if (['/studio', '/studio/', '/examples', '/examples/'].includes(url.pathname)) req.url = '/index.html'
      return vite.middlewares(req, res)
    }
    await serve(req, res, url, dir)
  } catch {
    if (!res.headersSent)
      res.writeHead(500, { 'Content-Type': 'application/json' }).end('{"error":"Please try again."}')
    else res.destroy()
  }
})
const vite = dev
  ? await (
      await import('vite')
    ).createServer({
      server: { middlewareMode: true, hmr: { server } },
    })
  : null
server.requestTimeout = 30_000
server.listen(port, dev || !process.env.PORT ? '127.0.0.1' : '0.0.0.0', () => {
  console.log('Product Demo Studio listening on port ' + port)
})
