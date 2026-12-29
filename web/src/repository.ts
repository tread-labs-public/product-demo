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
