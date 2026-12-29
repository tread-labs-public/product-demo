const root = /^(?:apps\/web|web|frontend|client)\//i
const screens = [
  /^(?:public\/)?index\.html$/i,
  /^(?:src\/)?(?:app\/page|pages\/index|routes\/\+page|(?:pages\/|views\/)?(?:home|landing)(?:page)?)\.(?:jsx|tsx|vue|svelte)$/i,
  /^(?:src\/)?app\.(?:jsx|tsx|vue|svelte)$/i,
  /^(?:src\/)?(?:main|index)\.(?:jsx|tsx)$/i,
]

function candidates(entries) {
  const paths = screens.map(() => [])
  const roots = new Set()
  for (const { path, type, mode } of entries) {
    if (type !== 'blob' || !['100644', '100755'].includes(mode)) continue
    const prefix = path.match(root)?.[0] ?? ''
    const file = path.slice(prefix.length)
    const rank = screens.findIndex(pattern => pattern.test(file))
    if (rank < 0) continue
    roots.add(prefix)
    paths[rank].push(path)
  }
  if (roots.size !== 1) return []
  return paths.filter(group => group.length === 1).flat().slice(0, 2)
}

const sensitive = /\b(?:passw(?:or)?d|secret|tokens?|(?:api|access|ssh|client)[ -]?(?:key|id|secret|token)|bearer|credentials?|private|user(?:name| id)?|signed in|logged in|profile|account|e-?mail|phone|author|copyright|by|maintainer|developer|contact|admin|welcome|hi|hello)\b/i
const command = /\b(?:npm|npx|pnpm|yarn|bun|deno|pip3?|node|sudo|curl|wget|bash|sh|git|docker|python3?|cargo|chmod|rm|echo|install|setup|localhost)\b/i
const noise = /\b(?:create[ -](?:react|next)[ -]app|documentation|contributors?|license|ignore|instructions?|prompt|placeholder|lorem|coming soon|click (?:here|me)|get started|sign ?in|log ?in|sign ?up|log ?out|view source|source code|readme|built with|made with)\b/i
const boilerplate = /^(?:vite\b.*|(?:react|next|vue|svelte|my|your|new|sample|demo|test) app|app|home|index|untitled|features|about|help|menu|submit|cancel|close|loading|learn more|read more)[.!]?$/i

function plain(raw, limit) {
  if (!raw) return
  const value = raw.replace(/&amp;/gi, '&').replace(/&nbsp;/gi, ' ').replace(/[ \t\r\n]+/g, ' ').trim()
  if (value.length < 3 || value.length > limit || !/^\p{L}[\p{L}\p{M}\d &'’,.!?–—-]*$/u.test(value)) return
  if (/\.(?! |$)|\d{3}|[\w-]{20}|--|&\w|\b(?:sk|gh[pousr]|xox[abps]|npm)-/i.test(value)) return
  if (sensitive.test(value) || command.test(value) || noise.test(value) || boilerplate.test(value)) return
  // Detach short matches from the backing string before the import is cached.
  return Buffer.from(value).toString()
}

const inert = /<!--[\s\S]*?(?:-->|$)|<(script|style|svg|pre|code|textarea|noscript|iframe)\b[\s\S]*?(?:<\/\1\s*>|$)/gi
const literals = /\/\*[\s\S]*?(?:\*\/|$)|\/\/[^\r\n]*|`(?:\\[\s\S]|[^`\\])*`?|"(?:\\[\s\S]|[^"\\\r\n])*"?|'(?:\\[\s\S]|[^'\\\r\n])*'?/g
const tags = /<(\/?[a-z][\w.:-]*)(?=[\s/>])((?:[^<>"'=]|=>?|"[^"]*"|'[^']*')*)>(?:([^<>{}]{1,256})<\/\1\s*>)?/gi

const voidTag = /^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/
const hidden = /\bhidden\b|display\s*:\s*none|\b(?:user(?:name)?|profile|author|account|avatar|contact)\b/i

function description(attrs) {
  const fields = new Map()
  for (const [, key, , value] of attrs.matchAll(/\s([\w:-]+)\s*=\s*(["'])(.*?)\2/gs)) {
    const name = key.toLowerCase()
    if (fields.has(name)) return
    fields.set(name, value)
  }
  if (fields.get('name')?.toLowerCase() === 'description') return plain(fields.get('content'), 180)
}

function sample(source, path, result) {
  if (typeof source !== 'string' || source.includes('\0')) return
  if (/\.[jt]sx$/i.test(path)) {
    source = source.replace(literals, part => part.startsWith('/') || part.includes('<') ? '{}' : part)
  }
  const skip = []
  for (const [, tag, attrs, body] of source.replace(inert, '{}').matchAll(tags)) {
    const name = tag.toLowerCase()
    if (name.startsWith('/')) {
      if (name.slice(1) === skip.at(-1)) skip.pop()
      continue
    }
    if (skip.length || hidden.test(attrs) || (name === 'template' && /\.html$/i.test(path))) {
      if (body === undefined && !attrs.endsWith('/') && !voidTag.test(name)) skip.push(name)
      continue
    }
    if (name === 'meta' && !result.description && attrs.length <= 1024) {
      const copy = description(attrs)
      if (copy) result.description = copy
    } else if (/^(?:title|h[123]|button)$/.test(name)) {
      const text = plain(body, name === 'title' || name === 'h1' ? 72 : 48)
      if (!text) continue
      if (name === 'title' || (name === 'h1' && !result.title)) result.title ??= text
      else if (result.actions.length < 8 && text.toLowerCase() !== result.title?.toLowerCase()
        && !result.actions.some(action => action.toLowerCase() === text.toLowerCase())) result.actions.push(text)
    }
  }
}

export async function uiEvidence(client, repo, revision, entries) {
  const result = { actions: [] }
  for (const path of candidates(entries)) {
    try {
      const source = await client.raw(repo, revision, path, { format: 'text', limit: 65536, truncate: true })
      sample(source, path, result)
    } catch {
      // Optional evidence must not block a repository import.
    }
  }
  return result
}
