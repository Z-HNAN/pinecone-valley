const page = document.querySelector('#page')
const get = async url => {
  const response = await fetch(url)
  if (!response.ok) throw Error(url)
  return response.text()
}
const escape = text => String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const seasons = {spring:'春', summer:'夏', autumn:'秋', winter:'冬'}
const artUrl = 'https://raw.githubusercontent.com/Z-HNAN/pinecone-valley/stories/art/'
const png = story => story.file.replace('.md','.png')
const link = day => '#day/' + day
let town, art
function people(full) {
  return '<div class="grid">' + town.residents.map(person => {
    const friends = town.relationships.filter(r => [r.residentAId,r.residentBId].includes(person.id))
      .map(r => town.residents.find(p => p.id !== person.id && [r.residentAId,r.residentBId].includes(p.id))?.name + ' · ' + r.score)
    return `<div class="card"><img loading="lazy" src="portraits/${escape(person.id)}.png" alt="${escape(person.name)}">
      <h3>${escape(person.name)}</h3><small>${escape(person.species)} · ${escape(person.job)}</small>
      <p>${escape(person.personality)}</p>${full ? '<p>' + escape(person.description) + '</p>' : ''}
      ${full && person.interests?.length ? '<p>最近喜欢 · ' + escape(person.interests.join('、')) + '</p>' : ''}
      ${full && friends.length ? '<small>一起度过的日子<br>' + escape(friends.join('　')) + '</small>' : ''}</div>`
  }).join('') + '</div>'
}
function listing(type, index) {
  const gallery = type === 'art'
  const entries = town.stories.slice().reverse()
  const start = Math.max(0, Number(index) || 0)
  const cards = entries.slice(start,start+30).map(s => {
    const image = art.has(png(s))
    return `<a class="${gallery?'card':'row'}" href="${link(s.day)}">
      ${gallery && image ? '<img loading="lazy" src="' + artUrl + png(s) + '" alt="">' : ''}
      <small>第 ${s.day} 天</small> <strong>${escape(s.title)}</strong> <small>${gallery ? (image?'看原文':'待补画') : escape(s.weather)}</small></a>`
  }).join('')
  const more = offset => '#' + type + '/' + (start+offset)
  return `<div class="${gallery?'':'list'}"><h1>${gallery?'插画画廊':'小镇日历'}</h1>
    <div class="${gallery?'grid':''}">${cards || (gallery?'第一幅画，等第一篇故事写完再画。':'日历刚翻开，第一篇故事还没写下。')}</div>
    <div class="paging">${start ? '<a href="'+more(-30)+'">← 新一些</a>':''}${entries.length > start+30 ? '<a href="'+more(30)+'">早一些 →</a>':''}</div></div>`
}
async function story(day) {
  const entry = town.stories.find(s => s.day === day)
  if (!entry) return listing('days')
  const md = await get('reports/' + entry.file)
  const parts = md.split(/^## .+$/m)
  const body = (parts.length > 1 ? parts.slice(1).join('\n') : md).trim()
  const image = art.has(png(entry)) ? '<a href="'+artUrl+png(entry)+'"><img src="'+artUrl+png(entry)+'" alt="当日插画"></a>' : ''
  const date = md.split('\n')[2] || entry.weather
  return `<article><center class="eyebrow">第 ${day} 天 · ${escape(date)}</center>
    <h1>${escape(entry.title)}</h1>${image}
    ${body.split(/\n\s*\n/).map(p => '<p>'+escape(p)+'</p>').join('')}
    <div class="paging">${day>1?'<a href="'+link(day-1)+'">← 前一天</a>':''}
    <a href="reports/${entry.file}">Markdown 原文 ↗</a>
    ${day<town.day?'<a href="'+link(day+1)+'">后一天 →</a>':'<a href="#days">全部日记 →</a>'}</div></article>`
}
async function render() {
  const hash = location.hash
  const [tab,index] = (hash.slice(1) || 'today').split('/')
  for (const a of document.querySelectorAll('nav a')) {
    if (a.hash === '#' + (tab === 'day' ? 'days' : tab)) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  }
  let content
  if (tab === 'people') content = '<h1>住在谷里的人</h1>' + people(true)
  else if (tab === 'map') content = '<h1>在谷里散步</h1><img class="map" src="map.svg" alt="初始三地示意图"><div class="grid">' +
    town.places.map(p => '<div class="card"><h3>'+escape(p.name)+'</h3>'+escape(p.description)+'</div>').join('')+'</div>'
  else if (tab === 'days' || tab === 'art') content = listing(tab,index)
  else if (town.day || tab === 'day') content = await story(tab === 'day' ? Number(index) : town.day)
  else content = `<div class="hero"><img class="logo" src="logo.png" alt="松果谷">
    <div><div class="eyebrow">开镇手记 · 序</div><h1>春天，从风铃广场开始</h1>
    <p>沿着河边走，去面包店坐一坐，再到广场听听风铃。<br>三位邻居刚刚安顿好，故事从明天写起。</p>
    <a class="button" href="#map">沿着小路逛逛 →</a></div></div>
    <h2>先认识一下邻居</h2>${people(false)}`
  if (hash !== location.hash) return
  page.innerHTML = content
  scrollTo(0,0)
}
function failed() { page.textContent = '这页暂时没能打开。请刷新，或从下方「翻阅原稿」阅读。' }
try {
  town = JSON.parse(await get('town.json'))
  art = new Set((await get('art.txt')).split('\n'))
  document.querySelector('#clock').textContent = '松果历　' + town.year + ' 年 · ' + seasons[town.season] +
    (town.day ? ' ' + town.dayOfSeason + ' 日' : ' · 开镇日') + '　/　' + town.weather + '　/　' + town.residents.length + ' 位居民'
  addEventListener('hashchange', () => render().catch(failed))
  await render()
} catch { failed() }
