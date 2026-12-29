export class GithubError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function badResponse() {
  return new GithubError(502, 'GitHub returned an unexpected response. Please try again.')
}

async function readBytes(response, limit, truncate) {
  if (!response.body) throw badResponse()
  const tooLarge = () => new GithubError(413, 'The GitHub response is too large.')
  if (!truncate && Number(response.headers.get('content-length')) > limit) {
    await response.body.cancel()
    throw tooLarge()
  }

  // Fetch decompresses the body. Its length can exceed the advertised size.
  const chunks = []
  let size = 0
  for await (const chunk of response.body) {
    if (size + chunk.length > limit && !truncate) throw tooLarge()
    chunks.push(chunk.subarray(0, limit - size))
    size += chunk.length
    if (truncate && size >= limit) break
  }
  return Buffer.concat(chunks)
}

async function request(address, init, { limit = 128 * 1024, format = 'json', truncate = false } = {}) {
  const signal = AbortSignal.any([init.signal, AbortSignal.timeout(7000)])
  try {
    const response = await fetch(address, { ...init, signal, redirect: 'manual' })
    if (!response.ok) {
      await response.body?.cancel()
      if (response.status === 401) throw new GithubError(401, 'Please sign in to GitHub again.')
      if (response.status === 403 || response.status === 429) {
        throw new GithubError(429, 'GitHub limited this request. Please try again later.')
      }
      if (response.status === 404) throw new GithubError(404, 'Check the repository name and make sure it is public.')
      if (response.status === 409) throw new GithubError(422, 'Choose a repository with at least one commit.')
      if (response.status === 301) throw new GithubError(404, 'This repository moved. Use its new name.')
      throw badResponse()
    }
    const bytes = await readBytes(response, limit, truncate)
    if (format === 'bytes') return bytes
    const text = bytes.toString('utf8')
    if (format === 'text') return text
    const value = JSON.parse(text)
    if (!value || typeof value !== 'object') throw badResponse()
    return value
  } catch (error) {
    if (error instanceof GithubError) throw error
    if (signal.aborted) throw new GithubError(504, 'GitHub took too long to respond. Please try again.')
    throw badResponse()
  }
}

export function githubClient(token) {
  const signal = AbortSignal.timeout(18000)
  const headers = { 'User-Agent': 'product-demo-studio' }
  return {
    api(path, options) {
      return request('https://api.github.com' + path, {
        signal,
        headers: {
          ...headers,
          Accept: options?.accept ?? 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(token && { Authorization: 'Bearer ' + token }),
        },
      }, options)
    },
    oauth(path, fields) {
      return request('https://github.com/login/' + path, {
        signal,
        method: 'POST',
        headers: { ...headers, Accept: 'application/json' },
        body: new URLSearchParams(fields),
      }, { limit: 16384 })
    },
    raw(repo, revision, path, options) {
      const file = path.split('/').map(encodeURIComponent).join('/')
      return request(`https://raw.githubusercontent.com/${repo}/${revision}/${file}`, { signal, headers }, options)
    },
  }
}
