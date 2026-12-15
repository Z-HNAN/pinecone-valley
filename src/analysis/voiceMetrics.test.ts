import assert from 'node:assert/strict'
import test from 'node:test'
import type { HistoryEvent } from '../types/world.ts'
import { countChineseQuotedSpans, voiceMetrics } from './voiceMetrics.ts'

const event: HistoryEvent = {
  day: 1,
  year: 1,
  season: 'spring',
  dayOfSeason: 1,
  weather: '晴',
  type: 'pair',
  title: '分享点心',
  summary: '莉娜问：“要不要尝尝？”奥托说：“好呀。”',
  residentIds: ['lina', 'otto'],
  placeIds: ['bakery'],
}

test('voice audit counts quoted spans in events and reports without claiming they are dialogue', () => {
  assert.equal(countChineseQuotedSpans('没有引语。'), 0)
  assert.equal(countChineseQuotedSpans('“你好。”和「慢点。」'), 2)
  assert.deepEqual(voiceMetrics([event], new Map([[1, '莉娜问：“要不要尝尝？”奥托说：“好呀。”']])), [{
    day: 1, type: 'pair', eventQuotes: 2, reportQuotes: 2,
  }])
  assert.throws(() => voiceMetrics([event], new Map()), /Missing report for day 1/)
})
