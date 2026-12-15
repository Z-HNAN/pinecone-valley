import assert from 'node:assert/strict'
import test from 'node:test'
import type { EventType, HistoryEvent, WorldState } from '../../types/world.ts'
import {
  ANTI_REPETITION_LIMIT,
  antiRepetitionList,
  eventRhythm,
  eventRhythmSummary,
  highestRelationshipSummary,
  recentEventStats,
  recentPlaceSummary,
  recentPatternSummary,
  recentResidentSummary,
  relationshipSummary,
  worldPromptContext,
} from './common.ts'

function historyEvent(day: number, type: EventType): HistoryEvent {
  return {
    day,
    year: 1,
    season: 'spring',
    dayOfSeason: day,
    weather: '晴',
    type,
    title: `事件 ${day}`,
    summary: `不应进入避免重复清单的摘要 ${day}`,
    residentIds: ['momo'],
    placeIds: ['riverside'],
  }
}

function world(history: HistoryEvent[]): WorldState {
  return {
    schemaVersion: 1,
    day: 25,
    year: 1,
    season: 'spring',
    dayOfSeason: 25,
    weather: '晴',
    residents: [{
      id: 'momo',
      name: '小狐',
      species: '狐狸',
      personality: '好奇',
      job: '自然物收集者',
      description: '常带着旧笔记本。',
      interests: ['听声音'],
    }],
    places: [{ id: 'riverside', name: '河边', description: '浅浅的河流。' }],
    relationships: [{ residentAId: 'momo', residentBId: 'lina', score: 2 }],
    history,
    note: null,
  }
}

test('recentEventStats counts only the latest 20 events', () => {
  const history = [
    ...Array.from({ length: 5 }, (_, index) => historyEvent(index + 1, 'solo')),
    ...Array.from({ length: 10 }, (_, index) => historyEvent(index + 6, 'pair')),
    ...Array.from({ length: 10 }, (_, index) => historyEvent(index + 16, 'group')),
  ]

  assert.deepEqual(recentEventStats(history), { solo: 0, pair: 10, group: 10 })
})

test('antiRepetitionList includes compact facts for the latest events', () => {
  const history = Array.from(
    { length: ANTI_REPETITION_LIMIT + 1 },
    (_, index) => historyEvent(index + 1, 'solo'),
  )
  const result = antiRepetitionList(world(history))

  assert.doesNotMatch(result, /第 1 天/)
  assert.match(result, /第 2 天｜小狐｜河边｜事件 2：不应进入避免重复清单的摘要 2/)
  assert.match(result, /第 11 天｜小狐｜河边｜事件 11：不应进入避免重复清单的摘要 11/)
})

test('worldPromptContext includes derived context and compact recent history', () => {
  const history = Array.from({ length: 8 }, (_, index) => historyEvent(index + 1, 'solo'))
  const result = worldPromptContext(world(history), null)

  assert.match(result, /当前居民关系/)
  assert.match(result, /最近 20 件事件类型统计/)
  assert.match(result, /最近 10 件正式事件/)
  assert.match(result, /最近 20 件中的高频人物与地点/)
  assert.doesNotMatch(result, /当前世界 note/)
  assert.doesNotMatch(result, /notePhase/)
  assert.match(result, /第 1 天｜小狐｜河边｜事件 1/)
  assert.match(result, /第 8 天｜小狐｜河边｜事件 8/)
  assert.doesNotMatch(result, /最近发生的正式历史/)
})

test('worldPromptContext includes note context only when a note exists', () => {
  const input = world([])
  input.note = {
    type: 'resident_interest',
    status: 'pending',
    createdDay: 25,
    targetDay: 26,
    title: '新兴趣',
    content: '正在酝酿。',
    payload: { residentId: 'momo', interest: '声音记录' },
  }

  const result = worldPromptContext(input, 'pre_arrival')
  assert.match(result, /当前世界 note/)
  assert.match(result, /notePhase：pre_arrival/)
})

test('relationshipSummary and recentPatternSummary provide readable frequency hints', () => {
  const input = world([historyEvent(1, 'solo'), historyEvent(2, 'solo')])
  assert.match(relationshipSummary(input), /小狐 \(momo\) 与 lina \(lina\): 2/)
  assert.match(recentPatternSummary(input), /小狐 \(momo\) 最近出现 2 次/)
  assert.match(recentPatternSummary(input), /河边 \(riverside\) 最近出现 2 次/)
  assert.match(highestRelationshipSummary(input), /当前最高关系组合是/)
})

test('eventRhythm detects pair-heavy recent history and consecutive pair days', () => {
  const history = [
    historyEvent(1, 'solo'),
    ...Array.from({ length: 6 }, (_, index) => historyEvent(index + 2, 'pair')),
  ]
  assert.deepEqual(eventRhythm(history), {
    last7: { solo: 1, pair: 6, group: 0 },
    consecutivePairDays: 6,
    prioritizeSolo: true,
  })
  assert.match(eventRhythmSummary(world(history)), /强烈优先考虑 solo/)
})

test('recent content summaries respect resident and place appearance thresholds', () => {
  const input = world(Array.from({ length: 4 }, (_, index) => historyEvent(index + 1, 'solo')))
  assert.match(recentPlaceSummary(input), /河边 \(riverside\) 目前只出现过 4 次/)
  assert.doesNotMatch(recentResidentSummary(input), /小狐 \(momo\)/)

  input.history.pop()
  assert.match(recentResidentSummary(input), /小狐 \(momo\) 目前只出现过 3 次/)
})
