import type { DailyEvent, WorldState } from '../types/world.ts'

// Preserve source wording so a passing reference cannot turn into a second actor.
export function privateThought(world: WorldState, event: DailyEvent): string | null {
  if (event.type !== 'solo') return null
  const absent = world.residents.filter(r => !event.residentIds.includes(r.id) && event.summary.includes(r.name))
  if (absent.length !== 1) return null
  const clauses = event.summary.match(/(?:想起|想着|想到|心想|惦记)[^，。！？；“”「」\n]{1,48}(?=[，。！？；]|$)/g)
  return clauses?.find(clause => clause.includes(absent[0]!.name)) ?? null
}

export function eventQuotes(summary: string): string[] {
  return summary.match(/“[^”]+”|「[^」]+」/g) ?? []
}
