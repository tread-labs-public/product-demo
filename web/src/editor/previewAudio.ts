import type { Film } from '../model'
import { loadTracks, maxSeconds, TrackError } from '../audio.ts'
import { fps, mixedScenes, stereo, timelineFor } from '../soundtrack.ts'

export async function startPreviewAudio(film: Film, position: number, signal: AbortSignal) {
  signal.throwIfAborted()
  const timing = timelineFor(film.plan.scenes)
  if (timing.frames > maxSeconds * fps) {
    throw new TrackError(`Shorten the film to ${maxSeconds} seconds to preview sound.`)
  }

  const context = new AudioContext()
  let playing: AudioBufferSourceNode | undefined
  let cancelStartup: ((reason: unknown) => void) | undefined
  function stop() {
    signal.removeEventListener('abort', stop)
    if (signal.aborted) cancelStartup?.(signal.reason)
    playing?.stop()
    playing?.disconnect()
    void context.close().catch(() => {})
  }
  signal.addEventListener('abort', stop, { once: true })

  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    // Some browsers leave resume() pending when playback is blocked.
    const interrupted = new Promise<never>((_, reject) => {
      cancelStartup = reject
      timer = setTimeout(() => reject(new Error('Audio startup timed out.')), 2000)
    })
    const [, tracks] = await Promise.race([Promise.all([context.resume(), loadTracks(film)]), interrupted])
    signal.throwIfAborted()
    if (context.state !== 'running') throw new Error('Audio playback is unavailable.')

    // Mix from zero so a mid-scene resume uses exactly the same ducking as the export.
    const buffer = new AudioBuffer({ ...stereo, length: timing.audioLength })
    for (const { sound, offset } of mixedScenes(timing, tracks)) {
      buffer.copyToChannel(sound.getChannelData(0), 0, offset)
      buffer.copyToChannel(sound.getChannelData(1), 1, offset)
    }
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    const origin = context.currentTime
    source.start(origin, position)
    playing = source
    return () => context.state === 'running' ? context.currentTime - origin : null
  } catch (error) {
    if (!signal.aborted) stop()
    throw error
  } finally {
    cancelStartup = undefined
    clearTimeout(timer)
  }
}
