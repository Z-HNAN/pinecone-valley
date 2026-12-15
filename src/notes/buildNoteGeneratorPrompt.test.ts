import assert from 'node:assert/strict'
import test from 'node:test'
import type { HistoryEvent, WorldState } from '../types/world.ts'
import { buildNoteGeneratorPrompt } from './buildNoteGeneratorPrompt.ts'

function historyEvent(day: number): HistoryEvent {
  return {
    day,
    year: 1,
    season: 'spring',
    dayOfSeason: day,
    weather: '晴',
    type: 'solo',
    title: `标题 ${day}`,
    summary: `摘要 ${day}`,
    residentIds: ['momo'],
    placeIds: ['riverside'],
  }
}

const world: WorldState = {
  schemaVersion: 1,
  day: 35,
  year: 1,
  season: 'summer',
  dayOfSeason: 5,
  weather: '晴',
  residents: [{
    id: 'momo',
    name: '小狐',
    species: '狐狸',
    personality: '好奇',
    job: '收藏家',
    description: '带着笔记本。',
  }],
  places: [{ id: 'riverside', name: '河边', description: '浅浅的河流。' }],
  relationships: [],
  history: Array.from({ length: 35 }, (_, index) => historyEvent(index + 1)),
  note: null,
}

test('buildNoteGeneratorPrompt includes statistics, payload formats, and only 30 recent titles', () => {
  const prompt = buildNoteGeneratorPrompt(world, '世界设定')
  assert.match(prompt, /世界设定/)
  assert.match(prompt, /稳定世界观/)
  assert.match(prompt, /当前动态世界状态/)
  assert.match(prompt, /"solo": 30/)
  assert.match(prompt, /小狐 \(momo\): 30/)
  assert.match(prompt, /关系分数分布/)
  assert.match(prompt, /new_place/)
  assert.match(prompt, /new_resident/)
  assert.match(prompt, /resident_interest/)
  assert.doesNotMatch(prompt, /第 5 天：标题 5/)
  assert.match(prompt, /第 6 天：标题 6/)
  assert.match(prompt, /当前没有未完成 note/)
  assert.match(prompt, /"targetDay": 39/)
  assert.match(prompt, /只有本 NoteGenerator 可以建议新增居民或地点/)
  assert.match(prompt, /不要写成可每天重复执行的具体动作、固定道具或行动流程/)
  assert.match(prompt, /请只输出一个 Markdown JSON 代码块/)
  assert.match(prompt, /```json/)
})

test('buildNoteGeneratorPrompt warns when a note is already pending', () => {
  const prompt = buildNoteGeneratorPrompt({
    ...world,
    note: {
      type: 'resident_interest',
      status: 'pending',
      createdDay: 35,
      targetDay: 39,
      title: '新兴趣',
      content: '正在酝酿。',
      payload: { residentId: 'momo', interest: '声音记录' },
    },
  }, '世界设定')
  assert.match(prompt, /当前已有未完成 note，不建议生成新 note/)
})
