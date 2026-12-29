import { ADTS, AudioBufferSink, BlobSource, FLAC, Input, MP3, MP4, OGG, WAVE, WEBM } from 'mediabunny'
import { maxFileMB, maxSeconds, sampleRate } from '../audio.ts'

class AudioImportError extends Error {
  name = 'AudioImportError'
}

const invalid = 'Choose a readable audio file, such as MP3, WAV or M4A.'

function pack(buffer: AudioBuffer, length: number) {
  const left = buffer.getChannelData(0)
  const right = buffer.numberOfChannels === 1 ? left : buffer.getChannelData(1)
  const pcm = new Int16Array(length * 2)
  let peak = 0
  for (let i = 0; i < length; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
    pcm[i * 2] = Math.round(Math.max(-1, Math.min(1, left[i])) * 32767)
    pcm[i * 2 + 1] = Math.round(Math.max(-1, Math.min(1, right[i])) * 32767)
  }
  if (!Number.isFinite(peak)) throw new AudioImportError(invalid)
  if (peak < 1 / 32767) throw new AudioImportError('This clip is silent. Check the start of the file.')
  return new Blob([pcm])
}

async function decode(input: Input, signal: AbortSignal) {
  const track = await input.getPrimaryAudioTrack()
  if (!track || (await input.getVideoTracks()).length) throw new AudioImportError(invalid)
  const channels = await track.getNumberOfChannels()
  const rate = await track.getSampleRate()
  if ((channels !== 1 && channels !== 2) || !(rate >= 8000 && rate <= 96000)) {
    throw new AudioImportError('Choose a mono or stereo file recorded at 8–96 kHz.')
  }
  if (!await track.canDecode()) throw new AudioImportError(invalid)

  // Decode only the longest possible film, even for a highly compressed recording.
  const source = new AudioBuffer({ numberOfChannels: channels, sampleRate: rate, length: maxSeconds * rate })
  let length = 0
  let read = 0
  for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(0, maxSeconds)) {
    signal.throwIfAborted()
    read += buffer.length
    if (buffer.numberOfChannels !== channels || buffer.sampleRate !== rate
      || read > source.length + rate || !Number.isFinite(timestamp)) throw new AudioImportError(invalid)
    const offset = Math.round(timestamp * rate)
    const start = Math.max(0, offset)
    const end = Math.min(source.length, offset + buffer.length)
    if (end <= start) continue
    for (let channel = 0; channel < channels; channel++) {
      const segment = buffer.getChannelData(channel).subarray(start - offset, end - offset)
      source.copyToChannel(segment, channel, start)
    }
    length = Math.max(length, end)
  }
  if (!length) throw new AudioImportError(invalid)
  if (rate === sampleRate) return pack(source, length)
  const context = new OfflineAudioContext(channels, Math.ceil(length * sampleRate / rate), sampleRate)
  const node = context.createBufferSource()
  node.buffer = source
  node.connect(context.destination)
  node.start()
  const resampled = await context.startRendering()
  signal.throwIfAborted()
  return pack(resampled, resampled.length)
}

export async function readAudio(file: File, signal: AbortSignal) {
  signal.throwIfAborted()
  if (file.size > maxFileMB * 1024 * 1024) throw new AudioImportError(`Choose an audio file up to ${maxFileMB} MB.`)
  if (!file.size) throw new AudioImportError(invalid)
  const input = new Input({ source: new BlobSource(file), formats: [WAVE, MP3, MP4, ADTS, WEBM, OGG, FLAC] })
  const dispose = () => input.dispose()
  signal.addEventListener('abort', dispose, { once: true })
  try {
    return await decode(input, signal)
  } catch (cause) {
    signal.throwIfAborted()
    if (cause instanceof AudioImportError) throw cause
    throw new AudioImportError(invalid, { cause })
  } finally {
    signal.removeEventListener('abort', dispose)
    dispose()
  }
}
