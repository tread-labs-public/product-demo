import {
  AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality,
  WebMOutputFormat, canEncodeAudio, canEncodeVideo,
} from 'mediabunny'
import type { Film, Scene } from './model'
import { drawFrame } from './motion'

const fps = 30
const sampleRate = 48_000
const stereo = { sampleRate, numberOfChannels: 2 }
const audioQuality = new Quality({ bitrate: 192_000 })
const videoQuality = new Quality({ quality: 'very-high', preferBitrate: true })

function interruptible<T>(operation: Promise<T>, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    operation.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
    if (signal.aborted) abort()
  })
}

async function loadImage(url: string | undefined, signal: AbortSignal) {
  if (!url) return
  if (!/^data:image\/[a-z0-9.+-]+[;,]/i.test(url)) {
    throw new Error('The screenshot must be an embedded image. Upload it again to export.')
  }
  const image = new Image()
  image.src = url
  try {
    await interruptible(image.decode(), signal)
    return image
  } catch (cause) {
    image.removeAttribute('src')
    signal.throwIfAborted()
    throw new Error('Couldn’t read the screenshot. Try another image.', { cause })
  }
}

function effects(scene: Scene, frames: number, last: boolean) {
  // Leave two AAC packets of silence for encoder padding so the video determines playback length.
  const padding = last && scene.kind === 'end' && frames >= fps / 2 ? 2048 : 0
  const buffer = new AudioBuffer({ ...stereo, length: frames * (sampleRate / fps) - padding })
  const left = buffer.getChannelData(0)
  const right = buffer.getChannelData(1)
  let seed = 17

  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 0x80000000 - 1
  }

  function slide(seconds: number, gain: number) {
    const length = Math.min(buffer.length, Math.round(seconds * sampleRate))
    let low = 0
    let high = 0
    for (let i = 0; i < length; i++) {
      const t = i / length
      const v = noise()
      low += 0.035 * (v - low)
      high += (0.24 - 0.16 * t) * (v - high)
      const air = (high - low) * gain * Math.sin(Math.PI * t) ** 2
      left[i] += air * (1.15 - 0.3 * t)
      right[i] += air * (0.85 + 0.3 * t)
    }
  }

  function tap(at: number, gain: number, pitch: number, pan: number) {
    const start = Math.round(at * sampleRate)
    const length = Math.min(buffer.length - start, sampleRate * 0.28)
    let texture = 0
    let phase = 0
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate
      texture += 0.32 * (noise() - texture)
      phase += 2 * Math.PI * pitch * (1 + 2.8 * Math.exp(-95 * t)) / sampleRate
      const body = Math.sin(phase) * Math.exp(-(18 + pitch * 0.12) * t)
      const contact = (texture + 0.35 * Math.sin(phase * 5.3)) * Math.exp(-155 * t)
      const fade = Math.min(1, i / 48, (length - i) / 240)
      const sample = gain * fade * (body + contact)
      left[start + i] += sample * (1 - pan)
      right[start + i] += sample * (1 + pan)
    }
  }

  if (scene.kind === 'hook') tap(0, 0.29, 83, 0)
  if (scene.kind === 'product') {
    tap(0, 0.21, 112, -0.1)
    slide(0.24, 0.065)
  }
  if (scene.kind === 'detail') {
    tap(0, 0.15, 129, -0.08)
    // Keep the press aligned with the expand control in motion-source.
    const press = Math.min(0.65, scene.seconds * 0.42)
    tap(press, 0.16, 268, 0.12)
    tap(press + 0.085, 0.08, 408, 0.12)
  }
  if (scene.kind === 'result') {
    tap(0, 0.24, 96, 0.06)
    slide(0.16, 0.045)
  }
  if (scene.kind === 'end') tap(0, 0.08, 72, 0)
  return buffer
}

const formats = [
  { audio: 'aac', video: ['avc'], container: Mp4OutputFormat },
  { audio: 'opus', video: ['vp9', 'vp8'], container: WebMOutputFormat },
] as const

async function* profiles(signal: AbortSignal) {
  for (const format of formats) {
    const audio = { ...stereo, quality: audioQuality }
    if (!await interruptible(canEncodeAudio(format.audio, audio), signal)) continue
    for (const width of [1920, 1280]) {
      const height = width * 9 / 16
      const video = { width, height, frameRate: fps, quality: videoQuality }
      for (const codec of format.video) {
        if (await interruptible(canEncodeVideo(codec, video), signal)) {
          yield { width, height, codec, audioCodec: format.audio, container: new format.container() }
        }
      }
    }
  }
}

class EncoderError extends Error {}

function timelineFor(scenes: Scene[]) {
  let seconds = 0
  return scenes.map(scene => {
    if (!Number.isFinite(scene.seconds) || scene.seconds <= 0) throw new Error('Check the scene lengths before exporting.')
    // Round cumulative boundaries once so edits to scene lengths never accumulate drift.
    seconds += scene.seconds
    return { scene, end: Math.round(seconds * fps) }
  })
}

export async function exportFilm(
  film: Film,
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<Blob> {
  signal.throwIfAborted()
  if (!window.isSecureContext) throw new Error('Open the site over HTTPS or on localhost to export video.')
  if (typeof VideoEncoder === 'undefined' || typeof AudioEncoder === 'undefined') {
    throw new Error('This browser needs WebCodecs audio and video encoding. Try a recent desktop version of Chrome.')
  }

  const timeline = timelineFor(film.plan.scenes)
  const frames = timeline.at(-1)?.end ?? 0
  if (!Number.isSafeInteger(frames) || !frames) throw new Error('Choose a valid film length before exporting.')

  let progress = 0
  onProgress(0)
  signal.throwIfAborted()
  const [image] = await Promise.all([
    loadImage(film.image || film.source.screenshot, signal),
    interruptible(document.fonts.ready, signal),
  ])
  let failure: EncoderError | undefined

  async function encode(operation: () => Promise<void>) {
    signal.throwIfAborted()
    try {
      await interruptible(operation(), signal)
    } catch (cause) {
      signal.throwIfAborted()
      throw new EncoderError('Video encoding failed. Close other apps and retry in a recent desktop browser.', { cause })
    }
  }

  async function render(ctx: CanvasRenderingContext2D, video: CanvasSource, audio: AudioBufferSource) {
    let frame = 0
    let lastYield = performance.now()
    for (const { scene, end } of timeline) {
      if (end <= frame) continue
      const sound = effects(scene, end - frame, end === frames)
      await encode(() => audio.add(sound))
      for (; frame < end; frame++) {
        signal.throwIfAborted()
        const time = frame / fps
        drawFrame(ctx, film, time, image)
        if (ctx.isContextLost?.()) throw new EncoderError('The canvas was lost. Close other tabs and try again.')
        await encode(() => video.add(time, 1 / fps))
        const fraction = (frame + 1) / frames * 0.98
        if (fraction > progress) {
          progress = fraction
          onProgress(progress)
        }
        if (performance.now() - lastYield > 50) {
          await new Promise(resolve => setTimeout(resolve, 0))
          lastYield = performance.now()
        }
      }
    }
  }

  try {
    for await (const { width, height, codec, audioCodec, container } of profiles(signal)) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d', { alpha: false })
      if (!ctx) throw new Error('Couldn’t create a drawing surface. Close other tabs and try again.')
      const target = new BufferTarget()
      const output = new Output({ format: container, target })
      const video = new CanvasSource(canvas, { codec, quality: videoQuality })
      const audio = new AudioBufferSource({ codec: audioCodec, quality: audioQuality })
      output.addVideoTrack(video, { frameRate: fps })
      output.addAudioTrack(audio)
      try {
        await encode(() => output.start())
        await render(ctx, video, audio)
        await encode(() => output.finalize())
        signal.throwIfAborted()
        if (!target.buffer?.byteLength) throw new EncoderError('The video encoder returned an empty file.')
        const blob = new Blob([target.buffer], { type: container.mimeType })
        onProgress(1)
        return blob
      } catch (error) {
        // Some browsers accept a configuration but fail when the encoder starts.
        if (!(error instanceof EncoderError)) throw error
        failure = error
      } finally {
        canvas.width = canvas.height = 0
        if (output.state !== 'finalized') await output.cancel()
      }
    }
    throw failure ?? new Error('This browser can’t encode MP4 or WebM with sound. Try a recent desktop version of Chrome.')
  } finally {
    image?.removeAttribute('src')
  }
}
