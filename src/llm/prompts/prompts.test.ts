import assert from 'node:assert/strict'
import test from 'node:test'
import type { ResidentPlan, WorldState } from '../../types/world.ts'
import { dailyEventPrompt } from './dailyEventPrompt.ts'
import { eventSelectionPrompt } from './eventSelectionPrompt.ts'
import { reportPrompt } from './reportPrompt.ts'
import { reportReviewPrompt } from './reportReviewPrompt.ts'
import { residentPlanPrompt } from './residentPlanPrompt.ts'
import { socialContext } from './socialContext.ts'

const world: WorldState = {
  schemaVersion: 1,
  day: 1,
  year: 1,
  season: 'spring',
  dayOfSeason: 1,
  weather: '晴',
  residents: [
    {
      id: 'momo',
      name: '小狐',
      species: '狐狸',
      personality: '好奇',
      job: '自然物收集者',
      description: '常带着旧笔记本。',
      interests: ['听声音'],
    },
    {
      id: 'lina',
      name: '莉娜',
      species: '兔子',
      personality: '认真',
      job: '面包店店主',
      description: '经营面包店。',
      interests: ['包装纸设计'],
    },
  ],
  places: [{ id: 'bakery', name: '面包店', description: '温暖的小店。' }],
  relationships: [],
  history: [],
  note: null,
}

const plans: ResidentPlan[] = [
  {
    residentId: 'momo',
    placeId: 'bakery',
    plan: '整理叶片纹路。',
    possibleConnection: '叶片纹路也许适合包装纸设计。',
  },
  {
    residentId: 'lina',
    placeId: 'bakery',
    plan: '设计新的包装纸。',
    possibleConnection: null,
  },
]

const worldWithNote: WorldState = {
  ...world,
  note: {
    type: 'resident_interest',
    status: 'pending',
    createdDay: 1,
    targetDay: 2,
    title: '新兴趣',
    content: '正在酝酿。',
    payload: { residentId: 'momo', interest: '声音记录' },
  },
}

const worldWithNewPlaceNote: WorldState = {
  ...world,
  note: {
    type: 'new_place',
    status: 'pending',
    createdDay: 1,
    targetDay: 4,
    title: '河边石阶',
    content: '河边似乎多了一条可以靠近水面的路。',
    payload: {
      place: {
        id: 'river_steps',
        name: '河边石阶',
        description: '通向浅水边的旧石阶。',
      },
    },
  },
}

test('resident plan prompt requests nullable open connection hints', () => {
  const prompt = residentPlanPrompt(worldWithNote, '世界设定', 'pre_arrival')

  assert.match(prompt, /possibleConnection/)
  assert.match(prompt, /没有真实连接点时输出 null/)
  assert.match(prompt, /每个居民只能生成自己的个人计划/)
  assert.match(prompt, /不能替另一个居民决定行动/)
  assert.match(prompt, /避开该居民近期反复出现的核心动作、物品和同一种烦恼/)
  assert.match(prompt, /没有实用目的的一段舒服时光也可以成立/)
  assert.match(prompt, /不必每天解决问题/)
  assert.match(prompt, /不要无缘由地占用公共设施/)
  assert.match(prompt, /人物资料用于判断居民会怎样做事/)
  assert.match(prompt, /能被看见的微小愿望或习惯/)
  assert.match(prompt, /想问对方一句具体的话/)
  assert.match(prompt, /当前世界 note/)
  assert.match(prompt, /notePhase：pre_arrival/)
  assert.match(prompt, /明显准备或预告/)
  assert.match(prompt, /新近内容规则/)
  assert.match(prompt, /稳定世界观，只描述长期不变的基调与边界/)
  assert.match(prompt, /当前动态世界状态/)
  assert.match(prompt, /不要新增居民、地点、关系或重大剧情/)
  assert.match(prompt, /只输出 JSON 对象/)
  assert.match(prompt, /"plans":\[/)
  assert.match(prompt, /不写“之后去另一个地点”的备选行程/)
})

test('resident plan prompt forbids pending note IDs in structured fields', () => {
  const prompt = residentPlanPrompt(worldWithNewPlaceNote, '世界设定', 'foreshadow')

  assert.match(prompt, /新居民或新地点只能作为计划文本中的线索或准备/)
  assert.match(prompt, /不能作为 residentId 或 placeId 输出/)
  assert.match(prompt, /residentId 和 placeId 必须逐字使用“当前居民”和“当前地点”中的 ID/)
})

test('daily event prompt balances rhythm and prioritizes arrival notes', () => {
  const prompt = dailyEventPrompt(worldWithNote, '世界设定', plans, 'arrival')

  assert.doesNotMatch(prompt, /默认优先 solo/)
  assert.match(prompt, /solo 完全可以成立/)
  assert.doesNotMatch(prompt, /如果存在自然交集，优先选择 pair/)
  assert.match(prompt, /possibleConnection/)
  assert.match(prompt, /不要为了热闹或关系增长强行互动/)
  assert.match(prompt, /判断优先级从高到低/)
  assert.doesNotMatch(prompt, /居民登场间隔/)
  assert.doesNotMatch(prompt, /优先选择距上次正式事件更久的居民/)
  assert.match(prompt, /食物只使用明确可食用的常见原料/)
  assert.match(prompt, /两人只是同地各做各事时，应选择 solo/)
  assert.match(prompt, /不必先制造问题/)
  assert.match(prompt, /不要为了新奇安排古怪行为/)
  assert.match(prompt, /不必为了日后插画而挑只靠视觉成立的事件/)
  assert.match(prompt, /两人见面默认可以说一两句具体的/)
  assert.match(prompt, /若沉默本身是这次相处的重点/)
  assert.match(prompt, /写出一句简短的原话/)
  assert.match(prompt, /让人舒服的闲坐、吃东西、听声音、陪伴/)
  assert.match(prompt, /候选里不要再次靠固定道具撑起故事/)
  assert.match(prompt, /candidates 必须恰好三个/)
  assert.match(prompt, /notePhase：arrival/)
  assert.match(prompt, /正式融入世界的关键日/)
  assert.match(prompt, /新近内容规则/)
  assert.match(prompt, /仅 arrival\/overdue 时允许使用 note payload/)
  assert.match(prompt, /当前动态世界状态/)
  assert.match(prompt, /每个候选都是一件轻量、温暖、有生活感的小事/)
  assert.match(prompt, /title 和 summary 不得提及其他已有地点/)
})

test('daily workflow prompts omit large note sections when no note exists', () => {
  const residentPrompt = residentPlanPrompt(world, '世界设定', 'arrival')
  const eventPrompt = dailyEventPrompt(world, '世界设定', plans, 'arrival')

  for (const prompt of [residentPrompt, eventPrompt]) {
    assert.doesNotMatch(prompt, /当前世界 note/)
    assert.doesNotMatch(prompt, /notePhase：/)
    assert.doesNotMatch(prompt, /note 使用规则/)
  }
  assert.match(eventPrompt, /居民、兴趣、地点、关系、note 和历史均以此为准/)
  assert.match(eventPrompt, /仅 arrival\/overdue 时允许使用 note payload/)
})

test('report prompt treats formal world state and event as its only current facts', () => {
  const prompt = reportPrompt(world, '稳定世界观', {
    type: 'solo',
    title: '窗边小事',
    summary: '莉娜整理了窗台。',
    residentIds: ['lina'],
    placeIds: ['bakery'],
  })

  assert.match(prompt, /今天唯一可以使用的事实/)
  assert.match(prompt, /今日正式事件不可改写/)
  assert.match(prompt, /不代表今天存在额外居民、地点或事件/)
  assert.match(prompt, /只能让正式事件 residentIds 列出的居民出场/)
  assert.match(prompt, /不能加入无名顾客、路人、店员、旁观者/)
  assert.match(prompt, /全文只发生在相关地点/)
  assert.match(prompt, /两到三个彼此相连的准确细节/)
  assert.match(prompt, /日报要保留这句话及说话者/)
  assert.match(prompt, /把这一件小事写成可以读的短篇日常/)
  assert.match(prompt, /独处时可贴近一个人物的即时念头/)
  assert.match(prompt, /人的声音不能总被环境声音取代/)
  assert.match(prompt, /人物的性别未明确时使用姓名，不猜代词/)
  assert.match(prompt, /程序会统一添加/)
  assert.match(prompt, /写到这一刻自然结束就停/)
  assert.match(prompt, /不强求物理结果/)
  assert.match(prompt, /180-360 个汉字/)
  assert.match(prompt, /## 窗边小事/)
})

test('event selection compares distinct candidates against longer history', () => {
  const candidate = {
    type: 'solo' as const,
    title: '窗边小事',
    summary: '莉娜整理了窗台。',
    residentIds: ['lina'],
    placeIds: ['bakery'],
  }
  const prompt = eventSelectionPrompt(world, '稳定世界观', plans, [candidate, candidate, candidate], null)
  assert.match(prompt, /最近二十天标题与核心内容/)
  assert.match(prompt, /核心体验是否真的新鲜/)
  assert.match(prompt, /安静休息、吃点心、无产出地玩一会儿/)
  assert.match(prompt, /pair 很好/)
  assert.match(prompt, /能听见人物自己的话/)
  assert.match(prompt, /"index":0/)
})

test('report review checks unnamed extra actors and factual drift', () => {
  const event = {
    type: 'solo' as const,
    title: '窗边小事',
    summary: '莉娜整理了窗台。',
    residentIds: ['lina'],
    placeIds: ['bakery'],
  }
  const prompt = reportReviewPrompt(world, event, '## 窗边小事\n\n一位顾客走进来。')
  assert.match(prompt, /即使无名顾客、路人、店员、旁观者也不行/)
  assert.match(prompt, /一位顾客走进来/)
  assert.match(prompt, /日报不能删掉、改掉或只概括为/)
})

test('solo mentions expire after a meeting or seven events and yield to arrivals', () => {
  const solo = {
    day: 1, year: 1, dayOfSeason: 1, season: world.season, weather: '晴',
    type: 'solo' as const, title: '一小包', summary: '小狐想给莉娜尝尝。',
    residentIds: ['momo'], placeIds: ['bakery'],
  }
  const pair = { ...solo, day: 2, type: 'pair' as const, residentIds: ['momo', 'lina'] }
  const start = { ...world, history: [solo] }
  assert.match(socialContext(start, null), /小狐独处时提到莉娜/)
  assert.equal(socialContext(start, 'arrival'), '')
  assert.equal(socialContext(start, 'overdue'), '')
  assert.equal(socialContext({ ...world, history: [solo, pair] }, null), '')
  const quiet = Array.from({ length: 7 }, (_, i) => ({ ...solo, day: i + 2, summary: '小狐在歇脚。' }))
  const later = socialContext({ ...world, history: [solo, ...quiet] }, null)
  assert.match(later, /较少出场的莉娜/)
  assert.doesNotMatch(later, /独处时提到/)
})

test('a mention does not encourage another pair during a pair streak', () => {
  const history = [1, 2, 3, 4].map(day => ({
    day, year: 1, dayOfSeason: day, season: world.season, weather: '晴',
    type: day === 1 ? 'solo' as const : 'pair' as const, title: '闲谈',
    summary: '想起莉娜。', residentIds: day === 1 ? ['momo'] : ['momo', 'otto'], placeIds: ['bakery'],
  }))
  const otto = { ...world.residents[0]!, id: 'otto', name: '奥托' }
  assert.doesNotMatch(socialContext({ ...world, residents: [...world.residents, otto], history }, null), /独处时提到/)
})

test('report lists every mandatory quote with its original punctuation', () => {
  const prompt = reportPrompt(world, '', {
    type: 'solo', title: '第二炉', summary: '莉娜说“雾天皮软些，凉得倒慢”，又说「得再等等。」',
    residentIds: ['lina'], placeIds: ['bakery'],
  })
  assert.ok(prompt.includes('“雾天皮软些，凉得倒慢”\n「得再等等。」'))
})
