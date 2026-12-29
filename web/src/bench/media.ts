import { useEffect, useRef, useState } from 'react'

export const FPS = 30
export const BARS = 400

export function clock(t: number) {
  const secs = Math.max(0, Math.floor(t))
  return `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`
}

export const frameAt = (t: number) => Math.max(0, Math.floor(t * FPS + 1e-6))
export const timecode = (frame: number) => `${clock(frame / FPS)}:${String(frame % FPS).padStart(2, '0')}`

export function ruler(duration: number, width: number) {
  const slots = Math.max(2, Math.min(8, Math.floor(width / 64)))
  const step = [1, 2, 5, 10, 15, 30, 60, 120, 300].find(n => duration / n <= slots)
    ?? Math.ceil(duration / slots / 60) * 60
  return Array.from({ length: Math.floor(duration / step) + 1 }, (_, i) => i * step)
}

export function useLaneWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const observer = new ResizeObserver(() => setWidth(el.clientWidth))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

export function useStrip(src: string, duration: number, aspect: number, width: number) {
  const strip = useRef<HTMLCanvasElement>(null)
  const cells = Math.min(32, Math.round(width / (48 * aspect)))
  useEffect(() => {
    const canvas = strip.current
    if (!canvas || !src || !duration || !cells) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const h = 96
    const w = Math.round(h * aspect)
    canvas.width = cells * w
    canvas.height = h

    // Seek a separate decoder one frame at a time so playback stays uninterrupted.
    const probe = document.createElement('video')
    probe.muted = true
    probe.playsInline = true
    let i = 0
    const seek = () => { probe.currentTime = ((i + 0.5) / cells) * duration }
    const release = () => {
      probe.onloadedmetadata = probe.onseeked = probe.onerror = null
      probe.removeAttribute('src')
      probe.load()
    }
    probe.onloadedmetadata = seek
    probe.onerror = release
    probe.onseeked = () => {
      ctx.drawImage(probe, i * w, 0, w, h)
      i++
      if (i < cells) seek()
      else release()
    }
    probe.src = src
    return release
  }, [src, duration, aspect, cells])
  return strip
}

function wavePath(samples: Float32Array) {
  const size = samples.length / BARS
  const peaks = Array.from({ length: BARS }, (_, i) => {
    let peak = 0
    for (let j = Math.floor(i * size); j < Math.floor((i + 1) * size); j += 4) {
      peak = Math.max(peak, Math.abs(samples[j]))
    }
    return peak
  })
  const loudest = Math.max(...peaks)
  if (!loudest) return ''
  return peaks.map((p, i) => {
    const height = Math.max(1, Math.round(p * 48 / loudest))
    return `M${i + 0.5} ${50 - height}v${height * 2}`
  }).join('')
}

export function useMediaInfo(src: string) {
  const [extension, setExtension] = useState('')
  const [wave, setWave] = useState<string | null>(null)
  useEffect(() => {
    if (!src.startsWith('blob:') && !src.startsWith('data:video/')) return
    const abort = new AbortController()
    const { signal } = abort
    async function read() {
      const file = await (await fetch(src, { signal })).blob()
      const header = new DataView(await file.slice(0, 4).arrayBuffer())
      if (signal.aborted) return
      // Blob addresses have no extension. WebM starts with the EBML header.
      setExtension(header.getUint32(0) === 0x1a45dfa3 ? 'webm' : 'mp4')
      const bytes = await file.arrayBuffer()
      if (signal.aborted) return
      const audio = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes)
      if (!signal.aborted) setWave(wavePath(audio.getChannelData(0)))
    }
    read().catch(() => { if (!signal.aborted) setWave('') })
    return () => abort.abort()
  }, [src])
  return { extension, wave }
}

export function downloadName(title: string, extension: string) {
  const stem = title.trim().replace(/\.(webm|mp4)$/i, '').replace(/[\\/:*?"<>|]/g, '-')
  return `${stem || 'video'}.${extension}`
}
