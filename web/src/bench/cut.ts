import type { Scene } from '../model'
import { timelineFor } from '../soundtrack.ts'

type Moment = { frame: number; scene: number; offset: number }
export type Note = { id: string | number; frame: number; text: string; origin?: Moment }

export function momentAt(frame: number, scenes: Scene[]): Moment {
  const { timeline } = timelineFor(scenes)
  const scene = timeline.findIndex(({ end }) => frame < end)
  const index = scene < 0 ? scenes.length - 1 : scene
  return { frame, scene: index, offset: frame - (timeline[index - 1]?.end ?? 0) }
}

export function frameIn(moment: Moment, scenes: Scene[]) {
  const { timeline } = timelineFor(scenes)
  const start = timeline[moment.scene - 1]?.end ?? 0
  return Math.min(start + moment.offset, timeline[moment.scene].end - 1)
}

export function carryNotes(notes: Note[], before: Scene[], after: Scene[]): Note[] {
  return notes.map(note => {
    // Keep the original offset even if an intermediate cut shortens the scene.
    const origin = note.origin ?? momentAt(note.frame, before)
    return { ...note, origin, frame: frameIn(origin, after) }
  }).sort((a, b) => a.frame - b.frame)
}

export function legacyNotes(key: string): Note[] {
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
