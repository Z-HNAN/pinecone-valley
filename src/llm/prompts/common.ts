import { storyContext } from '../../story/continuity.ts'
import type { EventType, HistoryEvent, WorldState } from '../../types/world.ts'
import type { NotePhase } from '../../notes/getNotePhase.ts'
import { formatDateLabel } from '../../utils/format.ts'

export const RECENT_EVENT_STATS_LIMIT = 20
export const ANTI_REPETITION_LIMIT = 10
export const RECENT_PATTERN_LIMIT = 20
export const EVENT_RHYTHM_LIMIT = 7
export const RECENT_RESIDENT_MAX_APPEARANCES = 3
export const RECENT_PLACE_MAX_APPEARANCES = 4

export type RecentEventStats = Record<EventType, number>

export function recentEventStats(history: HistoryEvent[]): RecentEventStats {
  const stats: RecentEventStats = { solo: 0, pair: 0, group: 0 }
  for (const event of history.slice(-RECENT_EVENT_STATS_LIMIT)) {
    stats[event.type] += 1
  }
  return stats
}

export function antiRepetitionList(world: WorldState): string {
  const recentHistory = world.history.slice(-ANTI_REPETITION_LIMIT)
  const residentNames = new Map(world.residents.map((resident) => [resident.id, resident.name]))
  const placeNames = new Map(world.places.map((place) => [place.id, place.name]))

  return recentHistory.length > 0
    ? recentHistory.map((event) => {
        const residents = event.residentIds.map((id) => residentNames.get(id) ?? id).join('、')
        const places = event.placeIds.map((id) => placeNames.get(id) ?? id).join('、')
        return `- 第 ${event.day} 天｜${residents}｜${places}｜${event.title}：${event.summary}`
      }).join('\n')
    : '- 暂无需要回避的近期模式'
}

export function relationshipSummary(world: WorldState): string {
  const residentNames = new Map(world.residents.map((resident) => [resident.id, resident.name]))
  if (world.relationships.length === 0) {
    return '- 暂无居民关系分数'
  }
  return [...world.relationships]
    .sort((a, b) => b.score - a.score)
    .map((relationship) => (
      `- ${residentNames.get(relationship.residentAId) ?? relationship.residentAId}`
      + ` (${relationship.residentAId}) 与 `
      + `${residentNames.get(relationship.residentBId) ?? relationship.residentBId}`
      + ` (${relationship.residentBId}): ${relationship.score}`
    ))
    .join('\n')
}

export function highestRelationshipSummary(world: WorldState): string {
  const highest = [...world.relationships].sort((a, b) => b.score - a.score)[0]
  if (!highest) {
    return '- 暂无最高关系组合'
  }
  const residentNames = new Map(world.residents.map((resident) => [resident.id, resident.name]))
  return `- 当前最高关系组合是 ${residentNames.get(highest.residentAId) ?? highest.residentAId}`
    + ` (${highest.residentAId}) 与 ${residentNames.get(highest.residentBId) ?? highest.residentBId}`
    + ` (${highest.residentBId})，分数 ${highest.score}。如果今天有其他自然组合，请优先考虑其他组合。`
}

export type EventRhythm = {
  last7: RecentEventStats
  consecutivePairDays: number
  prioritizeSolo: boolean
}

export function eventRhythm(history: HistoryEvent[]): EventRhythm {
  const last7: RecentEventStats = { solo: 0, pair: 0, group: 0 }
  for (const event of history.slice(-EVENT_RHYTHM_LIMIT)) {
    last7[event.type] += 1
  }

  let consecutivePairDays = 0
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index]?.type !== 'pair') break
    consecutivePairDays += 1
  }

  return {
    last7,
    consecutivePairDays,
    prioritizeSolo: consecutivePairDays >= 3 || last7.pair >= 5,
  }
}

export function eventRhythmSummary(world: WorldState): string {
  const rhythm = eventRhythm(world.history)
  return [
    `最近 ${EVENT_RHYTHM_LIMIT} 天事件类型：`,
    `- solo: ${rhythm.last7.solo}`,
    `- pair: ${rhythm.last7.pair}`,
    `- group: ${rhythm.last7.group}`,
    `最近连续 pair 天数：${rhythm.consecutivePairDays}`,
    rhythm.prioritizeSolo
      ? '当前 pair 明显过密，今天应强烈优先考虑 solo。'
      : '当前事件节奏无需额外压低 pair。',
  ].join('\n')
}

function countAppearances(history: HistoryEvent[], id: string, key: 'residentIds' | 'placeIds'): number {
  return history.filter((event) => event[key].includes(id)).length
}

export function recentResidentSummary(world: WorldState): string {
  const lines = world.residents.flatMap((resident) => {
    const appearances = countAppearances(world.history, resident.id, 'residentIds')
    if (appearances > RECENT_RESIDENT_MAX_APPEARANCES) return []
    return [
      `- ${resident.name} (${resident.id}) 目前只出现过 ${appearances} 次，仍是读者刚认识的新近居民。`
      + `职业：${resident.job}；性格：${resident.personality}；描述：${resident.description}；`
      + `兴趣：${resident.interests?.join('、') || '暂无明确兴趣'}。`,
    ]
  })
  return lines.length > 0 ? lines.join('\n') : '- 暂无新近居民'
}

export function recentPlaceSummary(world: WorldState): string {
  const lines = world.places.flatMap((place) => {
    const appearances = countAppearances(world.history, place.id, 'placeIds')
    if (appearances > RECENT_PLACE_MAX_APPEARANCES) return []
    return [
      `- ${place.name} (${place.id}) 目前只出现过 ${appearances} 次，仍是较新的地点。`
      + `空间特点：${place.description}`,
    ]
  })
  return lines.length > 0 ? lines.join('\n') : '- 暂无新近地点'
}

export function recentPatternSummary(world: WorldState): string {
  const recentHistory = world.history.slice(-RECENT_PATTERN_LIMIT)
  const lines: string[] = []

  for (const resident of world.residents) {
    const events = recentHistory.filter((event) => event.residentIds.includes(resident.id))
    if (events.length >= 2) {
      lines.push(
        `- ${resident.name} (${resident.id}) 最近出现 ${events.length} 次；代表标题：`
        + events.slice(-3).map((event) => event.title).join('、'),
      )
    }
  }

  for (const place of world.places) {
    const count = recentHistory.filter((event) => event.placeIds.includes(place.id)).length
    if (count >= 2) {
      lines.push(`- ${place.name} (${place.id}) 最近出现 ${count} 次`)
    }
  }

  return lines.length > 0 ? lines.join('\n') : '- 暂无明显高频模式'
}

export function residentRecencySummary(world: WorldState): string {
  return world.residents
    .map((resident) => {
      const lastEvent = [...world.history]
        .reverse()
        .find((event) => event.residentIds.includes(resident.id))
      const gap = lastEvent ? world.day - lastEvent.day : world.day
      return `- ${resident.name} (${resident.id}): 距上次正式事件 ${gap} 天`
    })
    .join('\n')
}

export function worldPromptContext(world: WorldState, notePhase: NotePhase | null): string {
  const story = storyContext(world)
  return [
    ...(story ? [story] : []),
    `今天是：${formatDateLabel(world.year, world.season, world.dayOfSeason)}`,
    `季节：${world.season}`,
    `天气：${world.weather}`,
    '',
    `当前居民：\n${JSON.stringify(world.residents, null, 2)}`,
    '',
    `当前地点：\n${JSON.stringify(world.places, null, 2)}`,
    '',
    `当前居民关系：\n${JSON.stringify(world.relationships, null, 2)}`,
    ...(world.note === null
      ? []
      : [
          '',
          `当前世界 note：\n${JSON.stringify(world.note, null, 2)}`,
          `notePhase：${notePhase ?? 'unknown'}`,
        ]),
    '',
    `新近居民：\n${recentResidentSummary(world)}`,
    '',
    `新近地点：\n${recentPlaceSummary(world)}`,
    '',
    `最近 ${RECENT_EVENT_STATS_LIMIT} 件事件类型统计：\n${JSON.stringify(recentEventStats(world.history), null, 2)}`,
    '',
    `最近 ${ANTI_REPETITION_LIMIT} 件正式事件（用于承接事实并回避重复）：\n${antiRepetitionList(world)}`,
    '',
    `最近 ${RECENT_PATTERN_LIMIT} 件中的高频人物与地点（提醒长期惯性，不是禁用名单）：\n${recentPatternSummary(world)}`,
  ].join('\n')
}
