import assert from 'node:assert/strict'
import test from 'node:test'
import { loadTracks, makeMixer, maxFileMB, maxSeconds, sampleRate } from '../src/audio.ts'
import { readAudio } from '../src/editor/readAudio.ts'
import type { LocalTrack } from '../src/model.ts'

function track(seconds: number, left: number, right: number, volume = 100): LocalTrack {
  const samples = new Int16Array(seconds * sampleRate * 2)
  for (let i = 0; i < samples.length; i += 2) {
    samples[i] = left
    samples[i + 1] = right
  }
  return { name: 'test.wav', volume, pcm: new Blob([samples]) }
}

function effects(length: number, level = 0) {
  const channels = [new Float32Array(length).fill(level), new Float32Array(length).fill(level)]
  return { length, getChannelData: (channel: number) => channels[channel] }
}

test('empty and muted tracks preserve the existing sound effects', async () => {
  const muted = track(1, 16000, -16000, 0)
  for (const film of [{}, { music: muted, voiceover: muted }]) {
    const output = effects(sampleRate, 0.125)
    makeMixer(await loadTracks(film), sampleRate)(output, 0)
    for (const channel of [0, 1]) assert.ok(output.getChannelData(channel).every(v => v === 0.125))
  }
})

test('music keeps stereo and volume, fades at either end and never loops', async () => {
  const tracks = await loadTracks({ music: track(2, 16384, -8192, 50) })
  for (const seconds of [1, 3]) {
    const output = effects(seconds * sampleRate, 0.125)
    makeMixer(tracks, output.length)(output, 0)
    const left = output.getChannelData(0)
    const end = Math.min(seconds, 2) * sampleRate
    assert.equal(left[0], 0.125)
    assert.ok(left[0.05 * sampleRate] > 0.125 && left[0.05 * sampleRate] < 0.375)
    assert.equal(left[0.5 * sampleRate], 0.375)
    assert.equal(output.getChannelData(1)[0.5 * sampleRate], 0)
    assert.ok(left[end - 1000] > 0.125 && left[end - 1000] < 0.15)
    assert.ok(left.subarray(end - 1).every(v => v === 0.125))
  }
})

test('speech lowers music across scene boundaries and releases smoothly after the voice ends', async () => {
  const tracks = await loadTracks({ music: track(3, 8192, 0), voiceover: track(1, 0, 16384, 50) })
  const mix = makeMixer(tracks, 3 * sampleRate)
  const first = effects(sampleRate / 2)
  const rest = effects(2.5 * sampleRate)
  mix(first, 0)
  mix(rest, first.length)
  const left = rest.getChannelData(0)
  const right = rest.getChannelData(1)
  assert.ok(left[0] > 0.1 && left[0] < 0.14)
  assert.equal(first.getChannelData(0).at(-1), left[0])
  assert.equal(right[0], 0.25)
  assert.equal(right[first.length - 1], 0)
  assert.ok(left[first.length + 100] < 0.15)
  assert.ok(left[2 * sampleRate] > 0.245)
  const retry = effects(3 * sampleRate)
  makeMixer(tracks, retry.length)(retry, 0)
  for (const channel of [0, 1]) {
    assert.deepEqual(retry.getChannelData(channel).subarray(first.length), rest.getChannelData(channel))
  }
})

test('full-scale overlapping sounds leave headroom in both channels', async () => {
  const loud = track(1, 32767, -32768)
  const output = effects(sampleRate, 0.25)
  makeMixer(await loadTracks({ music: loud, voiceover: loud }), output.length)(output, 0)
  for (const channel of [0, 1]) assert.ok(output.getChannelData(channel).every(v => Math.abs(v) <= 0.901))
})

test('invalid or oversized audio fails before mixing', async () => {
  const base = track(1, 8000, 8000)
  for (const volume of [NaN, Infinity, -1, 101]) {
    await assert.rejects(loadTracks({ music: { ...base, volume } }), /music/)
  }
  for (const pcm of [new Blob(), new Blob(['bad']), new Blob([new Uint8Array(maxSeconds * sampleRate * 4 + 4)])]) {
    await assert.rejects(loadTracks({ voiceover: { ...base, pcm } }), /voiceover/)
  }
  const signal = new AbortController().signal
  const large = new File([new Uint8Array(maxFileMB * 1024 * 1024 + 1)], 'large.wav')
  await assert.rejects(readAudio(large, signal), /MB/)
  const bad = new File(['invalid data'], 'fake.mp3', { type: 'audio/mpeg' })
  await assert.rejects(readAudio(bad, signal), /readable audio/)
  await assert.rejects(readAudio(bad, AbortSignal.abort()), { name: 'AbortError' })
})
