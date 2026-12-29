import { useLayoutEffect, useRef, useState } from 'react'
import { Mic, Music, X } from 'lucide-react'
import { maxFileMB } from '../audio'
import type { Film, LocalTrack } from '../model'
import s from './editor.module.css'
import a from './audio.module.css'

const tracks = [
  ['music', 'Music', Music, 25],
  ['voiceover', 'Voiceover', Mic, 100],
] as const
type Kind = typeof tracks[number][0]
type Props = {
  film: Film
  onChange: (film: Film, field?: string) => void
  onLoadingChange: (loading: boolean) => void
}

export default function AudioTracks({ film, onChange, onLoadingChange }: Props) {
  const [busy, setBusy] = useState<Kind>()
  const [error, setError] = useState('')
  const inputs = useRef<Partial<Record<Kind, HTMLInputElement | null>>>({})
  const pending = useRef<AbortController | null>(null)
  const latest = useRef({ film, onChange })
  useLayoutEffect(() => { latest.current = { film, onChange } })
  useLayoutEffect(() => () => pending.current?.abort(), [])

  function change(kind: Kind, track?: LocalTrack, field?: string) {
    const next = { ...latest.current.film }
    if (track) next[kind] = track
    else delete next[kind]
    setError('')
    latest.current.onChange(next, field)
  }

  async function add(kind: Kind, volume: number, file?: File) {
    if (!file || pending.current) return
    const job = new AbortController()
    pending.current = job
    setError('')
    setBusy(kind)
    onLoadingChange(true)
    try {
      const { readAudio } = await import('./readAudio')
      const pcm = await readAudio(file, job.signal)
      if (job.signal.aborted) return
      if (film[kind] !== latest.current.film[kind]) {
        setError('The track changed while loading. Choose the file again.')
        return
      }
      change(kind, { name: file.name, pcm, volume })
    } catch (cause) {
      if (!job.signal.aborted) {
        setError(cause instanceof Error && cause.name === 'AudioImportError'
          ? cause.message : 'Couldn’t read this audio. Try another file.')
      }
    } finally {
      if (!job.signal.aborted) {
        pending.current = null
        setBusy(undefined)
        onLoadingChange(false)
      }
    }
  }

  return <section className={s.group + ' ' + a.audio} aria-label="Audio">
    <div className={s.row}><h2>Audio</h2><span>Optional</span></div>
    <div className={film.music || film.voiceover ? a.stack : a.pair}>
      {tracks.map(([kind, label, Icon, volume]) => {
        const track = film[kind]
        const action = (track ? 'Replace ' : 'Add ') + kind
        return <div key={kind} className={a.track}>
          <input type="file" hidden accept="audio/*,.m4a,.webm" aria-label={label + ' file'}
            ref={el => { inputs.current[kind] = el }} disabled={!!busy} onChange={event => {
              void add(kind, track?.volume ?? volume, event.currentTarget.files?.[0])
              event.currentTarget.value = ''
            }} />
          <div className={s.imageRow}>
            <button type="button" className={s.image} aria-label={action} disabled={!!busy}
              onClick={() => inputs.current[kind]?.click()}>
              <Icon size={16} aria-hidden="true" />
              <span>{busy === kind ? 'Reading…' : action}
                {track && <small title={track.name}>{track.name}</small>}
              </span>
            </button>
            {track && <button type="button" className={s.icon} disabled={!!busy}
              aria-label={'Remove ' + kind} onClick={() => change(kind)}><X size={17} /></button>}
          </div>
          {track && <label className={s.timing}>
            Volume
            <input type="range" min={0} max={100} value={track.volume} aria-label={label + ' volume'}
              aria-valuetext={track.volume + '%'} disabled={!!busy} onChange={event =>
                change(kind, { ...track, volume: event.currentTarget.valueAsNumber }, kind + '-volume')} />
            <span>{track.volume}%</span>
          </label>}
        </div>
      })}
    </div>
    {error && <p className={s.error} role="alert">{error}</p>}
    <p className={a.help}>MP3, WAV or M4A up to {maxFileMB} MB each. Files stay in this browser. Press Play to hear the mix.</p>
  </section>
}
