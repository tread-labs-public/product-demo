import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import manifest from './films.json' with { type: 'json' }

const root = fileURLToPath(new URL('../public/', import.meta.url))
const base = 'https://github.com/tread-labs-public/product-demo/raw/' + manifest.commit + '/'

async function digest(file) {
  const hash = createHash('sha256')
  for await (const block of createReadStream(file)) hash.update(block)
  return hash.digest('hex')
}

async function prepare([name, expected]) {
  if (!/^(?:films|showcase)\/[a-z0-9-]+\.(?:mp4|en\.vtt|jpg|json)$/.test(name)) throw Error('Invalid film path')
  const file = join(root, name)
  if (await digest(file).catch(() => '') === expected) return
  await mkdir(dirname(file), { recursive: true })
  const tmp = file + '.' + randomUUID()
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(base + name, { signal: AbortSignal.timeout(90000) })
      if (!response.ok || !response.body) throw Error('Download failed for ' + name + ' (' + response.status + ')')
      await pipeline(response.body, createWriteStream(tmp, { flags: 'wx' }))
      if (await digest(tmp) !== expected) throw Error('Checksum mismatch for ' + name)
      await rename(tmp, file)
      return
    } catch (error) {
      await rm(tmp, { force: true })
      if (attempt >= 4) throw error
      await wait(attempt * 1500)
    }
  }
}

const files = Object.entries(manifest.files)
const queue = files.values()
async function worker() {
  for (const item of queue) await prepare(item)
}
await Promise.all(Array.from({ length: 4 }, worker))
console.log('Verified ' + files.length + ' film assets.')
