import { carryNotes, legacyNotes } from './bench/cut'
import type { Film, Plan } from './model'

export type Project = {
  id: string
  owner?: string
  revision?: string
  film: Film
  updated: number
  rendered?: number
  cut?: Pick<Plan, 'title' | 'scenes'>
  video?: Blob
}
export type Row = Omit<Project, 'video'>

let database: Promise<IDBDatabase> | undefined
export const updates =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('product-demo-library') : null
export class Conflict extends Error {}

export function db() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('product-demo-library', 2)
    req.onupgradeneeded = (e) => {
      if (e.oldVersion < 1) {
        req.result.createObjectStore('drafts', { keyPath: 'id' })
        req.result.createObjectStore('videos')
      }
      req.result.createObjectStore('notes')
      req.result.createObjectStore('session')
    }
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close()
      resolve(req.result)
    }
    req.onblocked = () => reject(new Error('Close other studio tabs, then reload.'))
    req.onerror = () => reject(req.error)
  }).catch((e) => {
    database = undefined
    throw e
  }))
}

async function run<T>(
  write: boolean,
  action: (drafts: IDBObjectStore, videos: IDBObjectStore, tx: IDBTransaction) => () => T,
) {
  const conn = await db()
  return new Promise<T>((resolve, reject) => {
    const tx = conn.transaction(['drafts', 'videos', 'notes', 'session'], write ? 'readwrite' : 'readonly')
    tx.onabort = () => reject(tx.error)
    try {
      const result = action(tx.objectStore('drafts'), tx.objectStore('videos'), tx)
      tx.oncomplete = () => resolve(result())
    } catch (e) {
      tx.abort()
      reject(e)
    }
  })
}

export function accountEpoch(): Promise<number> {
  return run(false, (_, __, tx) => {
    const epoch = tx.objectStore('session').get('epoch')
    return () => epoch.result ?? 0
  })
}

function withCut(row: Row): Row {
  // Older exports only have a trustworthy title and timing until the first edit.
  if (!row.cut && row.rendered && row.rendered === row.updated) return { ...row, cut: row.film.plan }
  return row
}

export async function list(owner?: string): Promise<Row[]> {
  const rows: Row[] = await run(false, (drafts) => {
    const all = drafts.getAll()
    return () => all.result
  })
  return rows.filter((row) => row.owner === owner).map(withCut).sort((a, b) => b.updated - a.updated)
}

export async function save(
  { video, ...row }: Project,
  expected: string | undefined,
  newVideo: boolean,
  epoch: number,
) {
  let conflict = false
  await run(true, (drafts, videos, tx) => {
    const current = tx.objectStore('session').get('epoch')
    const prior = drafts.get(row.id)
    prior.onsuccess = () => {
      const previous = prior.result as Row | undefined
      if (
        previous?.revision !== expected ||
        (previous && previous.owner !== row.owner) ||
        (row.owner && (current.result ?? 0) !== epoch)
      ) {
        conflict = true
        return
      }
      if (video && newVideo) {
        videos.put(video, row.id)
        if (previous?.rendered && previous.rendered !== row.rendered) {
          const store = tx.objectStore('notes')
          const key = row.id + ':' + previous.rendered
          const request = store.get(key)
          request.onsuccess = () => {
            const notes = request.result ?? legacyNotes('product-demo:comments:' + key)
            if (!notes.length) return
            const before = (previous.cut ?? previous.film.plan).scenes
            const after = (row.cut ?? row.film.plan).scenes
            store.put(carryNotes(notes, before, after), row.id + ':' + row.rendered)
            store.delete(key)
          }
        }
      }
      drafts.put(row)
    }
    return () => undefined
  })
  if (conflict) throw new Conflict()
  updates?.postMessage('saved')
}

export function readProject(row: Row): Promise<Project | undefined> {
  return run(false, (drafts, videos) => {
    const latest = drafts.get(row.id)
    const video = videos.get(row.id)
    return () =>
      latest.result && latest.result.owner === row.owner && video.result
        ? { ...withCut(latest.result), video: video.result }
        : undefined
  })
}

function removeComments(id: string) {
  try {
    const prefix = 'product-demo:comments:' + id
    for (const key of Object.keys(localStorage)) {
      if (key === prefix || key.startsWith(prefix + ':')) localStorage.removeItem(key)
    }
  } catch {
    /* The browser may have disabled local storage. */
  }
}

function deleteNotes(tx: IDBTransaction, id: string) {
  tx.objectStore('notes').delete(IDBKeyRange.bound(id + ':', id + ';', false, true))
}

export async function remove(row: Row) {
  const deleted = await run(true, (drafts, videos, tx) => {
    const prior = drafts.get(row.id)
    let ok = false
    prior.onsuccess = () => {
      if (!prior.result || prior.result.revision !== row.revision || prior.result.owner !== row.owner) return
      videos.delete(row.id)
      deleteNotes(tx, row.id)
      drafts.delete(row.id)
      ok = true
    }
    return () => ok
  })
  if (!deleted) throw new Conflict()
  removeComments(row.id)
  updates?.postMessage('saved')
}

export async function clearOwner(owner: string) {
  const removed: string[] = []
  await run(true, (drafts, videos, tx) => {
    // Invalidate writes already queued by other tabs, including brand new drafts.
    tx.objectStore('session').put(Date.now(), 'epoch')
    const cursor = drafts.openCursor()
    cursor.onsuccess = () => {
      const item = cursor.result
      if (!item) return
      if (item.value.owner === owner) {
        removed.push(item.value.id)
        videos.delete(item.primaryKey)
        deleteNotes(tx, item.value.id)
        item.delete()
      }
      item.continue()
    }
    return () => undefined
  })
  removed.forEach(removeComments)
}
