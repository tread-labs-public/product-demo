import { randomBytes } from 'node:crypto'

export function devicePage(res) {
  const nonce = randomBytes(24).toString('base64')
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Content-Security-Policy', [
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
    "connect-src 'self'", `style-src 'nonce-${nonce}'`, `script-src 'nonce-${nonce}'`,
  ].join('; '))
  res.end(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in with GitHub · Product Demo</title>
<style nonce="${nonce}">
  * { box-sizing: border-box }
  body { background: #111214; color: white; margin: 0; min-height: 100svh; display: grid; place-items: center; font: 16px/1.55 system-ui }
  main { width: min(400px, 90vw); padding: 32px 0 }
  h1 { font-size: 26px; letter-spacing: -.04em; margin-block: 24px 12px }
  p { color: #bdc0c7 }
  code { display: block; font: 600 28px monospace; letter-spacing: .08em; text-align: center; border: 1px solid #393b41; padding: 20px; border-radius: 12px; user-select: all }
  a { color: #bdc0c7; text-underline-offset: 3px }
  #verify { display: block; color: #111214; background: white; padding: 12px 20px; margin: 16px 0; text-align: center; text-decoration: none; border-radius: 12px; font-weight: 600 }
  small { font-weight: 650 }
  #status { font-size: 14px; margin-bottom: 32px }
</style>
<main>
  <small>Product Demo</small>
  <h1>Sign in with GitHub</h1>
  <section hidden>
    <p>Copy this code and enter it on GitHub. Only use a code you requested here.</p>
    <code></code>
    <a id="verify" href="https://github.com/login/device" target="_blank" rel="noopener noreferrer">Open GitHub ↗</a>
  </section>
  <p id="status" role="status">Requesting your code…</p>
  <a href="/studio">Back to studio</a>
</main>
<script nonce="${nonce}">
  const status = document.querySelector('#status')
  const section = document.querySelector('section')
  async function post(action) {
    const response = await fetch('/api/github/device/' + action, { method: 'POST', redirect: 'error' })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error)
    return result
  }
  async function login() {
    const start = await post('start')
    document.querySelector('code').textContent = start.userCode
    section.hidden = false
    status.textContent = 'Waiting for approval. This page will open the studio when you’re signed in.'
    let delay = start.interval
    while (true) {
      await new Promise(resolve => setTimeout(resolve, delay * 1000))
      const result = await post('poll')
      if (!result.pending) return location.replace('/studio')
      delay = result.interval
    }
  }
  login().catch(error => {
    section.hidden = true
    status.textContent = error.message || 'Could not finish signing in. Please try again.'
  })
</script>
</html>`)
}
