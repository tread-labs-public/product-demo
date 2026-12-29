import { useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import {
  ArrowLeft, Check, CircleAlert, Clapperboard, Copy, ImagePlus,
  Pencil, Redo2, Terminal, Undo2, X,
} from 'lucide-react'
import type { Film, Plan, Scene, Style } from '../model'
import type { Row } from '../library'
import { EditorComments } from '../bench/Comments'
import StyleBrief from '../StyleBrief'
import { directorPrompt, review, scratchAccent } from '../director'
import Storyboard, { sceneLabels, useTransport } from './Storyboard'
import { readScreenshot } from './screenshot'
import FilmStyle from '../FilmStyle'
import AudioTracks from './AudioTracks'
import s from './editor.module.css'

type Props = {
  project: Row
  reviewFrame?: number
  onChange: (film: Film) => void
  active?: boolean
  onRender: () => void
  onBack: () => void
}
type Snapshot = { film: Film; scene: number }
const palette = ['#ff935f', '#ecb488', '#86cf4c', '#66d8f5', '#a796ff', '#ff91c3']

const pawdexPalette = palette.map(color => color === '#86cf4c' ? '#66ff99' : color)

function useImage(url?: string) {
  const [value, setValue] = useState<{ url: string; image?: HTMLImageElement }>()
  useEffect(() => {
    if (!url) {
      setValue(undefined)
      return
    }
    if (!/^data:image\/(png|jpeg|webp);base64,/i.test(url)) {
      setValue({ url })
      return
    }
    const img = new Image()
    img.onload = () => setValue({ url, image: img })
    img.onerror = () => setValue({ url })
    img.src = url
    return () => { img.onload = img.onerror = null }
  }, [url])
  const active = value?.url === url ? value : undefined
  return { image: active?.image, failed: !!active && !active.image }
}

function Prompt({ film, close }: { film: Film; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const text = useRef<HTMLTextAreaElement>(null)
  const [result, setResult] = useState('')
  const title = useId()
  const prompt = directorPrompt(film)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setResult('Copied')
    } catch {
      text.current?.select()
      setResult('Copy the selected text with your keyboard.')
    }
  }
  return <dialog className={s.dialog} ref={dialog} aria-labelledby={title} onClose={close}>
    <div className={s.row}>
      <h2 id={title}>Prompt for a coding agent</h2>
      <button type="button" className={s.icon} aria-label="Close" onClick={close}><X size={18} /></button>
    </div>
    <p>Use this plan with your coding agent in the project folder to film the running app. Check the text before sharing it.</p>
    <textarea ref={text} readOnly aria-label="Director prompt" value={prompt} spellCheck={false} />
    <div className={s.row}>
      <span role="status">{result}</span>
      <button type="button" className={s.main} onClick={copy}>
        {result === 'Copied' ? <Check size={16} /> : <Copy size={16} />} Copy prompt
      </button>
    </div>
  </dialog>
}

export default function Editor({ project, reviewFrame, onChange, onRender, onBack, active = true }: Props) {
  const { film } = project
  const { plan, source } = film
  const colors = source.fullName === 'Example/Pawdex' && !source.revision ? pawdexPalette : palette
  const suggestions = [source.ui?.title, ...(source.ui?.actions ?? [])]
    .filter((label): label is string => !!label && label.length <= 42)
  const transport = useTransport(film, active)
  const { current, select, toggle, playing } = transport
  const scene = plan.scenes[current]
  const wordCount = (scene.headline + ' ' + scene.caption).trim().split(/\s+/).length
  const readTime = Math.ceil((wordCount / 3.5 + 0.35) * 10) / 10
  const url = film.image || source.screenshot
  const { image, failed } = useImage(url)
  const input = useRef<HTMLInputElement>(null)
  const [imageError, setImageError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPrompt, setShowPrompt] = useState(false)
  const issues = useMemo(() => review(plan), [plan])
  const [audioLoading, setAudioLoading] = useState(false)
  const blocked = issues.length > 0 || loading || audioLoading || failed || (!!url && !image)
  const history = useRef({ past: [] as Snapshot[], future: [] as Snapshot[], field: '', last: 0 })
  const { past, future } = history.current

  function edit(next: Film, field = '', index = current) {
    const now = performance.now()
    const log = history.current
    if (!field || field !== log.field || now - log.last > 1000) {
      past.push({ film, scene: current })
      if (past.length > 24) past.shift()
    }
    future.length = 0
    log.field = field
    log.last = now
    select(index)
    onChange(next)
  }

  function restore(from: Snapshot[], to: Snapshot[]) {
    const entry = from.pop()
    if (!entry) return
    to.push({ film, scene: current })
    history.current.field = ''
    setImageError('')
    select(entry.scene)
    onChange(entry.film)
  }

  function update(patch: Partial<Plan>, field?: string) {
    edit({ ...film, plan: { ...plan, ...patch } }, field)
  }
  function editScene(patch: Partial<Scene>) {
    const scenes = plan.scenes.map((item, i) => i === current ? { ...item, ...patch } : item)
    update({ scenes }, scene.kind + Object.keys(patch)[0])
  }
  function chooseStyle(style: Style) {
    if (style !== plan.style) {
      if (style === 'scratch') {
        update({ style, presetAccent: plan.accent, accent: plan.styleBrief ? scratchAccent(plan.styleBrief) : plan.accent })
      } else {
        update({ style, accent: plan.presetAccent ?? plan.accent, presetAccent: undefined })
      }
    }
  }

  // Image decoding is asynchronous. Apply its result to the latest text and timing.
  const attach = useRef<(data: string) => void>(() => {})
  useLayoutEffect(() => {
    attach.current = data => edit({ ...film, image: data }, '', 1)
    return () => { attach.current = () => {} }
  })
  async function upload(file?: File) {
    if (!file || loading) return
    setImageError('')
    setLoading(true)
    try {
      const data = await readScreenshot(file)
      attach.current(data)
    } catch (error) {
      setImageError(error instanceof Error && !(error instanceof DOMException) ? error.message : 'Couldn’t read this image. Try another file.')
    } finally {
      setLoading(false)
    }
  }
  function removeImage() {
    const next = { ...film, source: { ...source } }
    delete next.image
    delete next.source.screenshot
    setImageError('')
    edit(next, '', 1)
  }

  function keyboard(e: ReactKeyboardEvent<HTMLElement> | KeyboardEvent) {
    const el = e.target as HTMLElement
    if (el.closest('textarea, input, dialog, [popover], video') || e.altKey) return
    if (e.ctrlKey || e.metaKey) {
      if (e.key.toLowerCase() !== 'z') return
      if (e.shiftKey) restore(future, past)
      else restore(past, future)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const next = current + (e.key === 'ArrowLeft' ? -1 : 1)
      select(next)
      if (el.hasAttribute('data-shot')) {
        el.parentElement?.querySelectorAll<HTMLButtonElement>('[data-shot]')[next]?.focus({ preventScroll: true })
      }
    } else if (e.key === ' ' && !el.closest('button')) toggle()
    else return
    e.preventDefault()
  }

  const fromPage = useEffectEvent((event: KeyboardEvent) => {
    if (active && event.target === document.body && !showPrompt) keyboard(event)
  })
  useEffect(() => {
    document.addEventListener('keydown', fromPage)
    return () => document.removeEventListener('keydown', fromPage)
  }, [])

  return <section className={s.editor} aria-label="Film editor" onKeyDown={keyboard}>
    <div className={s.toolbar}>
      <button type="button" className={s.back} onClick={onBack} aria-label="Back" title="Back">
        <ArrowLeft size={19} />
      </button>
      <label className={s.title}>
        <input value={plan.title} aria-label="Film title" placeholder="Name your film" maxLength={48}
          onFocus={() => select(current)} onChange={event => update({ title: event.currentTarget.value }, 'title')} />
        <Pencil size={14} aria-hidden="true" />
      </label>
      <div className={s.history}>
        <button type="button" className={s.icon} disabled={!past.length} aria-label="Undo" title="Undo"
          onClick={() => restore(past, future)}><Undo2 size={17} /></button>
        <button type="button" className={s.icon} disabled={!future.length} aria-label="Redo" title="Redo"
          onClick={() => restore(future, past)}><Redo2 size={17} /></button>
      </div>
      <button type="button" className={s.secondary} aria-label="Agent prompt" title="Open the prompt for your coding agent" disabled={blocked}
        onClick={() => { if (playing) toggle(); setShowPrompt(true) }}>
        <Terminal size={16} /> <span>Agent prompt</span>
      </button>
      <button type="button" className={s.main} disabled={blocked} onClick={()=>{ if (playing) toggle(); onRender() }}>
        <Clapperboard size={16} /> Render film
      </button>
    </div>
    {(issues.length > 0 || failed) && <div className={s.issues} role="alert">
      <CircleAlert size={16} />
      <div>
        {issues.map((issue, i) => <p key={i}>{issue}</p>)}
        {failed && <p>Remove or replace the unreadable screenshot.</p>}
      </div>
    </div>}
    {!url && (source.revision || !['Example/Daytrip', 'Example/Pawdex'].includes(source.fullName)) && <div className={s.sourceHint}>
      <span>No screenshot found. The preview uses repository details.</span>
      <button type="button" disabled={loading} onClick={() => input.current?.click()}>
        <ImagePlus size={15} /> Choose screenshot
      </button>
    </div>}
    <div className={s.layout}>
      <Storyboard transport={transport} film={film} image={image} />
      <aside className={s.inspector} aria-label="Edit film">
        {project.rendered && <EditorComments project={project} reviewFrame={reviewFrame} current={current} seek={transport.seek} />}
        <section className={s.group}>
          <div className={s.row}>
            <h2>{sceneLabels[scene.kind]}</h2>
            <span>Scene {current + 1} of {plan.scenes.length}</span>
          </div>
          <label className={s.field}>
            <span className={s.row}>Headline <span aria-hidden="true">{scene.headline.length} / 42</span></span>
            <textarea value={scene.headline} aria-label="Headline" rows={2} maxLength={42}
              onFocus={() => select(current)} onChange={e => editScene({ headline: e.currentTarget.value.replace(/[\r\n]/g, ' ') })} />
          </label>
          <label className={s.field}>
            <span className={s.row}>Caption <span aria-hidden="true">{scene.caption.length} / 84</span></span>
            <textarea value={scene.caption} aria-label="Caption" rows={3} maxLength={84}
              onFocus={() => select(current)} onChange={e => editScene({ caption: e.currentTarget.value.replace(/[\r\n]/g, ' ') })} />
          </label>
          {suggestions.length > 0 && <details className={s.suggestions}>
            <summary>Headlines from your interface</summary>
            {suggestions.map(text => <button key={text} type="button"
              onClick={() => editScene({ headline:text })}>{text}</button>)}
          </details>}
          <label className={s.timing}>
            Duration
            <input type="range" aria-label="Scene duration" min={2} max={7} step={0.1} value={scene.seconds}
              aria-valuetext={scene.seconds + ' seconds'} onChange={e => editScene({ seconds: e.currentTarget.valueAsNumber })} />
            <span>{scene.seconds.toFixed(1)}s</span>
          </label>
          {!playing && readTime > scene.seconds + 0.3 && <p className={s.reading}>
            {readTime > 7 || transport.duration - scene.seconds + readTime > 26.001
              ? 'Shorten the text to give viewers time to read it.'
              : <>Give viewers more time to read.
                <button type="button" onClick={() => editScene({ seconds: readTime })}>Use {readTime}s</button>
              </>}
          </p>}
        </section>

        <section className={s.group}>
          <div className={s.styles}>
            <FilmStyle value={plan.style} onChange={chooseStyle} disabled={false} />
          </div>
          {plan.style === 'scratch' && (
            <StyleBrief value={plan.styleBrief ?? ''} onChange={styleBrief =>
              update({ styleBrief, accent: scratchAccent(styleBrief) }, 'styleBrief')} />
          )}
          <div className={s.row}>
            <span className={s.label}>Accent</span>
            <div className={s.swatches}>
              {colors.map(color => (
                <button type="button" key={color} aria-label={'Choose ' + color} aria-pressed={plan.accent.toLowerCase() === color}
                  onClick={() => { if (plan.accent !== color) update({ accent: color }) }}>
                  <span style={{ background: color }}>{plan.accent.toLowerCase() === color && <Check size={13} strokeWidth={3} />}</span>
                </button>
              ))}
              <label title={'Custom accent ' + plan.accent} className={s.custom}>
                <input type="color" aria-label="Custom accent" value={plan.accent} onChange={e => update({ accent: e.currentTarget.value }, 'accent')} />
                <span style={{ background: colors.includes(plan.accent.toLowerCase()) ? undefined : plan.accent }} />
              </label>
            </div>
          </div>
        </section>

        <section className={s.group} onDragOver={e => e.preventDefault()} onDrop={e => {
          e.preventDefault()
          void upload(e.dataTransfer.files[0])
        }}>
          <h2>Product screenshot</h2>
          <input type="file" hidden ref={input} accept="image/jpeg,image/png,image/webp" aria-label="Screenshot file" onChange={e => {
            void upload(e.currentTarget.files?.[0])
            e.currentTarget.value = ''
          }} />
          <div className={s.imageRow}>
            <button type="button" className={s.image} aria-label={url ? 'Replace screenshot' : 'Add screenshot'} onClick={() => input.current?.click()} disabled={loading}>
              {url && image ? <img src={url} alt="" /> : <ImagePlus size={19} />}
              <span>{loading ? 'Reading image…' : url ? 'Replace screenshot' : 'Add screenshot'}
                <small>PNG, JPEG or WebP up to 8 MB</small>
              </span>
            </button>
            {url && <button type="button" className={s.icon} disabled={loading} onClick={removeImage} aria-label="Remove screenshot"><X size={17} /></button>}
          </div>
          {imageError && <p className={s.error} role="alert">{imageError}</p>}
        </section>
        <AudioTracks film={film} onChange={edit} onLoadingChange={setAudioLoading} />
      </aside>
    </div>
    {showPrompt && <Prompt film={film} close={() => setShowPrompt(false)} />}
  </section>
}
