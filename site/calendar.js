// Six dates per row, five rows in every 30-day season.
const length = 30
const names = ['春', '夏', '秋', '冬']
const seasonOf = day => Math.floor((Math.max(day, 1) - 1) / length)
const route = season => '#days/s' + (season + 1)
export const calendarLink = day => route(seasonOf(day))

const icons = {
  sun: '<circle cx="12" cy="12" r="5" fill="#edbf69"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  cloud: '<path fill="#e4ece7" d="M6 16a4 4 0 0 1 0-8 6 6 0 0 1 11.6 1A3.5 3.5 0 1 1 18 16Z"/>',
  rain: '<path d="M8 19l-1 2m6-2-1 2m6-2-1 2"/>',
  snow: '<path d="M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3"/>',
  breeze: '<path d="M3 8h11a3 3 0 1 0-3-3M5 12h14M3 16h11a3 3 0 1 1-3 3"/>'
}
export function weatherIcon(weather) {
  const sunny = /晴|炎热/.test(weather)
  const shape = sunny ? icons.sun : /雪|霜/.test(weather) ? icons.snow :
    /雾|风/.test(weather) ? icons.breeze : icons.cloud + (weather.includes('雨') ? icons.rain : '')
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="${sunny?'#ad641d':'#58777a'}" stroke-width="1.6" stroke-linecap="round">${shape}</svg>`
}

export function seasonIndex(town, index) {
  const latest = seasonOf(town.day)
  // Preserve links from the original reverse-chronological archive.
  const requested = /^s\d+$/.test(index) ? Number(index.slice(1)) - 1 :
    /^\d+$/.test(index) ? seasonOf(town.day - Number(index)) : latest
  return requested >= 0 && requested <= latest + 3 - latest % 4 ? requested : latest
}

export const dateLabel = day => `第 ${Math.floor(seasonOf(day)/4)+1} 年 · ${names[seasonOf(day)%4]}季第 ${(day-1)%length+1} 日`
export const flower = '<svg class="flower" aria-hidden="true" viewBox="0 0 24 24"><path fill="#da795d" d="M12 5C18 -3 27 9 19 12C27 17 16 26 12 19C7 27 -3 16 5 12C-3 7 8 -3 12 5"/><circle fill="#ffdf85" cx="12" cy="12" r="3.6"/></svg>'
// Alternate pen strokes by world day so the ink stays put when revisiting a page.
const strokes = [
  'M4 25Q6 21 9 24L19 36Q36 14 61 2Q39 18 23 41Q19 48 16 42Z',
  'M3 23Q5 20 8 23Q14 30 17 37Q32 18 59 4Q38 20 20 44Q16 48 14 42Z',
  'M6 19Q7 16 10 19L22 35Q37 15 60 3Q41 18 25 41Q23 45 19 42Z',
  'M2 27Q2 24 6 24L17 35Q39 10 58 5Q37 18 21 41Q18 45 15 42Z'
]
function check(day) {
  return `<svg class="check" aria-hidden="true" viewBox="0 0 64 48">
    <path d="${strokes[day % strokes.length]}"/></svg>`
}

export function calendar(town, index, escape, selected = town.day) {
  const season = seasonIndex(town, index)
  const start = season * length
  const festival = town.festivals?.[season%4]
  const stories = town.stories.slice(start, start + length)
  const cells = Array.from({length}, (_, i) => {
    const day = start + i + 1
    const entry = stories[i]
    const holiday = festival?.day === i+1 ? festival.name : ''
    const badge = holiday ? flower + '<strong>'+escape(holiday)+'</strong>' : ''
    const date = '<b>'+(i+1)+'</b>'
    if (!entry && !holiday) return '<span>'+date+'</span>'
    const hint = dateLabel(day) + (holiday ? ' · '+holiday : '') +
      (entry ? ' · 已记录 · '+entry.weather+' · '+entry.title : ' · 查看节日习俗')
    return `<a class="${holiday?'fest ':''}${day===selected?'selected':''}" href="#day/${day}"
      aria-label="${escape(hint)}" title="${escape(hint)}" ${day===town.day?'aria-current="date"':''}>
      ${date}${badge || weatherIcon(entry.weather)}${entry?check(day):''}</a>`
  }).join('')
  const year = Math.floor(season/4)
  const tabs = names.map((name, i) => `<a class="${i===season%4?'active':''}" href="${route(year*4+i)}">${name}</a>`).join('')
  const yearStep = (dir, name, glyph) => year+dir>=0 && year+dir<=Math.floor(seasonOf(town.day)/4)
    ? `<a href="${route(season+dir*4)}" aria-label="${name}">${glyph}</a>` : ''
  return `<section class="calendar season${season%4}" aria-label="小镇日历">
    <div class="banner">
      <div class="year">${yearStep(-1,'上一年','‹')}第 ${year+1} 年${yearStep(1,'下一年','›')}</div>
      <h1>${names[season%4]}季日历</h1>
      <div class="seasons" aria-label="选择季节">${tabs}</div>
    </div>
    <div class="dates">${cells}</div>
    <div class="legend"><span>${check(0)} 已记录 ${stories.length}/30</span><span>${flower} 节日</span>
    ${selected!==town.day && town.day ? '<a href="#days">回到今天 ↩</a>' : '<span class="now">今天 · '+(town.day ? names[seasonOf(town.day)%4]+' '+town.dayOfSeason+' 日':'开镇日')+'</span>'}</div>
    </section>`
}
