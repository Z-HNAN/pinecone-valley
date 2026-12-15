import type { WorldNote } from '../types/world.ts'

export type NotePhase =
  | 'foreshadow'
  | 'pre_arrival'
  | 'arrival'
  | 'overdue'

export function getNotePhase(worldDay: number, note: WorldNote | null): NotePhase | null {
  if (note === null) {
    return null
  }

  const daysLeft = note.targetDay - worldDay
  if (daysLeft > 1) return 'foreshadow'
  if (daysLeft === 1) return 'pre_arrival'
  if (daysLeft === 0) return 'arrival'
  return 'overdue'
}
