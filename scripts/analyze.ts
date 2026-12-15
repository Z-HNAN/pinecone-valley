import { loadNoteHistory, recentNoteHistory } from '../src/notes/noteHistory.ts'
import type { EventType, HistoryEvent } from '../src/types/world.ts'
import { parseOptions, worldPathsFromOptions } from '../src/cli/options.ts'
import { loadWorldBundle } from '../src/world/loadWorldBundle.ts'

const RECENT_TITLE_COUNT = Infinity
const eventTypes: EventType[] = ['solo', 'pair', 'group']

function countById(events: HistoryEvent[], key: 'residentIds' | 'placeIds'): Map<string, number> {
  const counts = new Map<string, number>()

  for (const event of events) {
    for (const id of event[key]) {
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  }

  return counts
}

function printSection(title: string, lines: string[]): void {
  console.log(`\n${title}`)
  for (const line of lines) {
    console.log(`- ${line}`)
  }
}

const paths = worldPathsFromOptions(parseOptions(process.argv.slice(2)))
const { world } = await loadWorldBundle(paths)

const eventTypeCounts = new Map<EventType, number>(eventTypes.map((type) => [type, 0]))
for (const event of world.history) {
  eventTypeCounts.set(event.type, (eventTypeCounts.get(event.type) ?? 0) + 1)
}

const residentCounts = countById(world.history, 'residentIds')
const placeCounts = countById(world.history, 'placeIds')

const relationshipCounts = new Map<number, number>()
for (const relationship of world.relationships) {
  relationshipCounts.set(
    relationship.score,
    (relationshipCounts.get(relationship.score) ?? 0) + 1,
  )
}

const recentEvents = [...world.history]
  .sort((a, b) => b.day - a.day)
  .slice(0, RECENT_TITLE_COUNT)
const recentNotes = recentNoteHistory(await loadNoteHistory(world, paths.snapshots))

console.log(`世界分析（第 ${world.day} 天，共 ${world.history.length} 个事件）`)

printSection(
  '事件类型分布',
  eventTypes.map((type) => `${type}: ${eventTypeCounts.get(type) ?? 0}`),
)

printSection(
  '居民出现次数',
  world.residents
    .map((resident) => ({
      label: `${resident.name} (${resident.id})`,
      count: residentCounts.get(resident.id) ?? 0,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map(({ label, count }) => `${label}: ${count}`),
)

printSection(
  '地点出现次数',
  world.places
    .map((place) => ({
      label: `${place.name} (${place.id})`,
      count: placeCounts.get(place.id) ?? 0,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .map(({ label, count }) => `${label}: ${count}`),
)

printSection(
  '关系分布',
  [...relationshipCounts.entries()]
    .sort(([scoreA], [scoreB]) => scoreA - scoreB)
    .map(([score, count]) => `分数 ${score}: ${count}`),
)

printSection(
  '最近标题列表',
  recentEvents.map((event) => `第 ${event.day} 天：${event.title}`),
)

console.log('\n最近 10 条 note')
if (recentNotes.length === 0) {
  console.log('- 暂无可追溯 note')
}
for (const entry of recentNotes) {
  const ending = entry.endedDay === null
    ? `尚未结束（目标第 ${entry.note.targetDay} 天）`
    : `第 ${entry.endedDay} 天结束`
  console.log(`- 第 ${entry.appearedDay} 天出现，${ending}｜${entry.note.type}｜${entry.note.title}`)
  console.log(`  内容：${entry.note.content}`)
  console.log(`  payload：${JSON.stringify(entry.note.payload)}`)
}
