import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  ChevronDown,
  Clapperboard,
  Film as FilmIcon,
  GitBranch,
  LoaderCircle,
  LogOut,
  Pencil,
  Play,
  Trash2,
  X,
} from 'lucide-react'
import { Github, Header, Modal, looks, message, repository, request } from './common'
import FilmStyle from './FilmStyle'
import Editor from './editor/Editor'
import Player from './bench/Player'
import StyleBrief from './StyleBrief'
import { direct, review } from './director'
import { daytrip } from './daytrip'
import { pawdex } from './pawdex'
import { preparePawdex } from './pawdex-pets'
import { repositoryName, sourceForFilm } from './repository'
import {
  clearOwner,
  Conflict,
  updates,
  list,
  readProject,
  accountEpoch,
  remove,
  save,
  type Project,
  type Row,
} from './library'
import type { Film, Source, Style } from './model'
import './studio.css'

type Session = { user: { login: string } | null; configured: boolean }

const samples = [
  { name: 'Pawdex', make: pawdex, color: '#66ff99', description: 'A fictional market for pet memecoins.' },
  { name: 'Daytrip', make: daytrip, color: '#ff935f', description: 'A day planner for Tokyo.' },
]
type Sample = (typeof samples)[number]

const saveWarning = 'The browser could not save your latest changes. Download the film before leaving.'
const selected = new URLSearchParams(location.search).get('style')
const initialStyle = looks.find((l) => l.key === selected)?.key ?? 'launch'

function NewFilm({ session, create }: { session?: Session; create: (film: Film) => void }) {
  const [name, setName] = useState('')
  const [sample, setSample] = useState<Sample>()
  function chooseRepository(repo: string, selectedSample?: Sample) {
    setName(repo)
    setSample(selectedSample)
    setError('')
  }
  const [brief, setBrief] = useState('')
  const [styleBrief, setStyleBrief] = useState('')
  const [repos, setRepos] = useState<string[]>([])
  const [repoError, setRepoError] = useState('')
  const [style, setStyle] = useState<Style>(initialStyle)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  const user = session?.user
  useEffect(() => {
    if (!user) return
    const controller = new AbortController()
    request<{ repos: string[] }>('repos', { signal: controller.signal })
      .then((data) => setRepos(data.repos))
      .catch((e) => {
        if (!controller.signal.aborted) setRepoError(message(e))
      })
    return () => controller.abort()
  }, [user])
  useEffect(() => () => active.current?.abort(), [])
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (style === 'scratch' && !styleBrief.trim()) {
      setError('Describe your style first.')
      return
    }
    const repo = repositoryName(name)
    if (!sample && !repo) {
      setError('Enter a public repository as owner/name or paste its GitHub link.')
      return
    }
    const controller = new AbortController()
    active.current = controller
    setError('')
    setBusy(true)
    try {
      if (sample) {
        if (sample.make === pawdex && style !== 'scratch') await preparePawdex()
        if (!controller.signal.aborted) create(sample.make(style, brief, styleBrief))
        return
      }
      const source = sourceForFilm(await request<Source>('source?repo=' + encodeURIComponent(repo), {
        signal: controller.signal,
      }))
      const plan = direct(source, brief, style, styleBrief)
      create({ source, plan })
    } catch (e) {
      if (!controller.signal.aborted) setError(message(e))
    } finally {
      if (active.current === controller) setBusy(false)
    }
  }
  return (
    <form className="setup" onSubmit={submit}>
      <div className="setup-head">
        <div>
          <h1>New film</h1>
          <p>Start with a public GitHub repository or a sample app.</p>
        </div>
        {session?.configured && !user && (
          <a className="pd-btn" href="/api/github/login">
            <Github />
            Sign in with GitHub
          </a>
        )}
      </div>
      <div className="fields">
        <div>
          <div className="label-row">
            <label htmlFor="repo">Repository</label>
            {repos.length > 0 && (
              <div className="repo-list">
                My repositories <ChevronDown size={13} />
                <select
                  aria-label="My repositories"
                  value=""
                  onChange={(e) => chooseRepository(e.target.value)}
                  disabled={busy}
                >
                  <option disabled value="">
                    Choose a public repository
                  </option>
                  {repos.map((repo) => (
                    <option key={repo}>{repo}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <div className="repo-input">
            <Github />
            <input
              id="repo"
              value={name}
              autoComplete="off"
              maxLength={180}
              placeholder="owner/repository or GitHub URL"
              onChange={(e) => chooseRepository(e.target.value)}
              disabled={busy}
            />
          </div>
          <div className="helper quick-sources">
            <div role="group" aria-label="Sample apps">
              Samples
              {samples.map(app => (
                <button key={app.name} type="button" disabled={busy} aria-pressed={sample === app}
                  onClick={() => chooseRepository('Example/' + app.name, app)}>
                  {app.name}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Public GitHub repositories">
              GitHub
              <button type="button" disabled={busy} onClick={() => chooseRepository(repository.split('github.com/')[1])}>
                Product Demo
              </button>
              <button type="button" disabled={busy} onClick={() => chooseRepository('vitejs/vite')}>
                Vite
              </button>
            </div>
          </div>
          {repoError && <p role="alert">{repoError}</p>}
        </div>
        <div>
          <div className="label-row">
            <label htmlFor="brief">What should we show?</label>
            <span>Optional</span>
          </div>
          <textarea
            id="brief"
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder={sample ? '15 seconds in ' + sample.color : 'Show a feature in 15 seconds'}
            disabled={busy}
            aria-describedby="brief-hint"
          />
          <p className="helper" id="brief-hint">
            {sample ? 'Choose 12–26 seconds or a hex color. Edit the story in the next step.' : 'Name a documented feature. Choose 12–26 seconds and a hex color.'}
          </p>
        </div>
      </div>
      <FilmStyle value={style} onChange={value => { setStyle(value); setError('') }} disabled={busy} />
      {style === 'scratch' && (
        <StyleBrief value={styleBrief} onChange={value => { setStyleBrief(value); setError('') }} disabled={busy} />
      )}
      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}
      <div className="go">
        <p>
          {sample ? sample.description + ' No GitHub account needed.'
            : 'Reads public documentation, file names, interface text and screenshots. Your code never runs on our server.'}
        </p>
        {busy && (
          <button type="button" className="pd-btn" onClick={() => active.current?.abort()}>
            Cancel
          </button>
        )}
        <button type="submit" className="pd-btn primary" disabled={busy}>
          {busy ? (
            <>
              <LoaderCircle className="spin" size={17} /> {sample ? 'Loading sample…' : 'Reading repo…'}
            </>
          ) : (
            <>
              Create storyboard <ArrowRight size={17} />
            </>
          )}
        </button>
      </div>
    </form>
  )
}

function Review({ project, edit, close }: { project: Project; edit: (frame: number) => void; close: () => void }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!project.video) return
    const src = URL.createObjectURL(project.video)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [project.video])
  if (!url) return null
  return (
    <div className="review">
      <Player
        title={project.cut?.title || 'Last cut'}
        draftTitle={project.updated !== project.rendered ? project.film.plan.title || 'Untitled' : undefined}
        projectId={project.id + ':' + project.rendered}
        src={url}
        onEdit={edit}
        onClose={close}
      />
    </div>
  )
}

function Home({
  rows,
  session,
  create,
  open,
  erase,
}: {
  rows: Row[]
  session?: Session
  create: (film: Film) => void
  open: (p: Row, watch: boolean) => void
  erase: (row: Row) => void
}) {
  const [deleting, setDeleting] = useState<Row>()
  return (
    <div className="home">
      <NewFilm session={session} create={create} />
      <div className="library">
        <div className="section-heading">
          <h2>My films</h2>
          <span>{rows.length}</span>
          <small>This browser · {session?.user ? 'Signed in' : 'Guest'}</small>
        </div>
        {!rows.length && (
          <div className="empty">
            <FilmIcon size={20} /> Your drafts and exports will appear here.
          </div>
        )}
        {rows.map((row) => (
          <div className="saved" key={row.id}>
            <button className="identity" onClick={() => open(row, false)}>
              <div style={{ color: row.film.plan.accent }}>
                <Clapperboard size={21} />
              </div>
              <span>
                {row.film.plan.title || 'Untitled'}
                <small>
                  {row.film.source.fullName} · {looks.find((l) => l.key === row.film.plan.style)?.name}
                  {row.cut && row.cut.title !== row.film.plan.title && ` · Last cut “${row.cut.title}”`}
                </small>
              </span>
            </button>
            {row.rendered && (
              <button className="pd-btn" onClick={() => open(row, true)}>
                <Play size={13} fill="currentColor" />
                {row.rendered === row.updated ? 'Watch' : 'Last cut'}
              </button>
            )}
            <button className="project-icon" aria-label="Edit draft" onClick={() => open(row, false)}>
              <Pencil size={16} />
            </button>
            <button className="project-icon" aria-label="Delete film" onClick={() => setDeleting(row)}>
              <Trash2 size={16} />
            </button>
          </div>
        ))}
      </div>
      {deleting && (
        <Modal label="Delete film?" close={() => setDeleting(undefined)}>
          <div className="confirm">
            <p>
              This removes the draft, export and comments for “{deleting.film.plan.title}” from this browser.
            </p>
            <div>
              <button className="pd-btn" onClick={() => setDeleting(undefined)}>
                Cancel
              </button>
              <button
                className="pd-btn"
                onClick={() => {
                  erase(deleting)
                  setDeleting(undefined)
                }}
              >
                Delete film
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

export default function Studio() {
  const [guest, setGuest] = useState(false)
  const [cleanupError, setCleanupError] = useState(false)
  useEffect(() => {
    function receive(e: MessageEvent) {
      if (e.data === 'logout') setGuest(true)
    }
    updates?.addEventListener('message', receive)
    return () => updates?.removeEventListener('message', receive)
  }, [])
  function signedOut(failed: boolean) {
    setCleanupError(failed)
    setGuest(true)
    updates?.postMessage('logout')
  }
  return <Workspace key={String(guest)} guest={guest} signedOut={signedOut} cleanupError={cleanupError} />
}

function Workspace({
  guest,
  signedOut,
  cleanupError,
}: {
  guest: boolean
  signedOut: (failed: boolean) => void
  cleanupError: boolean
}) {
  const [session, setSession] = useState<Session>()
  const [signingOut, setSigningOut] = useState(false)
  const [forget, setForget] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [project, setProject] = useState<Project>()
  const [reviewFrame, setReviewFrame] = useState<number>()
  const [rows, setRows] = useState<Row[]>([])
  const [conflict, setConflict] = useState(false)
  const [notice, setNotice] = useState(
    cleanupError
      ? 'Signed out, but the browser could not erase your library. Clear site data on this device to remove it.'
      : '',
  )
  const [mode, setMode] = useState<'home' | 'editor' | 'render' | 'watch'>('home')
  const [progress, setProgress] = useState(0)
  const controller = useRef<AbortController | null>(null)
  const unsaved = useRef(new Map<string, Project>())
  const writes = useRef(Promise.resolve())
  const active = useRef(true)
  const epoch = useRef(0)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    active.current = true
    const abort = new AbortController()
    async function restore() {
      const start = accountEpoch().catch(() => 0)
      const session = guest
        ? { user: null, configured: true }
        : await request<Session>('session', { signal: abort.signal }).catch(() => {
            if (!abort.signal.aborted) setNotice('Could not check GitHub sign-in. Refresh to try again.')
            return undefined
          })
      epoch.current = await start
      if (abort.signal.aborted) return
      setSession(session)
      setReady(true)
    }
    void restore()
    return () => {
      active.current = false
      abort.abort()
      controller.current?.abort()
    }
  }, [guest])
  useEffect(() => {
    window.scrollTo(0, 0)
    if (mode !== 'render') return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [mode])
  useEffect(() => {
    if (!ready || mode !== 'home') return
    let count = 0
    async function refresh() {
      const current = ++count
      try {
        await writes.current
        const items = await list(session?.user?.login)
        if (count !== current) return
        const local = unsaved.current
        setRows([...local.values(), ...items.filter((p) => !local.has(p.id))])
      } catch {
        setNotice('Browser storage is unavailable. Download each film before leaving.')
      }
    }
    function changed(e: MessageEvent) {
      if (e.data === 'saved') void refresh()
    }
    void refresh()
    updates?.addEventListener('message', changed)
    return () => {
      count++
      updates?.removeEventListener('message', changed)
    }
  }, [ready, session, mode])
  function remember(next: Project, fresh = false) {
    const previous = next.revision
    const revision = crypto.randomUUID()
    next = { ...next, revision }
    setProject(next)
    const row = {
      id: next.id,
      owner: next.owner,
      film: next.film,
      updated: next.updated,
      rendered: next.rendered,
      cut: next.cut,
      revision,
    }
    setRows((old) => [row, ...old.filter((p) => p.id !== row.id)])
    writes.current = writes.current.then(async () => {
      if (!active.current) return
      const retry = unsaved.current.get(next.id)
      const expected = retry ? retry.revision : previous
      const pending = { ...next, video: next.video ?? retry?.video }
      try {
        await save(pending, expected, fresh || !!retry?.video, epoch.current)
        unsaved.current.delete(next.id)
        if (retry && !unsaved.current.size) setNotice((message) => (message === saveWarning ? '' : message))
      } catch (e) {
        if (e instanceof Conflict) {
          setConflict(true)
          return
        }
        unsaved.current.set(next.id, { ...pending, revision: expected })
        setNotice(saveWarning)
      }
    })
  }
  async function open(row: Row, watch: boolean) {
    if (!watch) {
      setProject(row)
      setMode('editor')
      return
    }
    try {
      await writes.current
      const pending = unsaved.current.get(row.id)
      const latest = pending?.video ? pending : await readProject(row)
      if (!latest?.video) throw new Error()
      setProject(latest)
      setMode('watch')
    } catch {
      setNotice('The saved export is unavailable. Open the draft and render it again.')
    }
  }
  function create(film: Film) {
    remember({ id: crypto.randomUUID(), owner: session?.user?.login, film, updated: Date.now() })
    setMode('editor')
  }
  function home() {
    setMode('home')
    setReviewFrame(undefined)
    setProject(undefined)
  }
  async function render() {
    if (!project || controller.current || review(project.film.plan).length) return
    const job = new AbortController()
    controller.current = job
    setMode('render')
    setProgress(0)
    try {
      const { exportFilm } = await import('./export')
      const video = await exportFilm(project.film, setProgress, job.signal)
      job.signal.throwIfAborted()
      const now = Date.now()
      const { title, scenes } = project.film.plan
      remember({ ...project, updated: now, rendered: now, cut: { title, scenes }, video }, true)
      setMode('watch')
    } catch (e) {
      if (!job.signal.aborted) setNotice(message(e))
      setMode('editor')
    } finally {
      controller.current = null
    }
  }
  async function erase(row: Row) {
    try {
      await writes.current
      const pending = unsaved.current.get(row.id)
      if (!pending || pending.revision) await remove(pending ?? row)
      unsaved.current.delete(row.id)
      setRows((old) => old.filter((p) => p.id !== row.id))
    } catch (e) {
      setNotice(
        e instanceof Conflict
          ? 'This film changed in another tab. Check the latest version before deleting it.'
          : 'Could not remove the saved film. Please try again.',
      )
    }
  }
  async function logout() {
    setLeaving(true)
    try {
      await request('logout', { method: 'POST' })
    } catch (e) {
      setSigningOut(false)
      setLeaving(false)
      setNotice(message(e))
      return
    }
    try {
      if (forget && session?.user) await clearOwner(session.user.login)
      signedOut(false)
    } catch {
      signedOut(true)
    }
  }
  return (
    <>
      <Header>
        <a className="navtext" href={repository + '#quick-start'} target="_blank" rel="noreferrer">
          Docs
        </a>
        {session?.user && (
          <div className="account">
            <Github size={16} />
            <span>{session.user.login}</span>
            <button
              disabled={mode === 'render'}
              title="Sign out"
              aria-label="Sign out"
              onClick={() => {
                setForget(false)
                setSigningOut(true)
              }}
            >
              <LogOut size={15} />
            </button>
          </div>
        )}
        {mode !== 'home' && (
          <button disabled={mode === 'render'} className="pd-btn" onClick={home}>
            <FilmIcon size={16} /> My films
          </button>
        )}
      </Header>
      {signingOut && (
        <Modal label="Sign out of GitHub?" close={() => setSigningOut(false)} required={leaving}>
          <div className="confirm">
            <p>Films stay in this browser. Sign in here with the same GitHub account to see them again.</p>
            {!!rows.length && (
              <label className="forget">
                <input
                  type="checkbox"
                  checked={forget}
                  disabled={leaving}
                  onChange={(e) => setForget(e.target.checked)}
                />{' '}
                Delete my local drafts, videos and comments
              </label>
            )}
            <div>
              <button className="pd-btn" disabled={leaving} onClick={() => setSigningOut(false)}>
                Cancel
              </button>
              <button className="pd-btn" disabled={leaving} onClick={logout}>
                {forget ? 'Delete and sign out' : 'Sign out'}
              </button>
            </div>
          </div>
        </Modal>
      )}
      <main className="studio">
        {notice && (
          <div className="notice" role="alert">
            {notice}
            <button aria-label="Dismiss" onClick={() => setNotice('')}>
              <X size={16} />
            </button>
          </div>
        )}
        {!ready && (
          <p className="splash" role="status">
            Loading films…
          </p>
        )}
        {ready && (
          <div hidden={mode !== 'home'}>
            <Home rows={rows} session={session} open={open} create={create} erase={erase} />
          </div>
        )}
        {conflict && (
          <Modal label="This draft changed in another tab" close={() => setConflict(true)} required>
            <div className="confirm">
              <p>Keep your changes as a new draft or reload the version saved in this browser.</p>
              <div>
                <button className="pd-btn" onClick={() => location.reload()}>
                  Reload
                </button>
                {project && (
                  <button
                    className="pd-btn"
                    onClick={async () => {
                      setRows(await list(session?.user?.login))
                      setConflict(false)
                      create(project.film)
                    }}
                  >
                    Save a copy
                  </button>
                )}
              </div>
            </div>
          </Modal>
        )}
        {project && (mode === 'editor' || mode === 'render') && (
          <div hidden={mode === 'render'}>
            <Editor
              key={project.id}
              project={project}
              reviewFrame={reviewFrame}
              onChange={(film) => remember({ ...project, film, updated: Date.now() })}
              onRender={render}
              onBack={home}
              active={mode === 'editor'}
            />
          </div>
        )}
        {project && mode === 'render' && (
          <section className="rendering">
            <GitBranch size={28} />
            <h1>Rendering your film</h1>
            <p>
              {project.film.plan.title} · {Math.floor(progress * 100)}%
            </p>
            <progress aria-label="Rendering" max={1} value={progress} />
            <p>Keep this tab open. Your browser is drawing each frame and mixing the sound.</p>
            <button className="pd-btn" onClick={() => controller.current?.abort()}>
              Cancel render
            </button>
          </section>
        )}
        {project && mode === 'watch' && (
          <Review project={project} edit={(frame) => {
            setReviewFrame(frame)
            setMode('editor')
          }} close={home} />
        )}
      </main>
    </>
  )
}
