import type { Source } from './model.ts'

const email = /@|%40|&(?:commat|#0*64|#x0*40);|[\w.+-]\s*(?:\(\s*at\s*\)|\[\s*at\s*\]|\bat\b)\s*[\w-]+\s*(?:\.\w{2,}|\bdot\b\s+\w{2,}|[[(]dot[\])]\s*\w{2,})/i
const phone = /(?:\d[ ()._–-]{0,3}){8}\d|\b\d{3,4}[. -]\d{4}\b|\b\d{8}\b|\b(?:call|reach|phone|tel|e-?mail|contact|text)\b.{0,32}\b\d{7}\b/i
const address = /\b(?:p\.?\s*o\.?\s+box\s+\d+|\d{1,6}\s+(?:[\p{L}.'-]+\s+){1,5}(?:street|st|road|rd|avenue|ave|blvd|boulevard|lane|ln|drive|dr|way|court|ct|place|pl|terrace|parkway|highway))\b/iu
const contact = /\b(?:mailto:|tel:|wa\.me\/|t\.me\/|contact (?:us|me|the author)|reach (?:us|me) at|(?:phone|mobile|whatsapp|telegram|discord|address|contact|e-?mail)\s*[:–—])|^contact (?!management|list|book)\w+ \w+/i

export function hasContact(text: string) {
  return email.test(text) || phone.test(text) || address.test(text) || contact.test(text)
}

// The source tree and tags are drawn directly, independently of the edited captions.
export function sourceForFilm(source: Source): Source {
  const safe = (value: string) => !hasContact(value)
  const ui = source.ui
  return {
    ...source,
    fullName: safe(source.fullName) ? source.fullName : 'The project',
    language: safe(source.language) ? source.language : '',
    files: source.files.filter(safe),
    topics: source.topics.filter(safe),
    ...(ui && { ui: {
      title: ui.title && safe(ui.title) ? ui.title : undefined,
      description: ui.description && safe(ui.description) ? ui.description : undefined,
      actions: ui.actions.filter(safe),
    } }),
  }
}

export function repositoryName(input: string) {
  let name = input.trim()
  if (/^https?:\/\//i.test(name)) {
    try {
      const url = new URL(name)
      if (
        !['github.com', 'www.github.com'].includes(url.hostname) ||
        url.port ||
        url.password ||
        url.username
      )
        return ''
      name = url.pathname.slice(1)
    } catch {
      return ''
    }
  }
  name = name.replace(/\/$/, '').replace(/\.git$/, '')
  return /^[a-z\d](?:[a-z\d_-]{0,37}[a-z\d])?\/(?!\.{1,2}$)[a-z\d._-]{1,100}$/i.test(name) ? name : ''
}
