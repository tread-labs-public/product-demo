import { ArrowUpRight, ArrowRight, Check, Copy, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

export const repository = 'https://github.com/tread-labs-public/product-demo'
export const install = 'npm install -D @tread-labs/product-demo'
declare const __MEDIA_RELEASE__: string
export const galleryUrl = '/showcase/gallery.json?v=' + __MEDIA_RELEASE__

export function filmAsset(name: string, extension: 'mp4' | 'jpg' | 'en.vtt') {
  const folder = name.startsWith('film-') ? '/showcase/' : '/films/'
  return folder + name + '.' + extension + '?v=' + __MEDIA_RELEASE__
}

// A detached player can keep downloading and stall the next film until garbage collection.
export function releaseOnClose(video: HTMLVideoElement | null) {
  if (!video) return
  return () => {
    video.pause()
    video.removeAttribute('src')
    video.load()
  }
}

export const examples = [
  { key: 'launch', name: 'Launch', length: '0:22', title: 'Rove · The river loop' },
  { key: 'pro-max', name: 'Pro Max', length: '0:23', title: 'Rondo · Four seats together' },
  { key: 'signal', name: 'Signal', length: '0:30', title: 'Crowdwave · Where do we play next?' },
  { key: 'pixel-ember', name: 'Pixel Ember', length: '0:12', title: 'Hopkit · Make Mochi jump' },
] as const

export const looks = [
  ...examples,
  { key: 'scratch', name: 'Start from scratch', length: '', title: 'Start from scratch' },
] as const

export function Github({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 .7A11.56 11.56 0 0 0 8.35 23.2c.58.1.8-.25.8-.56l-.02-2.16c-3.22.7-3.9-1.37-3.9-1.37-.52-1.34-1.28-1.7-1.28-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.2 1.77 1.2 1.03 1.76 2.7 1.25 3.36.95.1-.75.4-1.25.73-1.54-2.57-.3-5.28-1.3-5.28-5.72 0-1.26.45-2.29 1.2-3.1-.12-.29-.52-1.46.12-3.06 0 0 .98-.31 3.18 1.19A11 11 0 0 1 12 6.24c.98 0 1.96.13 2.88.39 2.21-1.5 3.18-1.19 3.18-1.19.64 1.6.24 2.77.12 3.06.75.81 1.2 1.84 1.2 3.1 0 4.44-2.71 5.42-5.3 5.71.42.36.8 1.07.8 2.16l-.02 3.17c0 .31.21.67.8.56A11.56 11.56 0 0 0 12 .7Z" />
    </svg>
  )
}

export function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="topbar">
      <nav className="shell">
        <a href="/" className="wordmark">
          <img src="/mark.svg" alt="" width="32" height="32" />
          Product Demo
        </a>
        {children ?? (
          <>
            <a className="navtext" href="/examples">
              Examples
            </a>
            <a className="navtext" href={repository + '#quick-start'} target="_blank" rel="noreferrer">
              Docs <ArrowUpRight size={14} />
            </a>
            <a
              className="gitlink"
              href={repository}
              aria-label="GitHub repository"
              target="_blank"
              rel="noreferrer"
            >
              <Github size={19} />
              <span>GitHub</span>
            </a>
            <a className="pd-btn" href="/studio">
              Make a video <ArrowRight size={16} />
            </a>
          </>
        )}
      </nav>
    </header>
  )
}

export function Install() {
  const [status, setStatus] = useState('')
  const text = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!status) return
    const timer = setTimeout(() => setStatus(''), 2200)
    return () => clearTimeout(timer)
  }, [status])
  async function copy() {
    try {
      await navigator.clipboard.writeText(install)
      setStatus('Copied')
    } catch {
      if (text.current) window.getSelection()?.selectAllChildren(text.current)
      setStatus('Select and copy')
    }
  }
  return (
    <div className="install">
      <span aria-hidden="true">$</span>
      <code ref={text}>{install}</code>
      <button onClick={copy} aria-label="Copy install command" title="Copy install command">
        {status === 'Copied' ? <Check size={17} /> : <Copy size={16} />}
      </button>
      <small role="status">{status}</small>
    </div>
  )
}

export function Modal({
  label,
  close,
  children,
  required = false,
}: {
  label: string
  close: () => void
  children: ReactNode
  required?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      className="pd-modal"
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        if (required) e.preventDefault()
      }}
      onClose={close}
      onClick={(e) => {
        if (!required && e.target === ref.current) close()
      }}
    >
      <article>
        <header>
          <h2>{label}</h2>
          {!required && (
            <button aria-label="Close" onClick={close}>
              <X size={19} />
            </button>
          )}
        </header>
        {children}
      </article>
    </dialog>
  )
}

export function message(e: unknown) {
  return e instanceof Error ? e.message : 'Please try again.'
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch('/api/' + path, init)
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Please try again.')
  return data
}
