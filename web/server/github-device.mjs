import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'

const styles = readFileSync(new URL('./github-device.css', import.meta.url), 'utf8')
const script = readFileSync(new URL('./github-device-client.mjs', import.meta.url), 'utf8')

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
<style nonce="${nonce}">${styles}</style>
<main>
  <article>
    <header>
      <div class="connection" aria-hidden="true">
        <div class="app">
          <svg width="36" height="36" viewBox="0 0 44 44" stroke="#101010" stroke-width="2.3">
            <defs>
              <linearGradient id="spark" x1=".25" y1="0" x2=".8" y2="1"><stop stop-color="#ffcb95"/><stop offset=".45" stop-color="#ff9149"/><stop offset="1" stop-color="#f55819"/></linearGradient>
            </defs>
            <path d="M3 8Q3 2 8.3 5L11 6.6V37.4L8.3 39Q3 42 3 36Z" fill="#de4a13" stroke="none"/>
            <path d="M10.5 7Q10.5 1 16 4L19 5.8V38.2L16 40Q10.5 43 10.5 37Z" fill="#ff7934"/>
            <path d="M18 7Q18 1 23.5 4.5L40 17.5Q46 22 40 26.5L23.5 39.5Q18 43 18 37Z" fill="url(#spark)"/>
          </svg>
        </div>
        <div class="lock">
          <svg class="icon" width="16" height="16" viewBox="0 0 24 24">
            <rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v1"/>
          </svg>
        </div>
        <div class="app">
          <svg width="31" height="31" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 .7A11.56 11.56 0 0 0 8.35 23.2c.58.1.8-.25.8-.56l-.02-2.16c-3.22.7-3.9-1.37-3.9-1.37-.52-1.34-1.28-1.7-1.28-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.76 2.7 1.25 3.36.95.1-.75.4-1.25.73-1.54-2.57-.3-5.28-1.3-5.28-5.72 0-1.26.45-2.29 1.2-3.1-.12-.29-.52-1.46.12-3.06 0 0 .98-.31 3.18 1.19A11 11 0 0 1 12 6.24c.98 0 1.96.13 2.88.39 2.21-1.5 3.18-1.19 3.18-1.19.64 1.6.24 2.77.12 3.06.75.81 1.2 1.84 1.2 3.1 0 4.44-2.71 5.42-5.3 5.71.42.36.8 1.07.8 2.16l-.02 3.17c0 .31.21.67.8.56A11.56 11.56 0 0 0 12 .7Z"/>
          </svg>
        </div>
      </div>
      <h1>Sign in with GitHub</h1>
      <p>Product Demo only reads public GitHub data.</p>
    </header>
    <section id="steps" hidden>
      <div class="step">
        <h2>Copy your one-time code</h2>
        <span class="expiry">
          <svg class="icon" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
            <circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>
          </svg>
          <span class="count-label">Expires in</span> <span id="time" role="timer"></span>
        </span>
      </div>
      <div class="code-box">
        <code></code>
        <button id="copy" aria-label="Copy code">
          <svg class="icon" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24">
            <g><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5a2 2 0 0 0-2-2H6a3 3 0 0 0-3 3v7a2 2 0 0 0 2 2"/></g>
            <path d="m4 12 5 5L20 6"/>
          </svg>
          <span>Copy</span>
        </button>
      </div>
      <p id="feedback" role="status"></p>
      <h2>Confirm your account on GitHub</h2>
      <p>Paste the code and authorize Product Demo.</p>
      <a id="verify" class="primary" href="https://github.com/login/device" target="_blank" rel="noopener noreferrer" aria-label="Open GitHub in a new tab">
        Open GitHub
        <svg class="icon" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
          <path d="M6 18 18 6M6 6h12v12"/>
        </svg>
      </a>
    </section>
    <div id="progress" hidden>
      <div role="status">
        <strong id="status"></strong>
        <p id="detail"></p>
      </div>
      <button id="cancel">Cancel</button>
    </div>
    <div id="recovery" hidden>
      <button id="retry" class="primary">Try again</button>
      <a href="/studio">Back to Studio</a>
    </div>
    <noscript>Enable JavaScript to sign in. <a href="/studio">Back to Studio</a></noscript>
  </article>
  <p class="safety">Only use a code you requested here. Never share it.</p>
</main>
<script nonce="${nonce}" type="module">${script}</script>
</html>`)
}
