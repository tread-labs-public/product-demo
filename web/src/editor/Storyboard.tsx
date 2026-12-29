import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Maximize, Minimize, Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react'
import type { Film } from '../model'
import { TrackError } from '../audio'
import { fps } from '../soundtrack'
import { startPreviewAudio } from './previewAudio'
import { drawFrame } from '../motion'
import { preparePawdex } from '../pawdex-pets'
import s from './editor.module.css'

export const sceneLabels = {
  hook: 'Opening',
  product: 'Product',
  detail: 'Detail',
  result: 'Result',
  end: 'End card',
}

function clock(t: number) {
  return '0:' + t.toFixed(1).padStart(4, '0')
}

export function useTransport(film: Film, active = true) {
  const { scenes } = film.plan
  const [cursor, setCursor] = useState<number | { scene: number }>({ scene: 0 })
  const [playing, setPlaying] = useState(false)
  const [audioError, setAudioError] = useState('')
  const playback = useRef<AbortController | null>(null)
  let duration = 0
  const offsets = scenes.map(({ seconds }) => {
    const offset = duration
    duration = Math.round((duration + seconds) * 100) / 100
    return offset
  })
  const time = typeof cursor === 'number' ? Math.min(cursor, duration) : offsets[cursor.scene]
  const current = typeof cursor === 'number' ? offsets.findLastIndex(t => time >= t) : cursor.scene
  // A selected scene shows the words at rest. Play starts from its entrance.
  const still = (index: number) => offsets[index] + scenes[index].seconds * 0.55
  const frame = typeof cursor === 'number' ? Math.min(time, duration - 1 / fps) : still(current)

  function pause() {
    playback.current?.abort()
    playback.current = null
    setPlaying(false)
  }
  function seek(position: number) {
    pause()
    setCursor(position)
  }
  function select(index: number) {
    if (index < 0 || index >= scenes.length) return
    pause()
    setCursor({ scene: index })
  }
  function toggle() {
    if (playback.current) return pause()
    if (!active || document.hidden) return

    const start = time >= duration ? 0 : time
    const job = new AbortController()
    const { signal } = job
    playback.current = job
    setPlaying(true)
    setCursor(start)
    setAudioError('')
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause() }, { signal })
    window.addEventListener('pagehide', pause, { signal })

    function animate(elapsed: () => number | null) {
      if (signal.aborted) return
      let animation = 0
      let last = -1
      function tick() {
        if (signal.aborted) return
        const seconds = elapsed()
        if (seconds === null || document.hidden) return pause()
        const position = start + seconds
        if (position >= duration) return seek(duration)
        const index = Math.floor(position * fps)
        if (index !== last) setCursor(index / fps)
        last = index
        animation = requestAnimationFrame(tick)
      }
      signal.addEventListener('abort', () => cancelAnimationFrame(animation), { once: true })
      animation = requestAnimationFrame(tick)
    }

    void startPreviewAudio(film, start, signal).then(animate, error => {
      if (signal.aborted) return
      setAudioError(error instanceof TrackError ? error.message
        : 'Preview audio is unavailable. Try desktop Chrome or render to check the mix.')
      const origin = performance.now()
      animate(() => (performance.now() - origin) / 1000)
    })
  }

  useLayoutEffect(() => {
    setPlaying(false)
    setAudioError('')
    return () => {
      playback.current?.abort()
      playback.current = null
    }
  }, [film, active])

  return { playing, audioError, time, duration, current, frame, offsets, still, seek, select, toggle }
}

type FrameProps = {
  film: Film
  time: number
  image?: HTMLImageElement
  fontsReady: boolean
  large?: boolean
}

const Frame = memo(function Frame({ film, time, image, fontsReady, large }: FrameProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const glow = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    drawFrame(ctx, film, time, image)
    glow.current?.getContext('2d')?.drawImage(ctx.canvas, 0, 0, 64, 36)
  }, [film, time, image, fontsReady])
  return <>
    {large && <canvas className={s.glow} ref={glow} width={64} height={36} aria-hidden="true" />}
    <canvas ref={canvas} width={large ? 1280 : 320} height={large ? 720 : 180} className={s.frame} aria-hidden="true" />
  </>
})

type Props = {
  film: Film
  image?: HTMLImageElement
  transport: ReturnType<typeof useTransport>
}

export default function Storyboard({ film, image, transport }: Props) {
  const { playing, current, frame, time, duration, seek, select, toggle, still, offsets } = transport
  const { scenes } = film.plan
  const screen = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const [fontsReady, setFontsReady] = useState(false)
  const [artError, setArtError] = useState('')
  const needsPortraits = !film.source.revision && film.source.fullName === 'Example/Pawdex'
  const [full, setFull] = useState(false)
  const [fullError, setFullError] = useState(false)

  useEffect(() => {
    let current = true
    void Promise.all([document.fonts.ready, needsPortraits && preparePawdex()]).then(
      () => { if (current) setFontsReady(true) },
      error => { if (current) setArtError(error.message) },
    )
    return () => { current = false }
  }, [needsPortraits])

  useEffect(() => {
    const changed = () => setFull(document.fullscreenElement === screen.current)
    document.addEventListener('fullscreenchange', changed)
    return () => document.removeEventListener('fullscreenchange', changed)
  }, [])

  useLayoutEffect(() => {
    const list = strip.current
    const target = list?.children[current]
    if (!list || !target) return
    const bounds = list.getBoundingClientRect()
    const col = target.getBoundingClientRect()
    const shift = Math.min(0, col.left - bounds.left - 4) || Math.max(0, col.right - bounds.right + 4)
    if (shift) list.scrollBy({ left: shift })
  }, [current])

  const label = playing ? 'Pause' : time >= duration ? 'Replay' : 'Play'
  const Icon = playing ? Pause : time >= duration ? RotateCcw : Play

  return <div className={s.board}>
    <div className={s.screen} ref={screen}>
      <div className={s.stage}>
        <button type="button" className={s.picture} onClick={toggle} aria-label={label + ' preview'}>
          <Frame film={film} time={frame} image={image} fontsReady={fontsReady} large />
        </button>
      </div>
      <div className={s.transport}>
        <div className={s.buttons}>
          <button type="button" className={s.icon} aria-label="Previous scene" title="Previous scene (←)" disabled={!current} onClick={() => select(current - 1)}>
            <SkipBack size={15} fill="currentColor" />
          </button>
          <button type="button" className={s.play} aria-label={label} title={label + ' (Space)'} onClick={toggle}>
            <Icon size={17} fill={Icon === RotateCcw ? 'none' : 'currentColor'} />
          </button>
          <button type="button" className={s.icon} aria-label="Next scene" title="Next scene (→)" disabled={current === scenes.length - 1} onClick={() => select(current + 1)}>
            <SkipForward size={15} fill="currentColor" />
          </button>
        </div>
        <div className={s.scrub}>
          <div className={s.track} aria-hidden="true">
            <div style={{ width: (100 * time / duration) + '%' }} />
            {offsets.slice(1).map(t => <span key={t} style={{ left: (100 * t / duration) + '%' }} />)}
          </div>
          <input type="range" min={0} max={duration} step={0.01} value={time}
            aria-label="Playhead" aria-valuetext={time.toFixed(2) + ' seconds'}
            onChange={event => seek(event.currentTarget.valueAsNumber)} />
        </div>
        <span className={s.clock}>{clock(time)} <span>/ {clock(duration)}</span></span>
        {document.fullscreenEnabled && !fullError && <button type="button" className={s.icon}
          aria-label={full ? 'Exit full screen' : 'Full screen'}
          onClick={() => {
            const change = full ? document.exitFullscreen() : screen.current?.requestFullscreen()
            void change?.catch(() => setFullError(true))
          }}>
          {full ? <Minimize size={16} /> : <Maximize size={16} />}
        </button>}
      </div>
      {artError && <p role="alert" className={s.reading}>{artError}</p>}
      {transport.audioError && <p className={s.reading} role="status">{transport.audioError}</p>}
    </div>
    <section className={s.tracks} aria-label="Storyboard">
      <div className={s.row}>
        <h2>Storyboard</h2>
        <span className={s.hint}>Change scene <kbd>←</kbd> <kbd>→</kbd></span>
      </div>
      <div className={s.strip} ref={strip}>
        {scenes.map(({ kind, seconds }, index) => (
          <button type="button" key={kind} className={s.cell} data-shot
            aria-current={current === index ? 'true' : undefined}
            aria-label={'Scene ' + (index + 1) + ', ' + sceneLabels[kind] + ', ' + seconds + ' seconds'}
            onClick={() => select(index)}>
            <Frame film={film} time={still(index)} image={image} fontsReady={fontsReady} />
            <span className={s.row}><span className={s.name}>{sceneLabels[kind]}</span>{seconds}s</span>
          </button>
        ))}
      </div>
    </section>
  </div>
}
