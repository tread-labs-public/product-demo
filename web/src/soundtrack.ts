import type { Scene } from './model'
import { type loadTracks, makeMixer, sampleRate } from './audio.ts'

export const fps = 30
const samplesPerFrame = sampleRate / fps
export const stereo = { sampleRate, numberOfChannels: 2 }

function effects(scene: Scene, length: number) {
  const buffer = new AudioBuffer({ ...stereo, length })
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

export function timelineFor(scenes: Scene[]) {
  let seconds = 0
  const timeline = scenes.map(scene => {
    if (!Number.isFinite(scene.seconds) || scene.seconds <= 0) throw new Error('Check the scene lengths before exporting.')
    // Round cumulative boundaries once so edits to scene lengths never accumulate drift.
    seconds += scene.seconds
    return { scene, end: Math.round(seconds * fps) }
  })
  const frames = timeline.at(-1)?.end ?? 0
  if (!Number.isSafeInteger(frames) || !frames) throw new Error('Choose a valid film length before exporting.')

  // Leave two AAC packets for encoder padding so the video determines playback length.
  const lastFrames = frames - (timeline.at(-2)?.end ?? 0)
  const padding = timeline.at(-1)?.scene.kind === 'end' && lastFrames >= fps / 2 ? 2048 : 0
  const audioLength = frames * samplesPerFrame - padding
  return { timeline, frames, audioLength }
}

export function* mixedScenes(
  { timeline, audioLength }: ReturnType<typeof timelineFor>,
  tracks: Awaited<ReturnType<typeof loadTracks>>,
) {
  const mix = makeMixer(tracks, audioLength)
  let offset = 0
  for (const { scene, end } of timeline) {
    const next = Math.min(end * samplesPerFrame, audioLength)
    if (next <= offset) continue
    const sound = effects(scene, next - offset)
    mix(sound, offset)
    yield { sound, offset, end }
    offset = next
  }
}
