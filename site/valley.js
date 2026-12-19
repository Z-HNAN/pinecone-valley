import { calendar, calendarLink, dateLabel, seasonIndex, weatherIcon, flower } from './calendar.js'
const page = document.querySelector('#page')
const get = async url => {
  const response = await fetch(url)
  if (!response.ok) throw Error(url)
  return response.text()
}
const escape = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')

const artUrl = 'art/'
const png = story => story.file.replace('.md','.png')
const link = day => '#day/' + day
let town, art
function people() {
  return '<div class="grid">' + town.residents.map(person => {
    const friends = town.relationships.filter(r => [r.residentAId,r.residentBId].includes(person.id))
      .map(r => town.residents.find(p => p.id !== person.id && [r.residentAId,r.residentBId].includes(p.id))?.name + ' · ' + r.score)
    return `<div class="card"><img loading="lazy" src="portraits/${escape(person.id)}.png" alt="${escape(person.name)}">
      <h3>${escape(person.name)}</h3><small>${escape(person.species)} · ${escape(person.job)}</small>
      <p>${escape(person.personality)}</p><p>${escape(person.description)}</p>
      ${person.interests?.length ? '<p>最近喜欢 · ' + escape(person.interests.join('、')) + '</p>' : ''}
      ${friends.length ? '<small>一起度过的日子<br>' + escape(friends.join('　')) + '</small>' : ''}${related('residentIds',person.id)}</div>`
  }).join('') + '</div>'
}
function related(key,id) {
  const matches = town.stories.filter(s => s[key]?.includes(id)).reverse()
  if (!matches.length) return ''
  return '<details><summary>相关故事 · '+matches.length+'</summary>' +
    matches.map(s => `<a href="${link(s.day)}">第 ${s.day} 天 · ${escape(s.title)}</a>`).join('')+'</details>'
}
function gallery(index) {
  const entries = town.stories.filter(s => art.has(png(s))).reverse()
  const start = Math.max(0, Number(index) || 0)
  const cards = entries.slice(start,start+30).map(s => {
    return `<a class="card illustration" href="${link(s.day)}">
      <img loading="lazy" src="${artUrl+png(s)}" alt="">
      <small>第 ${s.day} 天</small> <strong>${escape(s.title)}</strong></a>`
  }).join('')
  const more = offset => '#art/' + (start+offset)
  return `<div><h1>插画画廊</h1>
    <div class="grid">${cards || '还没有插画。'}</div>
    <div class="paging">${start ? '<a href="'+more(-30)+'">← 新一些</a>':''}${entries.length > start+30 ? '<a href="'+more(30)+'">早一些 →</a>':''}</div></div>`
}
async function story(entry, festival) {
  const { day } = entry
  const md = await get('reports/' + entry.file)
  const parts = md.split(/^## .+$/m)
  const body = (parts.length > 1 ? parts.slice(1).join('\n') : md).trim()
  const image = art.has(png(entry)) ? '<a class="picture" href="'+artUrl+png(entry)+'"><img src="'+artUrl+png(entry)+'" alt="'+escape(entry.title)+'，打开原画"></a>' : ''
  const occasion = festival ? `<details class="occasion"><summary>${flower}${escape(festival.name)}</summary>
    <p>${escape(festival.custom)}。</p></details>` : ''
  const cast = town.residents.filter(r => entry.residentIds?.includes(r.id))
    .map(r => escape(r.name)).join('、')
  const places = town.places.filter(p => entry.placeIds?.includes(p.id)).map(p => escape(p.name)).join('、')
  return `<article>${image}<div class="prose">
    <div class="meta">${dateLabel(day)} ${weatherIcon(entry.weather)} ${escape(entry.weather)} ${occasion}</div>
    <h2>${escape(entry.title)}</h2>
    ${cast ? '<div class="byline">'+cast+'　·　'+places+'</div>' : ''}
    ${body.split(/\n\s*\n/).map(p => '<p>'+escape(p)+'</p>').join('')}
    <div class="paging"><a href="${calendarLink(day)}" class="back">↑ 日历</a>${day>1?'<a href="'+link(day-1)+'">← 前一天</a>':''}
    <a href="reports/${entry.file}">原文 ↗</a>
    ${day<town.day?'<a href="'+link(day+1)+'">后一天 →</a>':''}</div></div></article>`
}

function showCalendar(tab, index) {
  const requested = tab === 'day' ? Number(index) : 0
  const route = requested > 0 && Number.isSafeInteger(requested) ? calendarLink(requested).split('/')[1] : index
  const season = seasonIndex(town, tab === 'today' ? undefined : route)
  const start = season * 30
  const festival = town.festivals?.[season%4]
  const special = start + (festival?.day ?? 0)
  const day = requested > start && requested <= start+30 && (requested <= town.day || requested===special)
    ? requested : start < town.day ? Math.min(start+30,town.day) : special
  const entry = town.stories[day-1]
  page.innerHTML = calendar(town, 's'+(season+1), escape, day) +
    '<section id="reading" aria-live="polite" tabindex="-1"></section>'
  const reading = document.querySelector('#reading')
  if (entry) {
    reading.textContent = '正在翻开手记…'
    story(entry, day === special ? festival : null).then(html => {
      reading.innerHTML = html
      if (reading.isConnected && tab === 'day') openReading()
    }).catch(() => { reading.textContent = '这篇手记暂时无法读取，请刷新重试。'; if (reading.isConnected) openReading() })
  } else if (festival) {
    reading.innerHTML = `<div class="preview"><div class="meta">${flower} ${dateLabel(special)} · 节日预告</div>
      <h2>${escape(festival.name)}</h2><p>${escape(festival.custom)}。</p></div>`
  }
  document.title = (entry?.title || festival?.name || '小镇日历')+' · 松果谷'
}

function render() {
  const [tab,index] = (location.hash.slice(1) || 'days').split('/')
  const active = ['people','map','art'].includes(tab) ? tab : 'days'
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === '#' + active) {
      a.setAttribute('aria-current','page')
      document.title = a.textContent+' · 松果谷'
    } else a.removeAttribute('aria-current')
  }
  if (tab === 'people') page.innerHTML = '<h1>住在谷里的人</h1>' + people()
  else if (tab === 'map') page.innerHTML = '<h1>在谷里散步</h1><img class="map" src="map.svg" alt="初始三地示意图"><div class="grid">' +
    town.places.map(p => '<div class="card"><h3>'+escape(p.name)+'</h3>'+escape(p.description)+related('placeIds',p.id)+'</div>').join('')+'</div>'
  else if (tab === 'art') page.innerHTML = gallery(index)
  else showCalendar(tab,index)
  if (tab !== 'day') scrollTo(0,0)
  else if (document.querySelector('.preview')) openReading()
}
function openReading() {
  const reading = document.querySelector('#reading')
  reading?.focus({preventScroll:true})
  reading?.scrollIntoView({block:'start'})
}
try {
  town = JSON.parse(await get('town.json'))
  art = new Set((await get('art.txt')).split('\n'))
  history.scrollRestoration = 'manual'
  addEventListener('hashchange', render)
  document.addEventListener('click', e => {
    const a = e.target.closest('a')
    if (a?.classList.contains('back')) {
      e.preventDefault()
      scrollTo(0,0)
    } else if (a?.hash && a.hash === location.hash) {
      if (a.hash.startsWith('#day/')) openReading()
      else scrollTo(0,0)
    }
  })
  render()
} catch { page.textContent = '这页暂时没能打开，请刷新重试。' }
