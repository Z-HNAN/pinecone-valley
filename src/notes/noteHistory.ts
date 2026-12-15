import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import type { WorldNote, WorldState } from '../types/world.ts'

type NoteObservation = {
  day: number
  note: WorldNote | null
}

export type NoteHistoryEntry = {
  note: WorldNote
  appearedDay: number
  endedDay: number | null
}

export function deriveNoteHistory(observations: NoteObservation[]): NoteHistoryEntry[] {
  const entries: NoteHistoryEntry[] = []
  let activeEntry: NoteHistoryEntry | null = null

  for (const observation of observations) {
    if (
      activeEntry !== null
      && (observation.note === null || !isDeepStrictEqual(activeEntry.note, observation.note))
    ) {
      activeEntry.endedDay = observation.day
      activeEntry = null
    }

    if (observation.note !== null && activeEntry === null) {
      activeEntry = {
        note: structuredClone(observation.note),
        appearedDay: observation.note.createdDay,
        endedDay: null,
      }
      entries.push(activeEntry)
    }
  }

  return entries
}

export function recentNoteHistory(
  entries: NoteHistoryEntry[],
  limit = 10,
): NoteHistoryEntry[] {
  return entries
    .map((entry, firstObservedOrder) => ({ entry, firstObservedOrder }))
    .sort((a, b) => (
      b.entry.appearedDay - a.entry.appearedDay
      || b.firstObservedOrder - a.firstObservedOrder
    ))
    .slice(0, limit)
    .map(({ entry }) => entry)
}

export async function loadNoteHistory(
  currentWorld: WorldState,
  snapshotsDirectory: string,
): Promise<NoteHistoryEntry[]> {
  const snapshotFiles = (await readdir(snapshotsDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && /^day-\d+\.json$/.test(entry.name))
    .map((entry) => ({
      name: entry.name,
      day: Number(/^day-(\d+)\.json$/.exec(entry.name)![1]),
    }))
    .sort((a, b) => a.day - b.day)

  const observations: NoteObservation[] = []
  for (const snapshotFile of snapshotFiles) {
    const filePath = path.join(snapshotsDirectory, snapshotFile.name)
    let snapshot: WorldState
    try {
      snapshot = JSON.parse(await readFile(filePath, 'utf8')) as WorldState
    } catch (error) {
      throw new Error(`Unable to parse snapshot: ${filePath}`, { cause: error })
    }
    observations.push({ day: snapshotFile.day, note: snapshot.note ?? null })
  }

  observations.push({ day: currentWorld.day, note: currentWorld.note })
  return deriveNoteHistory(observations)
}
