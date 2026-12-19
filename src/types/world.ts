export type Season = 'spring' | 'summer' | 'autumn' | 'winter'

export const WORLD_SCHEMA_VERSION = 1 as const

export type EventType = 'solo' | 'pair' | 'group'

export type Resident = {
  id: string
  name: string
  species: string
  personality: string
  job: string
  description: string
  interests?: string[]
}

export type Place = {
  id: string
  name: string
  description: string
}

export type Relationship = {
  residentAId: string
  residentBId: string
  score: number
}

// The opening day is the identity of a thread. Only selected events are persisted.
export type StoryAction = 'invite' | 'goal' | 'progress' | 'close' | 'festival'

export type HistoryEvent = {
  story?: StoryAction
  day: number
  year: number
  season: Season
  dayOfSeason: number
  weather: string
  type: EventType
  title: string
  summary: string
  residentIds: string[]
  placeIds: string[]
}

export type WorldNoteType =
  | 'new_resident'
  | 'new_place'
  | 'resident_interest'

export type WorldNote = {
  type: WorldNoteType
  status: 'pending'
  createdDay: number
  targetDay: number
  title: string
  content: string
  payload: unknown
}

export type WorldState = {
  schemaVersion: typeof WORLD_SCHEMA_VERSION
  day: number
  year: number
  season: Season
  dayOfSeason: number
  weather: string
  residents: Resident[]
  places: Place[]
  relationships: Relationship[]
  history: HistoryEvent[]
  note: WorldNote | null
}

export type SeedManifest = {
  kind: 'seed'
  formatVersion: 1
  seedId: string
  seedVersion: number
  name: string
  status: 'provisional' | 'approved'
}

export type WorldManifest = {
  kind: 'world'
  formatVersion: 1
  worldId: string
  name: string
  seedId: string
  seedVersion: number
  seedStatus: SeedManifest['status']
  seedDigest: string
  initializedAt: string
}

export type TodayState = {
  day: number
  year: number
  season: Season
  dayOfSeason: number
  weather: string
  dateLabel: string
}

export type ResidentPlan = {
  residentId: string
  placeId: string
  plan: string
  possibleConnection: string | null
}

export type DailyEvent = {
  story?: StoryAction
  type: EventType
  title: string
  summary: string
  residentIds: string[]
  placeIds: string[]
}
