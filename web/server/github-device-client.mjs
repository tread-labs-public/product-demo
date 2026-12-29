const steps = document.querySelector('#steps')
const code = document.querySelector('code')
const time = document.querySelector('#time')
const copy = document.querySelector('#copy')
const feedback = document.querySelector('#feedback')
const progress = document.querySelector('#progress')
const headline = document.querySelector('#status')
const detail = document.querySelector('#detail')
const cancel = document.querySelector('#cancel')
const recovery = document.querySelector('#recovery')
const retry = document.querySelector('#retry')
let active, pollTimer, countdown, copyTimer

function resetCopy() {
  clearTimeout(copyTimer)
  copy.classList.remove('copied')
  copy.querySelector('span').textContent = 'Copy'
  feedback.textContent = ''
}

copy.onclick = async () => {
  const attempt = active
  resetCopy()
  try {
    await navigator.clipboard.writeText(code.textContent)
    if (active !== attempt) return
    copy.classList.add('copied')
    copy.querySelector('span').textContent = 'Copied'
    feedback.textContent = 'Code copied'
    copyTimer = setTimeout(resetCopy, 2500)
  } catch {
    if (active !== attempt) return
    window.getSelection()?.selectAllChildren(code)
    feedback.textContent = 'Code selected. Use your device’s Copy command.'
  }
}

function finish(title, message) {
  active.abort()
  active = null
  clearTimeout(pollTimer)
  clearInterval(countdown)
  resetCopy()
  steps.hidden = cancel.hidden = true
  code.textContent = ''
  headline.textContent = title
  detail.textContent = message
  recovery.hidden = false
  retry.focus()
}

function cancelAttempt() {
  if (active) finish('Sign-in canceled', 'You can still open a public repository in Studio.')
}

cancel.onclick = cancelAttempt
window.addEventListener('pagehide', cancelAttempt)
window.addEventListener('keydown', event => {
  if (event.key === 'Escape') cancelAttempt()
})

function expire() {
  finish('Your code expired', 'Try again to get a new one-time code.')
}

async function login(event) {
  const attempt = new AbortController()
  active = attempt
  progress.hidden = cancel.hidden = false
  recovery.hidden = true
  headline.textContent = 'Requesting your code…'
  detail.textContent = ''

  async function post(action) {
    const response = await fetch('/api/github/device/' + action, {
      method: 'POST', redirect: 'error', signal: attempt.signal,
    })
    const result = await response.json()
    attempt.signal.throwIfAborted()
    if (response.ok) {
      if (action === 'poll' && result.pending === false) return result
      if (Number.isSafeInteger(result.interval) && result.interval > 0) return result
      return finish('Couldn’t sign in', 'GitHub returned an unexpected response. Please try again.')
    }
    if (response.status === 410) expire()
    else finish('Couldn’t sign in', result.error || 'Please try again.')
  }

  try {
    const start = await post('start')
    if (!start) return
    if (!start.userCode || !Number.isSafeInteger(start.expiresIn) || start.expiresIn < 1) return expire()
    const deadline = Date.now() + start.expiresIn * 1000
    function tick() {
      const seconds = Math.ceil((deadline - Date.now()) / 1000)
      if (seconds <= 0) return expire()
      time.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
    }
    document.addEventListener('visibilitychange', tick, { signal: attempt.signal })
    countdown = setInterval(tick, 1000)
    tick()
    code.textContent = start.userCode
    steps.hidden = false
    headline.textContent = 'Waiting for approval'
    detail.textContent = 'Studio opens here automatically.'
    if (event && document.activeElement === document.body) copy.focus()

    let interval = start.interval
    while (active === attempt) {
      await new Promise(resolve => { pollTimer = setTimeout(resolve, interval * 1000) })
      if (Date.now() >= deadline) return expire()
      const result = await post('poll')
      if (!result) return
      if (result.pending === false) return location.replace('/studio')
      interval = result.interval
    }
  } catch {
    if (!attempt.signal.aborted) finish('Couldn’t sign in', 'Check your connection and try again.')
  }
}

retry.onclick = login
login()
