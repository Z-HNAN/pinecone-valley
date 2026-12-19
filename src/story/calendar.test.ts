import assert from 'node:assert/strict'
import test from 'node:test'
import type { WorldState, HistoryEvent } from '../types/world.ts'
import { annual, observances } from './calendar.ts'
import { activeStory, checkStory, storyContext, storyOptions } from './continuity.ts'
import { storyConflict } from './quality.ts'

function entry(day: number, summary = '在草地坐了会儿。'): HistoryEvent {
  return { day, dayOfSeason: (day - 1) % 30 + 1, year: Math.ceil(day / 120), season: 'spring',
    weather: '晴', type: 'solo', title: '歇脚', summary, residentIds: ['one'], placeIds: ['field'] }
}
function day(d: number, history: HistoryEvent[] = []): WorldState {
  const { year, season, dayOfSeason, weather } = entry(d)
  return {
    schemaVersion: 1, year, season, day: d, dayOfSeason, weather, history, note: null,
    residents: ['one', 'two'].map(id => ({ id, name: id, species: '兔', personality: '', description: '', job: '' })),
    places: [{ id: 'field', name: '草地', description: '' }], relationships: [],
  }
}
test('each season has exactly its own three-day preparation and festival window', () => {
  for (const [s, holiday] of Object.entries(observances)) {
    const season = s as WorldState['season']
    for (let i = 1; i <= 30; i++) {
      const input = { ...day(i), season }
      const hint = storyContext(input)
      const inWindow = i <= holiday.day && i >= holiday.day - 2
      assert.equal(hint.includes(holiday.name), inWindow)
      assert.equal(storyOptions(input).includes('festival'), inWindow)
    }
  }
})

test('recall only uses last year’s actual festival once and only links marked preparations', () => {
  const previous = { ...entry(11, '邻里日无人来。'), story: 'festival' as const }
  const opening = day(129, [entry(10, '邻里日预告'), previous])
  assert.match(annual(opening), /亲历者one：邻里日无人来/)
  assert.doesNotMatch(annual(opening), /邻里日预告/)
  assert.doesNotMatch(annual(day(249, [previous])), /亲历者one/)
  const now = day(131, [previous, { ...entry(129, '今年的邀请'), story: 'festival' }, entry(130, '无关的日常')])
  assert.match(annual(now), /今年的邀请/)
  assert.doesNotMatch(annual(now), /无人来|无关的日常/)
})

test('an old sign cannot restart an expired invitation', () => {
  const first = { ...entry(55, '明天愿不愿意来试试？'), story: 'invite' as const }
  const repeat = entry(56, '读了旧牌：明天谁愿意来试试？')
  assert.deepEqual(activeStory(day(56, [first])), [first])
  assert.deepEqual(activeStory(day(57, [first])), [])
  assert.deepEqual(activeStory(day(57, [first, repeat])), [])
  assert.deepEqual(storyOptions(day(60, [first, repeat])), [])
})

test('story screening distinguishes continuing from copying and yields to notes', () => {
  const s = '雨势渐大，檐下只落着水声，始终没有人来，她仍把灯留到天色变暗，才收碟关门。'
  const w = day(17, [entry(16, s)])
  assert.match(storyConflict(w, entry(17, '午后，' + s))!, /大段重复/)
  assert.equal(storyConflict(w, entry(17, '雨停了，店里来了一个熟人。')), null)
  assert.match(storyConflict(w, entry(17, '小雨敲窗。'))!, /天气/)
  w.note = { type: 'new_place', status: 'pending', targetDay: 18, createdDay: 15, title: '新店', content: '开店', payload: {} }
  assert.equal(storyContext(w), '')
  assert.equal(storyConflict(w, entry(17, s)), null)
})

test('a fourth solo by one actor yields outside the festival', () => {
  const history = [entry(13), entry(14), entry(15)]
  assert.match(storyConflict(day(16, history), entry(16))!, /连续独处/)
  assert.equal(storyConflict(day(11, [entry(8), entry(9), entry(10)]), entry(11)), null)
})

test('first year cannot invent a failed festival from last year', () => {
  const invented = entry(11, '邻里日到了，去年也没办成。')
  assert.match(storyConflict(day(11), invented)!, /开镇第一年/)
  assert.match(storyContext(day(11)), /不虚构往届/)
  assert.equal(storyConflict(day(11), entry(11, '邻里日今天没办成。')), null)
})

test('community dates use different customs and optional seasonal details', () => {
  for (const [season, date, name, detail] of [
    ['spring', 11, '邻里日', '风铃'], ['summer', 17, '河畔集市', '萤火虫'],
    ['autumn', 14, '百家宴', '松果'], ['winter', 21, '冬日赠礼节', '点一盏灯'],
  ] as const) {
    const hint = storyContext({ ...day(date), season })
    assert.ok(hint.includes(name) && hint.includes(detail))
    assert.match(hint, /今天过节/)
    assert.doesNotMatch(hint, /换手节/)
  }
  assert.doesNotMatch(annual(day(129, [entry(11, '换手节的风铃')])), /去年同日/)
})

test('first snow is optional and does not displace an invitation or winter gifts', () => {
  const snow = { ...day(92, [entry(91)]), season: 'winter' as const, weather: '小雪' }
  assert.match(storyContext(snow), /今年初雪/)
  assert.doesNotMatch(storyContext({ ...snow, history: [{ ...entry(91), weather: '小雪' }] }), /今年初雪/)
  assert.match(storyContext({ ...snow, history: [{ ...entry(91, '明天谁愿意来喝茶？'), story: 'invite' }] }), /邀请今天到期/)
  assert.match(storyContext({ ...snow, day: 111, dayOfSeason: 21 }), /冬日赠礼节/)
})

test('only timely invitations and goals can advance and a final solo may close a goal', () => {
  const invite = { ...entry(5), story: 'invite' as const }
  assert.throws(() => checkStory(day(5), invite), /明天/)
  checkStory(day(5), { ...invite, summary: '明天来喝茶吗？' })
  assert.deepEqual(storyOptions(day(6, [invite])), ['close'])
  assert.throws(() => checkStory(day(6, [invite]), { ...entry(6), story: 'progress' }), /阶段/)
  const goal = { ...entry(5), story: 'goal' as const }
  const progress = { ...entry(6), story: 'progress' as const }
  assert.deepEqual(storyOptions(day(6, [goal])), ['progress', 'close'])
  const last = day(7, [entry(4), goal, progress])
  assert.deepEqual(storyOptions(last), ['close'])
  const close = { ...entry(7), story: 'close' as const }
  checkStory(last, close)
  assert.equal(storyConflict(last, close), null)
  assert.throws(() => checkStory(day(8, [goal, progress]), close), /阶段/)
  assert.deepEqual(storyOptions(day(9, [{ ...goal, day: 8 }])), ['festival'])
})
