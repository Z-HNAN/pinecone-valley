import type { Place, Resident, WorldState } from '../types/world.ts'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requireString(record: Record<string, unknown>, key: string): string {
  const value = record[key]
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Note payload ${key} must be a non-empty string`)
  }
  return value
}

function parsePlace(payload: unknown): Place {
  if (!isRecord(payload) || !isRecord(payload.place)) {
    throw new Error('new_place note payload must contain a place object')
  }

  return {
    id: requireString(payload.place, 'id'),
    name: requireString(payload.place, 'name'),
    description: requireString(payload.place, 'description'),
  }
}

function parseResident(payload: unknown): Resident {
  if (!isRecord(payload) || !isRecord(payload.resident)) {
    throw new Error('new_resident note payload must contain a resident object')
  }

  const resident: Resident = {
    id: requireString(payload.resident, 'id'),
    name: requireString(payload.resident, 'name'),
    species: requireString(payload.resident, 'species'),
    personality: requireString(payload.resident, 'personality'),
    job: requireString(payload.resident, 'job'),
    description: requireString(payload.resident, 'description'),
  }
  const interests = payload.resident.interests
  if (interests !== undefined) {
    if (
      !Array.isArray(interests)
      || !interests.every((interest) => typeof interest === 'string' && interest.trim().length > 0)
    ) {
      throw new Error('New resident interests must be an array of non-empty strings')
    }
    resident.interests = [...interests]
  }
  return resident
}

function parseResidentInterest(payload: unknown): { residentId: string; interest: string } {
  if (!isRecord(payload)) {
    throw new Error('resident_interest note payload must be an object')
  }
  return {
    residentId: requireString(payload, 'residentId'),
    interest: requireString(payload, 'interest'),
  }
}

export function applyNoteSkill(world: WorldState): WorldState {
  const note = world.note
  if (note === null || world.day < note.targetDay) {
    return world
  }

  if (note.type === 'new_place') {
    const place = parsePlace(note.payload)
    if (world.places.some((candidate) => candidate.id === place.id)) {
      throw new Error(`Cannot apply new_place note with duplicate place ID: ${place.id}`)
    }
    return { ...world, places: [...world.places, place], note: null }
  }

  if (note.type === 'new_resident') {
    const resident = parseResident(note.payload)
    if (world.residents.some((candidate) => candidate.id === resident.id)) {
      throw new Error(`Cannot apply new_resident note with duplicate resident ID: ${resident.id}`)
    }
    return { ...world, residents: [...world.residents, resident], note: null }
  }

  if (note.type === 'resident_interest') {
    const { residentId, interest } = parseResidentInterest(note.payload)
    const residentIndex = world.residents.findIndex((resident) => resident.id === residentId)
    if (residentIndex === -1) {
      throw new Error(`Cannot apply resident_interest note for unknown resident: ${residentId}`)
    }
    const resident = world.residents[residentIndex]!
    if (resident.interests?.includes(interest)) {
      throw new Error(`Cannot apply duplicate interest "${interest}" to resident: ${residentId}`)
    }
    const residents = world.residents.map((candidate, index) => (
      index === residentIndex
        ? { ...candidate, interests: [...(candidate.interests ?? []), interest] }
        : candidate
    ))
    return { ...world, residents, note: null }
  }

  throw new Error(`Unsupported note type: ${String((note as { type?: unknown }).type)}`)
}
