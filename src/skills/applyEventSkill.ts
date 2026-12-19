import type { DailyEvent, HistoryEvent, Relationship, WorldState } from '../types/world.ts'

type ApplyEventSkillInput = {
  world: WorldState
  event: DailyEvent
}

function normalizePair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a]
}

function updateRelationships(relationships: Relationship[], residentIds: string[]): Relationship[] {
  const relationshipMap = new Map<string, Relationship>()

  for (const relationship of relationships) {
    const [residentAId, residentBId] = normalizePair(relationship.residentAId, relationship.residentBId)
    const key = `${residentAId}\0${residentBId}`
    const existing = relationshipMap.get(key)
    if (existing) {
      existing.score += relationship.score
    } else {
      relationshipMap.set(key, { residentAId, residentBId, score: relationship.score })
    }
  }

  for (let left = 0; left < residentIds.length; left += 1) {
    for (let right = left + 1; right < residentIds.length; right += 1) {
      const [residentAId, residentBId] = normalizePair(residentIds[left]!, residentIds[right]!)
      const key = `${residentAId}\0${residentBId}`
      const existing = relationshipMap.get(key)
      if (existing) {
        existing.score += 1
      } else {
        relationshipMap.set(key, { residentAId, residentBId, score: 1 })
      }
    }
  }

  return [...relationshipMap.values()]
}

export function applyEventSkill({ world, event }: ApplyEventSkillInput): WorldState {
  const historyEvent: HistoryEvent = {
    day: world.day,
    year: world.year,
    season: world.season,
    dayOfSeason: world.dayOfSeason,
    weather: world.weather,
    type: event.type,
    ...(event.story ? { story: event.story } : {}),
    title: event.title,
    summary: event.summary,
    residentIds: [...event.residentIds],
    placeIds: [...event.placeIds],
  }

  return {
    ...world,
    relationships:
      event.type === 'solo'
        ? world.relationships.map((relationship) => ({ ...relationship }))
        : updateRelationships(world.relationships, event.residentIds),
    history: [...world.history, historyEvent],
  }
}
