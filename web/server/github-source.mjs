import { badResponse, GithubError } from './github-http.mjs'
import { uiEvidence } from './github-ui.mjs'
import { getScreenshot } from './github-images.mjs'

const owner = /^[a-z0-9](?:[a-z0-9_-]{0,37}[a-z0-9])?$/i
const name = /^(?!\.{1,2}$)[a-z0-9_.-]{1,100}$/i
const unsafeText = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g
const readmeOptions = /^(?:(?:\.github|docs)\/)?readme(?:\.(?:md|markdown|mdx|rst|txt|adoc|org|rdoc|textile))?$/i

export function validOwner(login) {
  return typeof login === 'string' && owner.test(login)
}

export function validRepo(repo) {
  if (typeof repo !== 'string') return false
  const parts = repo.split('/')
  return parts.length === 2 && validOwner(parts[0]) && name.test(parts[1])
}

function isPublic(repo) {
  return repo?.private === false && (repo.visibility === undefined || repo.visibility === 'public')
    && validRepo(repo.full_name)
}

export async function listRepos(client, login) {
  const repos = new Set()
  for (let page = 1; page <= 5; page++) {
    const results = await client.api(`/user/repos?visibility=public&affiliation=owner&sort=pushed&per_page=100&page=${page}`, {
      limit: 2 * 1024 * 1024,
    })
    if (!Array.isArray(results)) throw badResponse()
    for (const repo of results) {
      if (isPublic(repo) && repo.full_name.split('/')[0].toLowerCase() === login.toLowerCase()) {
        repos.add(repo.full_name)
      }
    }
    if (results.length < 100) break
  }
  return [...repos]
}

function text(value, limit) {
  return typeof value === 'string' ? value.slice(0, limit).replace(unsafeText, '').trim() : ''
}

function regularFile(entry) {
  const path = entry?.path
  return entry?.type === 'blob' && ['100644', '100755'].includes(entry.mode)
    && typeof path === 'string' && path.length <= 300 && !/[\\\x00-\x1f\x7f]/.test(path)
    && path.split('/').every(part => part && part !== '.' && part !== '..')
}

async function treeFiles(client, base, revision) {
  const path = `${base}/git/trees/${revision}`
  const options = { limit: 3 * 1024 * 1024 }
  let tree
  try {
    tree = await client.api(path + '?recursive=1', options)
  } catch (error) {
    if (error.status !== 413) throw error
    tree = await client.api(path, options)
  }
  if (!Array.isArray(tree.tree)) throw badResponse()
  return tree.tree.filter(regularFile)
}

async function readDocumentation(client, repo, revision, files) {
  const path = files.find(file => readmeOptions.test(file.path))?.path
  if (!path) return { path: '', readme: '' }
  try {
    const copy = await client.raw(repo, revision, path, { format: 'text', limit: 64 * 1024, truncate: true })
    return { path, readme: copy.includes('\0') ? '' : text(copy, 48_000) }
  } catch (error) {
    if (error.status !== 404) throw error
    return { path, readme: '' }
  }
}

export async function importSource(client, repo) {
  const base = '/repos/' + repo
  const info = await client.api(base)
  if (!isPublic(info) || info.full_name.toLowerCase() !== repo.toLowerCase()) {
    throw new GithubError(404, 'Check the repository name and make sure it is public.')
  }

  const revision = (await client.api(base + '/commits/HEAD', {
    accept: 'application/vnd.github.sha', format: 'text', limit: 128,
  })).trim()
  if (!/^[a-f0-9]{40}$/.test(revision)) throw badResponse()

  const entries = await treeFiles(client, base, revision)
  const { path, readme } = await readDocumentation(client, repo, revision, entries)
  const [screenshot, ui] = await Promise.all([
    getScreenshot(client, repo, revision, entries, readme, path),
    uiEvidence(client, repo, revision, entries),
  ])
  const files = entries.map(entry => entry.path)
    .filter(file => !/(?:^|\/)(?:node_modules|vendor|dist|build|coverage|\.next)\//.test(file))
    .sort((a, b) => a.split('/').length - b.split('/').length)
    .slice(0, 300)
  return {
    fullName: info.full_name,
    description: text(info.description, 512),
    language: text(info.language, 64),
    topics: Array.isArray(info.topics) ? info.topics.slice(0, 20).map(topic => text(topic, 64)).filter(Boolean) : [],
    stars: Number.isSafeInteger(info.stargazers_count) && info.stargazers_count >= 0 ? info.stargazers_count : 0,
    readme,
    files,
    revision,
    ...(screenshot && { screenshot }),
    ...(ui.title || ui.description || ui.actions.length ? { ui } : {}),
  }
}
