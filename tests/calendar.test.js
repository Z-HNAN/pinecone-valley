import test from 'node:test'
import assert from 'node:assert/strict'
import { calendar, calendarLink } from '../site/calendar.js'

function view(day, index) {
  const stories = Array.from({length:day}, (_, i) => ({day:i+1, weather:'小雨', title:'风铃'}))
  return calendar({day, stories}, index, String)
}

test('opening day has thirty dates and no finished stories', () => {
  const html = view(0)
  assert.equal(html.match(/<b>/g).length, 30)
  assert.doesNotMatch(html, /#day\/|aria-current/)
})

test('each date opens its world day, future dates are inactive', () => {
  const html = view(32)
  assert.match(html, /第 1 年 · 夏季/)
  assert.deepEqual(html.match(/#day\/\d+/g), ['#day/31', '#day/32'])
  assert.match(html, /href="#day\/32"[^>]*aria-current="date"/)
  assert.doesNotMatch(html, /下一季/)
  assert.equal(calendarLink(30), '#days/s1')
  assert.equal(calendarLink(31), '#days/s2')
})

test('a story can return to its season across years, including old offset links', () => {
  assert.equal(calendarLink(121), '#days/s5')
  const winter = view(121, 's4')
  assert.match(winter, /第 1 年 · 冬季/)
  assert.match(winter, /href="#days\/s8"/)
  assert.match(winter, /href="#day\/120"/)
  assert.doesNotMatch(winter, /aria-current/)
  assert.equal(view(121, '30'), winter)
  assert.equal(view(121, 's999'), view(121))
})

test('a festival is visible before its story and gains a check only on completion', () => {
  const festivals = [{ day: 11, name:'邻里日' },{ day:17, name:'河畔集市' }]
  const stories = Array.from({length:11}, (_, i) => ({day:i+1, title:'雨', weather:'小雨'}))
  const spring = calendar({ day:10, stories:stories.slice(0,10), festivals }, 's1', String)
  assert.match(spring, /href="#day\/11"[^>]*邻里日 · 查看节日习俗/)
  assert.equal(spring.match(/class="check"/g).length, 11) // ten days plus legend
  assert.doesNotMatch(spring, /#day\/12/)
  const completed = calendar({day:11,stories,festivals}, 's1', String, 3)
  assert.match(completed, /class="selected" href="#day\/3"/)
  assert.match(completed, /邻里日 · 已记录/)
  assert.equal(completed.match(/class="check"/g).length, 12)
  const summer = calendar({day:11,stories,festivals}, 's2', String)
  assert.match(summer, /href="#day\/47"[^>]*河畔集市/)
  assert.doesNotMatch(summer, /邻里日/)
})

test('each recorded date keeps its pen stroke when the season is revisited', () => {
  const marks = html => [...html.matchAll(/<svg class="check"[^>]*>\s*<path d="([^"]+)"/g)].map(m => m[1]).slice(0,-1)
  const first = marks(view(11))
  assert.equal(first.length, 11)
  assert.ok(new Set(first).size > 1)
  assert.deepEqual(marks(view(31, 's1')).slice(0,11), first)
  assert.deepEqual(marks(view(0)), [])
})
