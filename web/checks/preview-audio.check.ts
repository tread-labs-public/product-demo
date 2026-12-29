import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import { loadTracks, sampleRate } from '../src/audio.ts'
import { direct } from '../src/director.ts'
import { startPreviewAudio } from '../src/editor/previewAudio.ts'
import { mixedScenes, timelineFor } from '../src/soundtrack.ts'

const source = {
  fullName: 'sample/notebook', description: '', language: '', topics: [],
  stars: 0, readme: '', files: [], revision: '',
}
const plan = direct(source, '12 seconds', 'launch')
const film = {
  source, plan,
  music: { name: 'music.wav', volume: 25, pcm: new Blob([new Int16Array(24 * sampleRate).fill(8192)]) },
  voiceover: { name: 'voice.wav', volume: 80, pcm: new Blob([new Int16Array(7 * sampleRate).fill(4096)]) },
}

function mockAudio(t: TestContext) {
  const calls: (string | number)[] = []
  class Buffer {
    length: number
    channels: Float32Array[]
    constructor({ length }: { length: number }) {
      this.length = length
      this.channels = [new Float32Array(length), new Float32Array(length)]
    }
    getChannelData(channel: number) { return this.channels[channel] }
    copyToChannel(data: Float32Array, channel: number, offset: number) {
      this.channels[channel].set(data, offset)
    }
  }
  const player = {
    buffer: undefined as Buffer | undefined,
    connect() { calls.push('connect') },
    start(time: number, offset: number) { calls.push(time, offset) },
    stop() { calls.push('stop') },
    disconnect() { calls.push('disconnect') },
  }
  class Context {
    currentTime = 4
    state = 'running'
    async resume() { calls.push('resume') }
    async close() { calls.push('close') }
    createBufferSource() { return player }
  }
  const original = { AudioBuffer: globalThis.AudioBuffer, AudioContext: globalThis.AudioContext }
  Object.assign(globalThis, { AudioBuffer: Buffer, AudioContext: Context })
  t.after(() => { Object.assign(globalThis, original) })
  return { player, calls, Context }
}

test('resuming uses the export mix from the original start, including effects and encoder padding', async t => {
  const { player, calls } = mockAudio(t)
  const job = new AbortController()
  const clock = await startPreviewAudio(film, 3.125, job.signal)
  assert.equal(clock(), 0)
  assert.deepEqual(calls, ['resume', 'connect', 4, 3.125])
  const timing = timelineFor(plan.scenes)
  assert.equal(player.buffer?.length, 12 * sampleRate - 2048)
  for (const { sound, offset } of mixedScenes(timing, await loadTracks(film))) {
    for (const channel of [0, 1]) {
      const preview = player.buffer?.getChannelData(channel).subarray(offset, offset + sound.length)
      assert.deepEqual(preview, sound.getChannelData(channel))
    }
  }
  job.abort()
  assert.deepEqual(calls.slice(4), ['stop', 'disconnect', 'close'])
})

test('a paused preview cannot start when a pending audio request finishes', async t => {
  const { Context, calls } = mockAudio(t)
  let release!: () => void
  const pending = new Promise<void>(resolve => { release = resolve })
  Context.prototype.resume = () => pending
  const job = new AbortController()
  const playback = startPreviewAudio(film, 0, job.signal)
  job.abort()
  await assert.rejects(playback, { name: 'AbortError' })
  release()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(calls, ['close'])
})

test('blocked audio releases its context and oversized previews never allocate one', async t => {
  const { Context, calls } = mockAudio(t)
  Context.prototype.resume = async () => { throw new Error('blocked') }
  const { signal } = new AbortController()
  await assert.rejects(startPreviewAudio(film, 0, signal), /blocked/)
  const scenes = plan.scenes.map(scene => ({ ...scene, seconds: 7 }))
  await assert.rejects(startPreviewAudio({ ...film, plan: { ...plan, scenes } }, 0, signal), /26 seconds/)
  assert.deepEqual(calls, ['close'])
})
