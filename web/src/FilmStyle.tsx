import { Clock3, Eye, X } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { filmAsset, looks } from './common'
import type { Style } from './model'
import StyleArtwork from './StyleArtwork'

const descriptions: Record<Style, string> = {
  launch: 'Introduce a feature with a title and three product shots.',
  'pro-max': 'Walk through a task and show the result on screen.',
  signal: 'Show how two inputs come together in one answer.',
  'pixel-ember': 'Highlight a single action with quick pixel art cuts.',
}

function positionPreview(button: HTMLButtonElement, preview: HTMLDivElement) {
  const r = button.getBoundingClientRect()
  const above = r.top - 18
  const below = window.innerHeight - r.bottom - 18
  const left = r.left - 18
  const right = window.innerWidth - r.right - 18
  const vertical = Math.max(above, below)
  const horizontal = Math.max(left, right)
  // Keep the eye clear so the same click can pin a hover preview on short screens.
  preview.style.maxWidth = ''
  preview.style.removeProperty('--preview-height')
  const beside = preview.offsetHeight > vertical && horizontal >= 260
  if (beside) preview.style.maxWidth = horizontal + 'px'
  else preview.style.setProperty('--preview-height', vertical + 'px')
  const w = preview.offsetWidth
  const h = preview.offsetHeight
  const x = beside
    ? (left >= w || left > right ? r.left - w - 6 : r.right + 6)
    : Math.min(window.innerWidth - w - 12, Math.max(12, r.left + r.width / 2 - w / 2))
  const y = beside
    ? r.top + (r.height - h) / 2
    : (above >= h || above > below ? r.top - h - 6 : r.bottom + 6)
  preview.style.left = x + 'px'
  preview.style.top = Math.max(12, Math.min(window.innerHeight - h - 12, y)) + 'px'
}

type Look = (typeof looks)[number]

function Preview({ look, pinned }: { look: Look; pinned: RefObject<Style | null> }) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const leave = useRef<number>(undefined)
  const [open, setOpen] = useState(false)
  const cancelLeave = () => clearTimeout(leave.current)
  useEffect(() => cancelLeave, [])

  function pin() {
    pinned.current = look.key
  }

  function hideAfterLeave() {
    cancelLeave()
    leave.current = window.setTimeout(() => {
      if (!pinned.current) card.current?.hidePopover()
    }, 180)
  }

  useLayoutEffect(() => {
    if (!open) return
    const position = () => positionPreview(button.current!, card.current!)
    position()
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open])

  return (
    <>
      <button
        ref={button}
        type="button"
        className="style-eye"
        aria-label={`Preview ${look.name}`}
        aria-expanded={open}
        aria-controls={id}
        popoverTarget={id}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'mouse' || pinned.current || e.currentTarget.matches(':disabled')) return
          cancelLeave()
          card.current?.showPopover()
        }}
        onPointerLeave={hideAfterLeave}
        onClick={(e) => {
          e.preventDefault()
          cancelLeave()
          if (pinned.current === look.key) card.current?.hidePopover()
          else {
            pin()
            card.current?.showPopover()
          }
        }}
      >
        <Eye size={17} aria-hidden="true" />
      </button>
      <div
        ref={card}
        id={id}
        popover="auto"
        role="group"
        aria-label={`${look.name} preview`}
        className="style-popover"
        data-preview={look.key}
        onBeforeToggle={(e) => {
          const opening = e.newState === 'open'
          if (!opening) {
            if (pinned.current === look.key) pinned.current = null
            if (e.currentTarget.contains(document.activeElement)) button.current?.focus({ preventScroll: true })
          }
          setOpen(opening)
        }}
        onPointerEnter={cancelLeave}
        onPointerLeave={hideAfterLeave}
        onPointerDown={pin}
        onFocus={pin}
      >
        {open && (
          <>
            <div className="style-preview-head">
              <span>{look.name}</span>
              <button type="button" popoverTarget={id} popoverTargetAction="hide" aria-label="Close preview">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <video
              aria-label={look.title}
              src={filmAsset(look.key, 'mp4')}
              poster={filmAsset(look.key, 'jpg')}
              autoPlay={!window.matchMedia('(prefers-reduced-motion: reduce)').matches}
              muted
              loop
              playsInline
              controls
            >
              <track kind="captions" src={filmAsset(look.key, 'en.vtt')} srcLang="en" label="English" />
            </video>
          </>
        )}
      </div>
    </>
  )
}

type Props = { value: Style; onChange: (style: Style) => void; disabled: boolean }

export default function FilmStyle({ value, onChange, disabled }: Props) {
  const pinned = useRef<Style | null>(null)
  const id = useId()
  return (
    <fieldset disabled={disabled}>
      <legend>Film style</legend>
      <div className="looks">
        {looks.map((look) => (
          <div className="style-choice" key={look.key}>
            <label data-style={look.key}>
              <StyleArtwork style={look.key} />
              <span className="style-name">
                {look.name}
                <input
                  type="radio"
                  name="filmStyle"
                  aria-label={look.name}
                  aria-describedby={id + look.key}
                  value={look.key}
                  checked={value === look.key}
                  onChange={() => onChange(look.key)}
                />
              </span>
              <span className="style-description" id={id + look.key}>
                {descriptions[look.key]}
              </span>
              <span className="style-length">
                <Clock3 size={14} aria-hidden="true" />
                Example · {look.length}
              </span>
            </label>
            <Preview look={look} pinned={pinned} />
          </div>
        ))}
      </div>
    </fieldset>
  )
}
