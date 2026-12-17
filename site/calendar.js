// A page follows a 30-day season. Weeks run continuously from the first day
// of the town, with no Gregorian dates or weekdays in the world state.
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
function weatherIcon(weather) {
  const sunny = /晴|炎热/.test(weather)
  const shape = sunny ? icons.sun : /雪|霜/.test(weather) ? icons.snow :
    /雾|风/.test(weather) ? icons.breeze : icons.cloud + (weather.includes('雨') ? icons.rain : '')
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="${sunny?'#ad641d':'#58777a'}" stroke-width="1.6" stroke-linecap="round">${shape}</svg>`
}

export function calendar(town, index, escape) {
  const latest = seasonOf(town.day)
  // Old #days/30 links used a reverse offset from the newest story.
  const requested = /^s\d+$/.test(index) ? Number(index.slice(1)) - 1 :
    /^\d+$/.test(index) ? seasonOf(town.day - Number(index)) : latest
  const season = requested >= 0 && requested <= latest ? requested : latest
  const start = season * length
  const label = `第 ${Math.floor(season / 4) + 1} 年 · ${names[season % 4]}季`
  const stories = town.stories.slice(start, start + length)
  const cells = Array.from({length}, (_, i) => {
    const position = i === 0 ? ` style="grid-column-start:${start % 7 + 1}"` : ''
    const date = `<b>${i + 1}</b>`
    const story = stories[i]
    if (!story) return `<span${position}>${date}</span>`
    const title = escape(story.title)
    const description = `${label}第 ${i+1} 日 · ${escape(story.weather)} · ${title}`
    return `<a${position} href="#day/${story.day}" aria-label="${description}" title="${description}"
      ${story.day === town.day ? 'aria-current="date"' : ''}>
      ${date}${weatherIcon(story.weather)}<span>${title}</span></a>`
  }).join('')
  function arrow(offset, text, name) {
    const target = season + offset
    return target < 0 || target > latest ? `<span aria-hidden="true">${text}</span>` :
      `<a href="${route(target)}" aria-label="${name}">${text}</a>`
  }
  return `<div class="calendar">
    <div class="calendar-head">
      ${arrow(-1,'‹','上一季')}
      <div><div class="eyebrow">小镇日历</div><h1>${label}</h1></div>
      ${arrow(1,'›','下一季')}
    </div>
    <div class="dates">${cells}</div>
    <div class="calendar-foot">
      ${town.day ? '<span>本季已有 ' + stories.length + ' 篇故事</span>' : '日历刚翻开，第一篇故事还没写下。'}
      ${season === latest ? (town.day ? '<span class="today-key">今天</span>' : '') : '<a href="#days">回到本季 →</a>'}
    </div></div>`
}
