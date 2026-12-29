import { MessageSquare, Plus, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { updates, type Row } from '../library'
import { frameIn, momentAt, type Note } from './cut'
import { timedNotes, type Edit } from './notes'
import { FPS, timecode } from './media'
import s from './bench.module.css'

export function useComments(projectId: string) {
  const [stored, setStored] = useState<Note[]>([])
  const [local, setLocal] = useState<Edit[]>([])
  const notes = useMemo(() => local.reduce((items, edit) => edit(items), stored), [stored, local])
  const [draft, setDraft] = useState('')
  const [composing, setComposing] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)

  const sync = useCallback(
    async (edit?: Edit) => {
      const next = await timedNotes(projectId, edit).catch(() => undefined)
      if (next !== undefined) setStored(next ?? [])
      if (edit && !next) setLocal((previous) => [...previous, edit])
    },
    [projectId],
  )

  useEffect(() => {
    const refresh = () => void sync()
    const changed = (event: MessageEvent) => {
      if (event.data?.notes === projectId || event.data === 'saved' || event.data === 'logout') refresh()
    }
    updates?.addEventListener('message', changed)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    refresh()
    return () => {
      updates?.removeEventListener('message', changed)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [sync, projectId])

  function save(edit: Edit) {
    if (local.length) setLocal((previous) => [...previous, edit])
    else void sync(edit)
  }

  function post(frame: number) {
    const text = draft.trim()
    if (!text) return
    const note = { id: crypto.randomUUID(), frame, text }
    save((items) => [...items, note].sort((a, b) => a.frame - b.frame))
    setDraft('')
  }

  return {
    notes,
    temporary: local.length > 0,
    composing,
    setComposing,
    input,
    draft,
    setDraft,
    post,
    remove: (id: Note['id']) => save((items) => items.filter((n) => n.id !== id)),
  }
}

type Comments = ReturnType<typeof useComments>
type Moment = { comments: Comments; frame: number; jump: (frame: number) => void }
type LaneProps = Moment & {
  duration: number
  width: number
  fraction: number
  start: () => void
  close: () => void
}

function markers(notes: Note[], duration: number, width: number) {
  const groups: { left: number; note: Note; count: number }[] = []
  if (!duration || !width) return groups
  for (const note of notes) {
    const left = Math.min(width - 32, (width * note.frame) / FPS / duration)
    const prev = groups.at(-1)
    if (prev && left - prev.left < 36) prev.count++
    else groups.push({ left, note, count: 1 })
  }
  return groups
}

export function CommentLane({ comments, frame, jump, duration, width, fraction, start, close }: LaneProps) {
  const { notes, composing, draft, setDraft, post, input } = comments
  const groups = useMemo(() => markers(notes, duration, width), [notes, duration, width])
  const x = width * fraction
  const ahead = (groups.find((g) => g.left >= x)?.left ?? width) - x
  const previous = groups.findLast((g) => g.left < x)
  const behind = previous ? x - previous.left - 36 : x
  const left = ahead < 138 && behind > ahead
  const small = Math.max(ahead, behind) < 138
  const clear = Math.max(ahead, behind) >= 34 && behind >= 0
  const flagStart = left ? x - (small ? 30 : 132) : x

  return (
    <div className={s.row}>
      <span className={s.label}>Comments</span>
      <div className={`${s.lane} ${s.comments}`}>
        {groups.map(({ note, left: offset, count }, i) => {
          const edge = groups[i + 1]?.left ?? width
          const next = clear && flagStart > offset ? Math.min(flagStart, edge) : edge
          const label = `${timecode(note.frame)} · ${note.text}`
          return (
            <button
              key={note.id}
              type="button"
              title={label}
              aria-label={label}
              className={s.chip}
              data-active={frame === note.frame || undefined}
              style={{ left: offset, maxWidth: Math.max(32, next - offset - 4) }}
              onClick={() => jump(note.frame)}
            >
              <span className={s.face}>{count > 1 ? count : <MessageSquare size={12} />}</span>
              <span className={s.said}>{note.text}</span>
            </button>
          )
        })}
        {composing ? (
          <form
            className={s.pop}
            style={{ left: `clamp(0px, ${fraction * 100}%, max(0px, 100% - 480px))` }}
            onSubmit={(e) => {
              e.preventDefault()
              if (!draft.trim()) return
              post(frame)
              close()
            }}
          >
            <span className={s.stamp}>{timecode(frame)}</span>
            <textarea
              ref={input}
              autoFocus
              rows={1}
              maxLength={500}
              aria-label={`Comment at ${timecode(frame)}`}
              value={draft}
              placeholder="What should change?"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  e.currentTarget.form?.requestSubmit()
                }
              }}
            />
            <button type="submit" disabled={!draft.trim()} className={`${s.button} ${s.primary}`}>
              Post
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="Close the comment box"
              title="Close (Esc)"
              className={s.quietButton}
            >
              <X size={16} />
            </button>
          </form>
        ) : (
          !!duration &&
          clear && (
            <button
              type="button"
              onClick={start}
              aria-label={`Comment here at ${timecode(frame)}`}
              title="Comment here (C)"
              className={s.flag}
              data-left={left || undefined}
              data-small={small || undefined}
              style={left ? { right: `${(1 - fraction) * 100}%` } : { left: `${fraction * 100}%` }}
            >
              <Plus size={14} />
              {!small && 'Comment here'}
            </button>
          )
        )}
      </div>
    </div>
  )
}

export function CommentList({ comments, frame, jump }: Moment) {
  const { notes, temporary, remove } = comments
  return (
    <>
      {temporary && (
        <p role="alert" className={s.warning}>
          This cut couldn’t save comments. Your changes will be lost when you close the player.
        </p>
      )}
      {!!notes.length && (
        <ol className={s.notes} aria-label="Timed comments">
          {notes.map((note) => (
            <li key={note.id} data-active={frame === note.frame || undefined}>
              <button
                type="button"
                onClick={() => jump(note.frame)}
                className={s.note}
                title="Go to this frame"
              >
                <span>{timecode(note.frame)}</span>
                <span>
                  {note.origin && <small className={s.earlier}>Earlier cut · {timecode(note.origin.frame)}</small>}
                  {note.text}
                </span>
              </button>
              <button
                type="button"
                className={s.quietButton}
                onClick={() => remove(note.id)}
                title="Delete comment"
                aria-label={`Delete comment at ${timecode(note.frame)}`}
              >
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

type EditorProps = {
  project: Row
  reviewFrame?: number
  current: number
  seek: (seconds: number) => void
}

export function EditorComments({ project, reviewFrame, current, seek }: EditorProps) {
  const { notes } = useComments(project.id + ':' + project.rendered)
  const scenes = project.film.plan.scenes
  const rendered = project.cut?.scenes ?? scenes
  const stale = project.updated !== project.rendered
  const openFrame = useEffectEvent((frame: number) => {
    seek(frameIn(momentAt(frame, rendered), scenes) / FPS)
  })
  useLayoutEffect(() => {
    if (reviewFrame !== undefined) openFrame(reviewFrame)
  }, [reviewFrame])

  if (!notes.length && !stale) return null
  return (
    <section className={s.feedback} aria-label="Review comments">
      {stale && <p className={s.warning}>
        Last cut{project.cut && ` “${project.cut.title}”`} · Render again to include your edits.
      </p>}
      {!!notes.length && (
        <details open>
          <summary>Comments on the last cut · {notes.length}</summary>
          <ol className={s.notes}>
            {notes.map((note) => {
              const moment = note.origin ?? momentAt(note.frame, rendered)
              return (
                <li key={note.id} data-active={moment.scene === current || undefined}>
                  <button type="button" className={s.note} onClick={() => seek(frameIn(moment, scenes) / FPS)}>
                    <span>Scene {moment.scene + 1} · {timecode(moment.frame)}{note.origin && ' · Earlier cut'}</span>
                    <span>{note.text}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        </details>
      )}
    </section>
  )
}
