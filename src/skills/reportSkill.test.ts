import assert from 'node:assert/strict'
import test from 'node:test'
import type { DailyEvent, WorldState } from '../types/world.ts'
import { formatDailyReport, validateReportReferences } from './reportSkill.ts'

const world: WorldState = {
  schemaVersion: 1,
  day: 1,
  year: 1,
  season: 'spring',
  dayOfSeason: 1,
  weather: '晴',
  residents: [
    { id: 'momo', name: '小狐', species: '狐狸', personality: '好奇', job: '观察者', description: '慢热。' },
    { id: 'lina', name: '莉娜', species: '兔子', personality: '认真', job: '店主', description: '经营面包店。' },
  ],
  places: [
    { id: 'bakery', name: '面包店', description: '小店。' },
    { id: 'riverside', name: '河边', description: '浅河。' },
  ],
  relationships: [],
  history: [],
  note: null,
}

const event: DailyEvent = {
  type: 'solo',
  title: '窗边小事',
  summary: '莉娜吃了一口面包。',
  residentIds: ['lina'],
  placeIds: ['bakery'],
}

test('report reference check keeps title and listed entities', () => {
  assert.doesNotThrow(() => validateReportReferences('## 窗边小事\n\n莉娜在面包店吃了一口面包。', world, event))
  assert.throws(() => validateReportReferences('## 改名\n\n莉娜吃了一口面包。', world, event), /exact daily event title/)
  assert.throws(() => validateReportReferences('## 窗边小事。\n\n莉娜吃了一口面包。', world, event), /exact daily event title/)
  assert.throws(() => validateReportReferences('# 自拟日报\n\n## 窗边小事\n\n莉娜吃了一口面包。', world, event), /must start/)
})

test('daily report gets a deterministic date and weather header before the story', () => {
  assert.equal(
    formatDailyReport('## 窗边小事\n\n莉娜在面包店吃面包。\n', world),
    '# 松果谷日报\n\n第 1 年，春季第 1 日 · 天气：晴\n\n## 窗边小事\n\n莉娜在面包店吃面包。',
  )
})

test('report reference check rejects known but unlisted people and places', () => {
  assert.throws(() => validateReportReferences('## 窗边小事\n\n小狐来了。', world, event), /unlisted resident/)
  assert.throws(() => validateReportReferences('## 窗边小事\n\n莉娜去了河边。', world, event), /unlisted place/)
})

test('report preserves spoken lines already established in the formal event', () => {
  const spokenEvent: DailyEvent = { ...event, type: 'pair', residentIds: ['lina', 'momo'], summary: '莉娜问：“要不要尝一口？”小狐说：“好呀。”' }
  assert.throws(
    () => validateReportReferences('## 窗边小事\n\n莉娜问她要不要尝一口，小狐同意了。', world, spokenEvent),
    /omitted an event quote/,
  )
  assert.doesNotThrow(() => validateReportReferences(
    '## 窗边小事\n\n莉娜问：“要不要尝一口？”小狐说：“好呀。”', world, spokenEvent,
  ))
  assert.throws(
    () => validateReportReferences('## 窗边小事\n\n莉娜问她要不要尝一口。', world, {
      ...spokenEvent, summary: '莉娜问：「要不要尝一口？」',
    }),
    /omitted an event quote/,
  )
})

test('only one grounded thought may name an absent resident', () => {
  const thought = { ...event, summary: '莉娜想着回头给小狐留一块。' }
  const report = '## 窗边小事\n\n莉娜想着回头给小狐留一块。'
  assert.doesNotThrow(() => validateReportReferences(report, world, thought))
  assert.throws(() => validateReportReferences(report, world, event), /unlisted resident/)
  assert.throws(() => validateReportReferences(report + '小狐笑了。', world, thought), /unlisted resident/)
  assert.throws(() => validateReportReferences(report + '莉娜想着回头给小狐留一块。', world, thought), /unlisted resident/)
  assert.throws(() => validateReportReferences(report, world, { ...event, summary: '莉娜想着歇一歇。桌上有小狐的杯子。' }), /unlisted resident/)
})
