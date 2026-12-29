import {
  AudioBufferSource, BufferTarget, CanvasSource, Mp4OutputFormat, Output, Quality,
  WebMOutputFormat, canEncodeAudio, canEncodeVideo,
} from 'mediabunny'
import type { Film } from './model'
import { drawFrame } from './motion'
import { preparePawdex } from './pawdex-pets'
import { loadTracks } from './audio'
import { fps, mixedScenes, stereo, timelineFor } from './soundtrack'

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

  const timing = timelineFor(film.plan.scenes)
  const { frames } = timing

  let progress = 0
  onProgress(0)
  signal.throwIfAborted()
  const tracks = await interruptible(loadTracks(film), signal)
  signal.throwIfAborted()
  const [image] = await Promise.all([
    loadImage(film.image || film.source.screenshot, signal),
    interruptible(document.fonts.ready, signal),
    !film.source.revision && film.source.fullName === 'Example/Pawdex' && interruptible(preparePawdex(), signal),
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
    for (const { sound, end } of mixedScenes(timing, tracks)) {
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
