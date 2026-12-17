import test from 'node:test'
import assert from 'node:assert/strict'
import { calendar, calendarLink } from '../site/calendar.js'

function view(day, index) {
  const stories = Array.from({length:day}, (_, i) => ({day:i+1, weather:'小雨', title:'风铃'}))
  return calendar({day, stories}, index, String)
}

test('opening day has thirty quiet dates and no links', () => {
  const html = view(0)
  assert.equal(html.match(/<b>/g).length, 30)
  assert.doesNotMatch(html, /href=|aria-current/)
})

test('each date opens its world day, future dates are inactive', () => {
  const html = view(32)
  assert.match(html, /第 1 年 · 夏季/)
  assert.deepEqual(html.match(/#day\/\d+/g), ['#day/31', '#day/32'])
  assert.match(html, /href="#day\/32"[^>]*aria-current="date"/)
  assert.match(html, /grid-column-start:3/)
  assert.doesNotMatch(html, /下一季/)
  assert.equal(calendarLink(30), '#days/s1')
  assert.equal(calendarLink(31), '#days/s2')
})

test('a story can return to its season across years, including old offset links', () => {
  assert.equal(calendarLink(121), '#days/s5')
  const winter = view(121, 's4')
  assert.match(winter, /第 1 年 · 冬季/)
  assert.match(winter, /href="#days\/s5"/)
  assert.match(winter, /href="#day\/120"/)
  assert.doesNotMatch(winter, /aria-current/)
  assert.equal(view(121, '30'), winter)
  assert.equal(view(121, 's999'), view(121))
})
