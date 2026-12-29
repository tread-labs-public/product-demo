import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Maximize, Minimize, Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react'
import type { Film, Scene } from '../model'
import { drawFrame } from '../motion'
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

export function useTransport(scenes: Scene[]) {
  const [cursor, setCursor] = useState<number | { scene: number }>({ scene: 0 })
  const [start, setStart] = useState<number | null>(null)
  const playing = start !== null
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
  const frame = typeof cursor === 'number' ? Math.min(time, duration - 1 / 30) : still(current)

  function seek(position: number) {
    setStart(null)
    setCursor(position)
  }
  function select(index: number) {
    if (index < 0 || index >= scenes.length) return
    setStart(null)
    setCursor({ scene: index })
  }
  function toggle() {
    if (playing) setStart(null)
    else setStart(time >= duration ? 0 : time)
  }

  useEffect(() => {
    if (start === null) return
    const origin = performance.now()
    let animation = 0
    let last = -1
    function tick(now: number) {
      const elapsed = Math.max(0, (now - origin) / 1000) + (start ?? 0)
      const index = Math.floor(elapsed * 30)
      if (elapsed >= duration) {
        setCursor(duration)
        setStart(null)
        return
      }
      if (index !== last) setCursor(index / 30)
      last = index
      animation = requestAnimationFrame(tick)
    }
    function pauseHidden() {
      if (document.hidden) setStart(null)
    }
    animation = requestAnimationFrame(tick)
    document.addEventListener('visibilitychange', pauseHidden)
    return () => {
      cancelAnimationFrame(animation)
      document.removeEventListener('visibilitychange', pauseHidden)
    }
  }, [start, duration])

  return { playing, time, duration, current, frame, offsets, still, seek, select, toggle }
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
  const [full, setFull] = useState(false)
  const [fullError, setFullError] = useState(false)

  useEffect(() => {
    void document.fonts.ready.then(() => setFontsReady(true))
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
