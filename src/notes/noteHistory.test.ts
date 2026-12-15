import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import type { WorldNote, WorldState } from '../types/world.ts'
import {
  deriveNoteHistory,
  loadNoteHistory,
  recentNoteHistory,
} from './noteHistory.ts'

function note(createdDay: number, title: string, targetDay = createdDay + 3): WorldNote {
  return {
    type: 'resident_interest',
    status: 'pending',
    createdDay,
    targetDay,
    title,
    content: `${title} content`,
    payload: { residentId: 'momo', interest: title },
  }
}

function world(day: number, worldNote: WorldNote | null): WorldState {
  return {
    schemaVersion: 1,
    day,
    year: 1,
    season: 'spring',
    dayOfSeason: day,
    weather: 'sunny',
    residents: [],
    places: [],
    relationships: [],
    history: [],
    note: worldNote,
  }
}

test('deriveNoteHistory tracks completed and pending note lifecycles', () => {
  const first = note(1, 'first')
  const second = note(4, 'second')
  const entries = deriveNoteHistory([
    { day: 1, note: null },
    { day: 2, note: first },
    { day: 3, note: structuredClone(first) },
    { day: 4, note: null },
    { day: 5, note: second },
  ])

  assert.deepEqual(entries.map(({ note: entryNote, appearedDay, endedDay }) => ({
    title: entryNote.title,
    appearedDay,
    endedDay,
  })), [
    { title: 'first', appearedDay: 1, endedDay: 4 },
    { title: 'second', appearedDay: 4, endedDay: null },
  ])
})

test('deriveNoteHistory returns no entries when every observation has no note', () => {
  assert.deepEqual(deriveNoteHistory([
    { day: 1, note: null },
    { day: 2, note: null },
  ]), [])
})

test('deriveNoteHistory handles replacement, same-day addition, and re-added identical notes', () => {
  const first = note(1, 'first')
  const replacement = note(2, 'replacement')
  const entries = deriveNoteHistory([
    { day: 1, note: null },
    { day: 1, note: first },
    { day: 2, note: replacement },
    { day: 3, note: null },
    { day: 4, note: first },
  ])

  assert.deepEqual(entries.map((entry) => [entry.note.title, entry.endedDay]), [
    ['first', 2],
    ['replacement', 3],
    ['first', null],
  ])
})

test('recentNoteHistory returns at most ten notes by created day and observation order', () => {
  const entries = deriveNoteHistory(Array.from({ length: 12 }, (_, index) => ({
    day: index + 1,
    note: note(Math.floor(index / 2), `note-${index}`),
  })))
  const recent = recentNoteHistory(entries)

  assert.equal(recent.length, 10)
  assert.equal(recent[0]?.note.title, 'note-11')
  assert.equal(recent[1]?.note.title, 'note-10')
  assert.equal(recent.at(-1)?.note.title, 'note-2')
})

test('loadNoteHistory ignores non-snapshot files and includes the current world observation', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'pinecone-note-history-'))
  const pending = note(1, 'pending')

  try {
    await writeFile(path.join(directory, '.gitkeep'), '\n', 'utf8')
    await writeFile(path.join(directory, 'other.json'), '{', 'utf8')
    const legacyWorld = world(1, null) as Partial<WorldState>
    delete legacyWorld.note
    await writeFile(path.join(directory, 'day-001.json'), JSON.stringify(legacyWorld), 'utf8')

    const entries = await loadNoteHistory(world(1, pending), directory)
    assert.equal(entries.length, 1)
    assert.equal(entries[0]?.note.title, 'pending')
    assert.equal(entries[0]?.endedDay, null)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test('loadNoteHistory reports the invalid snapshot path', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'pinecone-note-history-'))
  const invalidPath = path.join(directory, 'day-002.json')

  try {
    await writeFile(invalidPath, '{', 'utf8')
    await assert.rejects(
      loadNoteHistory(world(2, null), directory),
      (error: unknown) => error instanceof Error && error.message.includes(invalidPath),
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
