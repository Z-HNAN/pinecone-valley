import type { HistoryEvent, WorldState } from '../types/world.ts'
import { festivalWindow } from './calendar.ts'

function trigrams(text: string): Set<string> {
  const s = text.replace(/[\p{P}\p{Z}\s]/gu, '')
  return new Set(Array.from({ length: s.length - 2 }, (_, i) => s.slice(i, i + 3)))
}

export function storyConflict(w: WorldState, event: Pick<HistoryEvent, 'summary' | 'residentIds' | 'placeIds' | 'story'>): string | null {
  if (w.note) return null
  if (w.year === 1 && /去年|上届|上一届/.test(event.summary)) return '开镇第一年，没有上一年节日的记录'
  const current = trigrams(event.summary)
  for (const past of w.history.slice(-4)) {
    const before = trigrams(past.summary)
    if (Math.min(current.size, before.size) < 20) continue
    const overlap = [...current].filter(g => before.has(g)).length
    if (overlap / Math.min(current.size, before.size) >= 0.5) return '大段重复了前四天的动作与文字。请写今天真正的新结果。'
  }
  const rain = ['雷阵雨', '小雨', '小雪', '大雪']
  if (rain.some(x => x !== w.weather && event.summary.startsWith(x))) return '天气与当天记录不符'
  if (festivalWindow(w) || event.story === 'close') return null
  const recent = w.history.slice(-3)
  if (recent.length === 3 && event.residentIds.length === 1 && w.residents.length > 1
    && recent.every(e => e.type === 'solo' && e.residentIds[0] === event.residentIds[0])) {
    return '连续独处三天，请改看其他居民的日常'
  }
  return null
}
