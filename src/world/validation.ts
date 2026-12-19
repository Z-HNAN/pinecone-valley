import { festivalWindow } from '../story/calendar.ts'
import {
  WORLD_SCHEMA_VERSION,
  type HistoryEvent,
  type Place,
  type Resident,
  type SeedManifest,
  type WorldManifest,
  type WorldNote,
  type WorldState,
} from '../types/world.ts'
import { CONTENT_ID_PATTERN } from './paths.ts'

type RecordValue = Record<string, unknown>

function record(value: unknown, label: string): RecordValue {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be an object`)
  }
  return value as RecordValue
}

function text(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`${label} must be a non-empty string`)
  return value
}

function integer(value: unknown, label: string, minimum = 0): number {
  if (!Number.isInteger(value) || (value as number) < minimum) {
    throw new Error(`${label} must be an integer >= ${minimum}`)
  }
  return value as number
}

function id(value: unknown, label: string): string {
  const result = text(value, label)
  if (!CONTENT_ID_PATTERN.test(result.replaceAll('_', '-'))) {
    throw new Error(`${label} is not a safe ID`)
  }
  return result
}

function stringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
    throw new Error(`${label} must be an array of strings`)
  }
  return value
}

function validateResident(value: unknown, label: string): Resident {
  const item = record(value, label)
  id(item.id, `${label}.id`)
  text(item.name, `${label}.name`)
  text(item.species, `${label}.species`)
  text(item.personality, `${label}.personality`)
  text(item.job, `${label}.job`)
  text(item.description, `${label}.description`)
  if (item.interests !== undefined) {
    const interests = stringArray(item.interests, `${label}.interests`)
    if (interests.some((interest) => interest.trim() === '') || new Set(interests).size !== interests.length) {
      throw new Error(`${label}.interests must contain unique non-empty strings`)
    }
  }
  return item as Resident
}

function validatePlace(value: unknown, label: string): Place {
  const item = record(value, label)
  id(item.id, `${label}.id`)
  text(item.name, `${label}.name`)
  text(item.description, `${label}.description`)
  return item as Place
}

function validateNote(value: unknown, worldDay: number): WorldNote | null {
  if (value === null) return null
  const note = record(value, 'world.note')
  if (!['new_resident', 'new_place', 'resident_interest'].includes(String(note.type))) {
    throw new Error('world.note.type is invalid')
  }
  if (note.status !== 'pending') throw new Error('world.note.status must be pending')
  const createdDay = integer(note.createdDay, 'world.note.createdDay')
  const targetDay = integer(note.targetDay, 'world.note.targetDay', 1)
  if (createdDay > worldDay || targetDay <= createdDay) {
    throw new Error('world.note dates are inconsistent')
  }
  text(note.title, 'world.note.title')
  text(note.content, 'world.note.content')
  const payload = record(note.payload, 'world.note.payload')
  if (note.type === 'new_resident') validateResident(payload.resident, 'world.note.payload.resident')
  if (note.type === 'new_place') validatePlace(payload.place, 'world.note.payload.place')
  if (note.type === 'resident_interest') {
    id(payload.residentId, 'world.note.payload.residentId')
    text(payload.interest, 'world.note.payload.interest')
  }
  return note as WorldNote
}

function validateHistoryEvent(value: unknown, label: string): HistoryEvent {
  const event = record(value, label)
  integer(event.day, `${label}.day`, 1)
  integer(event.year, `${label}.year`, 1)
  if (!['spring', 'summer', 'autumn', 'winter'].includes(String(event.season))) {
    throw new Error(`${label}.season is invalid`)
  }
  integer(event.dayOfSeason, `${label}.dayOfSeason`, 1)
  text(event.weather, `${label}.weather`)
  if (!['solo', 'pair', 'group'].includes(String(event.type))) throw new Error(`${label}.type is invalid`)
  text(event.title, `${label}.title`)
  text(event.summary, `${label}.summary`)
  stringArray(event.residentIds, `${label}.residentIds`)
  stringArray(event.placeIds, `${label}.placeIds`)
  return event as HistoryEvent
}

function expectedDate(day: number): { year: number; season: WorldState['season']; dayOfSeason: number } {
  if (day === 0) return { year: 1, season: 'spring', dayOfSeason: 0 }
  const dayIndex = (day - 1) % 120
  const seasons = ['spring', 'summer', 'autumn', 'winter'] as const
  return {
    year: Math.floor((day - 1) / 120) + 1,
    season: seasons[Math.floor(dayIndex / 30)]!,
    dayOfSeason: (dayIndex % 30) + 1,
  }
}

export function validateWorldState(value: unknown): WorldState {
  const world = record(value, 'world')
  if (world.schemaVersion !== WORLD_SCHEMA_VERSION) {
    throw new Error(`world.schemaVersion must be ${WORLD_SCHEMA_VERSION}`)
  }
  const day = integer(world.day, 'world.day')
  integer(world.year, 'world.year', 1)
  if (!['spring', 'summer', 'autumn', 'winter'].includes(String(world.season))) {
    throw new Error('world.season is invalid')
  }
  integer(world.dayOfSeason, 'world.dayOfSeason')
  if (typeof world.weather !== 'string') throw new Error('world.weather must be a string')
  if (!Array.isArray(world.residents) || world.residents.length === 0) throw new Error('world.residents must not be empty')
  if (!Array.isArray(world.places) || world.places.length === 0) throw new Error('world.places must not be empty')
  if (!Array.isArray(world.relationships) || !Array.isArray(world.history)) {
    throw new Error('world.relationships and world.history must be arrays')
  }

  const residents = world.residents.map((item, index) => validateResident(item, `world.residents[${index}]`))
  const places = world.places.map((item, index) => validatePlace(item, `world.places[${index}]`))
  const residentIds = new Set(residents.map((item) => item.id))
  const placeIds = new Set(places.map((item) => item.id))
  if (residentIds.size !== residents.length || placeIds.size !== places.length) {
    throw new Error('world contains duplicate resident or place IDs')
  }

  const relationshipKeys = new Set<string>()
  for (const [index, raw] of world.relationships.entries()) {
    const relationship = record(raw, `world.relationships[${index}]`)
    const a = id(relationship.residentAId, `world.relationships[${index}].residentAId`)
    const b = id(relationship.residentBId, `world.relationships[${index}].residentBId`)
    integer(relationship.score, `world.relationships[${index}].score`)
    if (a === b || !residentIds.has(a) || !residentIds.has(b)) throw new Error('world relationship references invalid residents')
    const key = [a, b].sort().join(':')
    if (relationshipKeys.has(key)) throw new Error('world contains duplicate relationships')
    relationshipKeys.add(key)
  }

  const history = world.history.map((item, index) => validateHistoryEvent(item, `world.history[${index}]`))
  for (const [index, event] of history.entries()) {
    if (!event.residentIds.every((residentId) => residentIds.has(residentId))) throw new Error('world history references an unknown resident')
    if (!event.placeIds.every((placeId) => placeIds.has(placeId))) throw new Error('world history references an unknown place')
    if (new Set(event.residentIds).size !== event.residentIds.length || new Set(event.placeIds).size !== event.placeIds.length) {
      throw new Error('world history contains duplicate resident or place IDs')
    }
    if (
      (event.type === 'solo' && event.residentIds.length !== 1)
      || (event.type === 'pair' && event.residentIds.length !== 2)
      || (event.type === 'group' && event.residentIds.length < 3)
    ) {
      throw new Error('world history event participant count does not match its type')
    }
    if (event.story !== undefined) {
      const previous = history[index - 1]?.story
      const valid = event.story === 'festival' ? festivalWindow(event)
        : !festivalWindow(event) && (event.story === 'invite' || event.story === 'goal'
          || (event.story === 'progress' && previous === 'goal')
          || (event.story === 'close' && (previous === 'invite' || previous === 'goal' || previous === 'progress')))
      if (!valid) throw new Error(`world history contains invalid story transition on day ${event.day}`)
    }
    const date = expectedDate(index + 1)
    if (event.day !== index + 1 || event.year !== date.year || event.season !== date.season || event.dayOfSeason !== date.dayOfSeason) {
      throw new Error('world history contains an inconsistent date')
    }
  }
  if (history.length !== day) {
    throw new Error('world history must contain exactly one ordered event per elapsed day')
  }
  const currentDate = expectedDate(day)
  if (world.year !== currentDate.year || world.season !== currentDate.season || world.dayOfSeason !== currentDate.dayOfSeason) {
    throw new Error('world current date is inconsistent with world.day')
  }
  const note = validateNote(world.note, day)
  if (note?.type === 'new_resident') {
    const payload = note.payload as { resident: Resident }
    if (residentIds.has(payload.resident.id)) throw new Error('world.note contains a duplicate resident ID')
  }
  if (note?.type === 'new_place') {
    const payload = note.payload as { place: Place }
    if (placeIds.has(payload.place.id)) throw new Error('world.note contains a duplicate place ID')
  }
  if (note?.type === 'resident_interest') {
    const payload = note.payload as { residentId: string; interest: string }
    const resident = residents.find((candidate) => candidate.id === payload.residentId)
    if (!resident) throw new Error('world.note interest references an unknown resident')
    if (resident.interests?.includes(payload.interest)) throw new Error('world.note contains a duplicate resident interest')
  }
  return world as WorldState
}

export function validateSeedManifest(value: unknown): SeedManifest {
  const manifest = record(value, 'seed manifest')
  if (manifest.kind !== 'seed' || manifest.formatVersion !== 1) throw new Error('seed manifest format is invalid')
  id(manifest.seedId, 'seed manifest.seedId')
  integer(manifest.seedVersion, 'seed manifest.seedVersion', 1)
  text(manifest.name, 'seed manifest.name')
  if (!['provisional', 'approved'].includes(String(manifest.status))) throw new Error('seed manifest.status is invalid')
  return manifest as SeedManifest
}

export function validateWorldManifest(value: unknown, expectedWorldId?: string): WorldManifest {
  const manifest = record(value, 'world manifest')
  if (manifest.kind !== 'world' || manifest.formatVersion !== 1) throw new Error('world manifest format is invalid')
  const worldId = id(manifest.worldId, 'world manifest.worldId')
  if (expectedWorldId && worldId !== expectedWorldId) throw new Error('world manifest ID does not match its directory')
  text(manifest.name, 'world manifest.name')
  id(manifest.seedId, 'world manifest.seedId')
  integer(manifest.seedVersion, 'world manifest.seedVersion', 1)
  if (!['provisional', 'approved'].includes(String(manifest.seedStatus))) throw new Error('world manifest.seedStatus is invalid')
  if (typeof manifest.seedDigest !== 'string' || !/^[a-f0-9]{64}$/.test(manifest.seedDigest)) {
    throw new Error('world manifest.seedDigest must be a SHA-256 digest')
  }
  text(manifest.initializedAt, 'world manifest.initializedAt')
  if (Number.isNaN(Date.parse(manifest.initializedAt as string))) throw new Error('world manifest.initializedAt must be an ISO date')
  return manifest as WorldManifest
}
