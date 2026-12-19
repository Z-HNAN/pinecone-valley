import { activeStory } from '../../story/continuity.ts'
import { festivalWindow } from '../../story/calendar.ts'
import type { NotePhase } from '../../notes/getNotePhase.ts'
import type { WorldState } from '../../types/world.ts'
import { eventRhythm } from './common.ts'

// A mention is a possible lead, never evidence of a promise or shared knowledge.
export function socialContext(world: WorldState, phase: NotePhase | null): string {
  if (world.note || phase || festivalWindow(world) || activeStory(world).length) return ''
  const recent = world.history.slice(-7)
  if (!recent.length) return ''
  const hints: string[] = []
  const counts = world.residents.map(({ name, id }) => ({
    name, count: recent.filter(e => e.residentIds.includes(id)).length,
  })).sort((a, b) => a.count - b.count)
  const first = counts[0]
  if (first && counts.at(-1)!.count - first.count >= 2) {
    const names = counts.filter(r => r.count === first.count).map(r => r.name)
    hints.push(`最近较少出场的${names.join('、')}可以主动拿主意，或有自己的独处时光，别只做别人的听众。`)
  }
  const crowded = world.places.find(p => recent.filter(e => e.placeIds.includes(p.id)).length >= 4)
  if (crowded && world.places.length > 1) {
    hints.push(`最近常在${crowded.name}，今天优先换个适合的地方和动作。`)
  }
  if (!eventRhythm(world.history).prioritizeSolo) {
    for (const event of recent) {
      if (event.type !== 'solo' || event.story) continue
      const speaker = world.residents.find(r => r.id === event.residentIds[0])
      if (!speaker) continue
      const other = world.residents.find(r => r.id !== speaker.id && event.summary.includes(r.name)
        && !recent.some(e => e.day > event.day && e.residentIds.includes(r.id) && e.residentIds.includes(speaker.id)))
      if (!other) continue
      hints.push(`第${event.day}天${speaker.name}独处时提到${other.name}：“${event.summary}”。仅供核对，不能假设对方知情或双方有约。若确有未了的心愿且仍合时宜，可让当事人主动接续一次，给对方按自己喜好回应的余地。已经处理过就略过。`)
      break
    }
  }
  return hints.join('\n')
}
