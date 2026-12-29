import {
  Download, Maximize, Pause, Pencil, Play, Plus, SkipBack, SkipForward, Volume2, VolumeX, X,
} from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { CommentLane, CommentList, useComments } from './Comments'
import { BARS, FPS, clock, downloadName, frameAt, ruler, useLaneWidth, useMediaInfo, useStrip } from './media'
import s from './bench.module.css'

export type PlayerProps = {
  src: string
  poster?: string
  title: string
  draftTitle?: string
  projectId: string
  onEdit?: (frame: number) => void
  onClose?: () => void
}

const TRACKS = [
  ['comments', 'Comments'],
  ['frames', 'Frames'],
  ['sound', 'Sound'],
] as const

export default function Player(props: PlayerProps) {
  return <Bench key={JSON.stringify([props.projectId, props.src])} {...props} />
}

function Bench({ src, poster, title, draftTitle, projectId, onEdit, onClose }: PlayerProps) {
  const source = /^(blob:|data:video\/)/.test(src) ? src : ''
  const panel = useRef<HTMLElement>(null)
  useEffect(() => { panel.current?.focus({preventScroll:true}) }, [])
  const video = useRef<HTMLVideoElement>(null)
  const glow = useRef<HTMLCanvasElement>(null)
  const [aspect, setAspect] = useState(16 / 9)
  const [now, setNow] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(false)
  const [failed, setFailed] = useState(!source)
  const [warning, setWarning] = useState('')
  const [show, setShow] = useState({ comments: true, frames: true, sound: true })
  const comments = useComments(projectId)
  const { ref: slider, width } = useLaneWidth()
  const strip = useStrip(source, duration, aspect, width)
  const { extension, wave } = useMediaInfo(source)
  const ready = duration > 0 && !failed
  const last = Math.max(0, Math.ceil(duration * FPS - 0.001) - 1)
  const frame = Math.min(last, frameAt(now))
  const fraction = duration ? Math.min(1, now / duration) : 0
  const progress = `${fraction * 100}%`

  function seek(t: number) {
    const v = video.current
    if (!v || !ready) return
    v.pause()
    comments.setComposing(false)
    v.currentTime = Math.max(0, Math.min(t, duration))
    setNow(v.currentTime)
  }

  function jump(n: number) {
    // Seek inside the frame so rounding cannot land on the previous picture.
    seek((Math.max(0, Math.min(n, last)) + 0.5) / FPS)
  }

  function step(delta: number) {
    jump(Math.min(last, frameAt(video.current?.currentTime ?? now)) + delta)
  }

  function toggle() {
    const v = video.current
    if (!v || !ready) return
    if (!v.paused) v.pause()
    else {
      setWarning('')
      comments.setComposing(false)
      void v.play().catch(error => {
        if (error.name !== 'AbortError') setWarning('Playback failed. Try opening the downloaded video.')
      })
    }
  }

  function comment() {
    if (!ready) return
    video.current?.pause()
    setNow(video.current?.currentTime ?? now)
    setShow(prev => ({ ...prev, comments: true }))
    comments.setComposing(true)
    comments.input.current?.focus()
  }

  function closeComposer() {
    comments.setComposing(false)
    slider.current?.focus({ preventScroll: true })
  }

  function paint() {
    const v = video.current
    const c = glow.current
    if (v && c && v.readyState >= 2) c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
  }

  useEffect(() => {
    if (!playing) return
    let id = requestAnimationFrame(function tick() {
      if (video.current) setNow(video.current.currentTime)
      paint()
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [playing])

  useEffect(() => {
    const v = video.current
    if (!v) return
    const change = () => { v.controls = document.fullscreenElement === v }
    document.addEventListener('fullscreenchange', change)
    return () => document.removeEventListener('fullscreenchange', change)
  }, [])

  async function fullScreen() {
    const v = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    if (!v) return
    try {
      if (document.fullscreenEnabled && v.requestFullscreen) await v.requestFullscreen()
      else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen()
      else setWarning('Full screen is unavailable in this browser.')
    } catch {
      setWarning('Full screen is unavailable in this browser.')
    }
  }

  function at(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    return (e.clientX - rect.left) / rect.width * duration
  }

  function onKey(e: KeyboardEvent<HTMLElement>) {
    const el = e.target as HTMLElement
    if (e.metaKey || e.ctrlKey || e.altKey || e.nativeEvent.isComposing) return
    if (e.key === 'Escape' && comments.composing) {
      e.stopPropagation()
      closeComposer()
    } else if (el.closest('input, textarea, select') || !ready) return
    else if (e.key === ',') step(-1)
    else if (e.key === '.') step(1)
    else if (e.key.toLowerCase() === 'c') comment()
    else if (e.key === ' ' && !el.closest('button, a')) toggle()
    else if (el !== slider.current) return
    else if (e.key === 'ArrowLeft') step(e.shiftKey ? -FPS : -1)
    else if (e.key === 'ArrowRight') step(e.shiftKey ? FPS : 1)
    else if (e.key === 'Home') jump(0)
    else if (e.key === 'End') jump(last)
    else return
    e.preventDefault()
  }

  return (
    <section ref={panel} tabIndex={-1} aria-label={`${title} player`} className={s.bench} onKeyDown={onKey}>
      <header className={s.header}>
        <h2 title={title}>{title}</h2>
        {onEdit && (
          <button type="button" onClick={() => onEdit(frame)} className={s.button} aria-label="Edit video" title="Edit video">
            <Pencil size={14} /><span>Edit</span>
          </button>
        )}
        {extension && (
          <a className={`${s.button} ${s.download}`} download={downloadName(title, extension)} href={source}
            aria-label="Download video" title={`Download ${extension.toUpperCase()}`}>
            <Download size={15} /><span>Download</span>
          </a>
        )}
        {onClose && (
          <button type="button" className={s.quietButton} aria-label="Close player" title="Close player" onClick={onClose}>
            <X size={18} />
          </button>
        )}
      </header>
      {draftTitle && (
        <p className={s.warning} role="status">
          Last cut · Render “{draftTitle}” again to include your latest edits in the video and download.
        </p>
      )}

      <div className={s.stage} style={{ '--ar': aspect } as CSSProperties}>
        <canvas ref={glow} width={32} height={18} aria-hidden="true" className={s.glow} />
        <video ref={video} playsInline preload="auto" src={source || undefined}
          poster={poster && /^(blob:|data:image\/)/.test(poster) ? poster : undefined}
          className={s.video} muted={muted} aria-label={`${title} preview`}
          onLoadedMetadata={e => {
            const v = e.currentTarget
            if (v.videoHeight) setAspect(v.videoWidth / v.videoHeight)
            // Some recorded WebM files only report their length after a seek past the end.
            if (v.duration === Infinity) v.currentTime = 1e10
          }}
          onDurationChange={e => {
            const v = e.currentTarget
            if (Number.isFinite(v.duration) && v.duration > 0) {
              if (!duration && v.currentTime >= v.duration) v.currentTime = 0
              setDuration(v.duration)
            }
          }}
          onError={() => setFailed(true)}
          onLoadedData={paint}
          onTimeUpdate={e => setNow(e.currentTarget.currentTime)}
          onSeeked={e => { setNow(e.currentTarget.currentTime); paint() }}
          onPlay={() => setPlaying(true)}
          onVolumeChange={e => setMuted(e.currentTarget.muted)}
          onPause={e => { setPlaying(false); setNow(e.currentTarget.currentTime) }}
          onEnded={() => setPlaying(false)}
          onClick={e => {
            if (e.currentTarget.controls) return
            toggle()
            slider.current?.focus({ preventScroll: true })
          }}
        />
        {failed && <p className={s.error} role="alert">This video couldn’t be played.</p>}
      </div>

      <div className={s.bar}>
        <div role="group" aria-label="Playback" className={s.keys}>
          <button type="button" onClick={() => jump(0)} disabled={!ready} aria-label="Go to the start" title="Go to the start" className={s.button}>
            <SkipBack size={16} />
          </button>
          <button type="button" onClick={() => step(-1)} disabled={frame <= 0 || !ready} aria-label="Back one frame" title="Back one frame (,)" className={s.button}>−1f</button>
          <button type="button" onClick={toggle} disabled={!ready} aria-label={playing ? 'Pause' : 'Play'} title="Play or pause (Space)" className={`${s.button} ${s.primary} ${s.play}`}>
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <button type="button" onClick={() => step(1)} disabled={frame >= last || !ready} aria-label="Forward one frame" title="Forward one frame (.)" className={s.button}>+1f</button>
          <button type="button" onClick={() => jump(last)} disabled={!ready} aria-label="Go to the end" title="Go to the end" className={s.button}>
            <SkipForward size={16} />
          </button>
        </div>
        <p className={s.time}>
          {clock(now)} <span>/ {clock(duration)}</span>
          {ready && <span className={s.count} title="30 frames per second">frame {frame + 1} of {last + 1}</span>}
        </p>
        <div className={s.keys}>
          <button type="button" onClick={() => setMuted(!muted)} aria-label={muted ? 'Unmute' : 'Mute'}
            title={muted ? 'Unmute' : 'Mute'} aria-pressed={muted} className={s.button}>
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <button type="button" disabled={!ready} onClick={fullScreen} aria-label="Full screen" title="Full screen" className={s.button}>
            <Maximize size={16} />
          </button>
        </div>
      </div>
      {warning && <p role="alert" className={s.warning}>{warning}</p>}

      <section aria-label="Timeline" className={s.tracks}>
        <div className={s.head}>
          <span className={s.label}>Show</span>
          <div role="group" aria-label="Show on the timeline" className={s.filters}>
            {TRACKS.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={show[k]} onClick={() => {
                setShow(prev => ({ ...prev, [k]: !prev[k] }))
                if (k === 'comments') comments.setComposing(false)
              }}>{label}</button>
            ))}
          </div>
          <button type="button" onClick={comment} disabled={!ready} aria-label="Comment here" title="Comment here (C)" className={s.add}>
            <Plus size={14} /><span>Comment<span className={s.here}> here</span></span><span className={s.at}>at {clock(now)}</span>
          </button>
          <p className={s.hint}>
            <kbd>Space</kbd> play / pause <kbd>,</kbd> <kbd>.</kbd> step <kbd>C</kbd> comment
          </p>
        </div>
        <div className={s.body}>
          {show.comments && (
            <CommentLane comments={comments} frame={frame} jump={jump} duration={duration}
              width={width} fraction={fraction} start={comment} close={closeComposer} />
          )}
          <div className={s.scrubs}>
            <div className={s.row}>
              <span className={s.label} />
              <div className={`${s.lane} ${s.ruler}`}>
                {ruler(duration, width).map(t => {
                  const ratio = duration ? t / duration : 0
                  const x = Math.max(20, Math.min(width - 20, ratio * width))
                  if (Math.abs(x - Math.max(20, Math.min(width - 20, fraction * width))) < 46) return null
                  return <span key={t} className={s.tick} style={{ left: x }}>{clock(t)}</span>
                })}
                <span className={s.handle} style={{ left: `clamp(22px, ${progress}, 100% - 22px)` }}>{clock(now)}</span>
              </div>
            </div>
            <div className={s.row} hidden={!show.frames}>
              <span className={s.label}>Frames</span>
              <div className={`${s.lane} ${s.frames}`}><canvas ref={strip} aria-hidden="true" /></div>
            </div>
            {show.sound && (
              <div className={s.row}>
                <span className={s.label}>Sound</span>
                <div className={`${s.lane} ${s.sound}`}>
                  {wave ? (
                    <>
                      <svg viewBox={`0 0 ${BARS} 100`} preserveAspectRatio="none" aria-hidden="true">
                        <path d={wave} stroke="currentColor" strokeWidth=".55" />
                      </svg>
                      <svg viewBox={`0 0 ${BARS} 100`} preserveAspectRatio="none" aria-hidden="true"
                        className={s.played} style={{ clipPath: `inset(0 ${100 - fraction * 100}% 0 0)` }}>
                        <path d={wave} stroke="currentColor" strokeWidth=".55" />
                      </svg>
                    </>
                  ) : (
                    <p className={s.quiet}>{wave === null && !failed ? 'Reading audio…' : 'No waveform available'}</p>
                  )}
                </div>
              </div>
            )}
            <div ref={slider} role="slider" tabIndex={0} aria-label="Playhead"
              aria-valuemin={0} aria-valuemax={last} aria-valuenow={frame}
              aria-valuetext={`${clock(now)}, frame ${frame + 1} of ${last + 1}`} aria-disabled={!ready}
              className={s.scrub} onPointerDown={e => {
                if (!ready || e.button !== 0) return
                e.currentTarget.setPointerCapture(e.pointerId)
                e.currentTarget.focus({ preventScroll: true })
                seek(at(e))
              }}
              onPointerMove={e => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(at(e))
              }}
            />
          </div>
          <div className={s.over} aria-hidden="true"><span className={s.line} style={{ left: progress }} /></div>
        </div>
        {show.comments && <CommentList comments={comments} frame={frame} jump={jump} />}
      </section>
    </section>
  )
}
