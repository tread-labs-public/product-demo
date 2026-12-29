import { db, updates, type Row } from '../library'

export type Note = { id: string | number; frame: number; text: string }
export type Edit = (notes: Note[]) => Note[]

function legacyNotes(key: string): Note[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(data)) return []
    return data.filter(
      (note) =>
        note &&
        Number.isSafeInteger(note.id) &&
        Number.isSafeInteger(note.frame) &&
        note.frame >= 0 &&
        typeof note.text === 'string' &&
        note.text.trim(),
    )
  } catch {
    return []
  }
}

// Check the cut and apply one edit to the latest list in the same transaction.
// An open player must never put notes back after another tab deletes the film.
export async function timedNotes(projectId: string, edit?: Edit) {
  const split = projectId.lastIndexOf(':')
  if (split < 1) return null
  const key = 'product-demo:comments:' + projectId
  const conn = await db()
  const notes = await new Promise<Note[] | null>((resolve, reject) => {
    const tx = conn.transaction(['drafts', 'notes'], edit ? 'readwrite' : 'readonly')
    const store = tx.objectStore('notes')
    let result: Note[] | null = null
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () => resolve(result)
    const draft = tx.objectStore('drafts').get(projectId.slice(0, split))
    draft.onsuccess = () => {
      const row = draft.result as Row | undefined
      if (!row?.rendered || row.id + ':' + row.rendered !== projectId) return
      const request = store.get(projectId)
      request.onsuccess = () => {
        const current = request.result ?? legacyNotes(key)
        result = edit ? edit(current) : current
        if (edit) store.put(result, projectId)
      }
    }
  })
  if (edit && notes) {
    try {
      localStorage.removeItem(key)
    } catch {
      // The stored list, even an empty one, now takes precedence.
    }
    updates?.postMessage({ notes: projectId })
  }
  return notes
}
