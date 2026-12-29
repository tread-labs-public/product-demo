import type { Film, LocalTrack } from './model'

export const sampleRate = 48_000
export const maxSeconds = 26
export const maxFileMB = 24
const bytesPerFrame = 2 * Int16Array.BYTES_PER_ELEMENT

export class TrackError extends Error {}

type Track = { samples: Int16Array; gain: number }

async function load(track: LocalTrack | undefined, label: string): Promise<Track | undefined> {
  if (track === undefined) return
  const invalid = new TrackError(`Couldn’t read the ${label}. Remove it or choose the file again.`)
  if (!track || !(track.pcm instanceof Blob) || track.pcm.size < bytesPerFrame
    || track.pcm.size % bytesPerFrame || track.pcm.size > bytesPerFrame * sampleRate * maxSeconds
    || !Number.isFinite(track.volume) || track.volume < 0 || track.volume > 100) throw invalid
  if (!track.volume) return
  const data = await track.pcm.arrayBuffer().catch(() => { throw invalid })
  return { samples: new Int16Array(data), gain: track.volume / (100 * 32768) }
}

export async function loadTracks({ music, voiceover }: Pick<Film, 'music' | 'voiceover'>) {
  return Promise.all([load(music, 'music'), load(voiceover, 'voiceover')])
}

function limit(value: number) {
  const excess = Math.abs(value) - 0.75
  return excess > 0 ? Math.sign(value) * (0.75 + 0.15 * Math.tanh(excess / 0.15)) : value
}

export function makeMixer([music, voice]: Awaited<ReturnType<typeof loadTracks>>, length: number) {
  const musicEnd = Math.min(length, (music?.samples.length ?? 0) / 2)
  const voiceEnd = Math.min(length, (voice?.samples.length ?? 0) / 2)
  let duck = 0

  return (buffer: Pick<AudioBuffer, 'length' | 'getChannelData'>, offset: number) => {
    if (!music && !voice) return
    const left = buffer.getChannelData(0)
    const right = buffer.getChannelData(1)
    for (let i = 0; i < buffer.length; i++) {
      const t = offset + i
      const j = t * 2
      let l = left[i]
      let r = right[i]
      let speech = 0
      if (voice && t < voiceEnd) {
        const gain = voice.gain * Math.min(1, t / (0.006 * sampleRate), (voiceEnd - t - 1) / (0.04 * sampleRate))
        const vl = voice.samples[j] * gain
        const vr = voice.samples[j + 1] * gain
        l += vl
        r += vr
        speech = Math.min(1, Math.max(Math.abs(vl), Math.abs(vr)) * 24)
      }
      if (music && t < musicEnd) {
        // Follow speech across cuts. Recover slowly so the music stays down between words.
        duck += (speech - duck) / (sampleRate * (speech > duck ? 0.018 : 0.28))
        const fade = Math.min(1, t / (0.1 * sampleRate), (musicEnd - t - 1) / (0.4 * sampleRate))
        const gain = music.gain * fade * (1 - 0.55 * duck)
        l += music.samples[j] * gain
        r += music.samples[j + 1] * gain
      }
      left[i] = limit(l)
      right[i] = limit(r)
    }
  }
}
