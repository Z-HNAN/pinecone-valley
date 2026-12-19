import type { HistoryEvent, Season, WorldState } from '../types/world.ts'

type Observance = {
  day: number
  name: string
  custom: string
  accent: string
  phases: [string, string, string]
}

export const observances: Record<Season, Observance> = {
  spring: {
    day: 11, name: '邻里日',
    custom: '邀请最近少碰面的邻居一起做一件平常小事',
    accent: '可以约定听见风铃时碰头，或一起试一串新铃',
    phases: ['想想最近没和谁说过话，找个具体理由发出邀请。', '知情的邻居可以改时间、换个去处或婉拒。', '写见面后彼此的一点新发现，或没能见面时各自怎么过。'],
  },
  summer: {
    day: 17, name: '河畔集市',
    custom: '在河边摆出自制或收藏的小物，居民可以交换、借用或只逛逛',
    accent: '若傍晚仍有人留下，可以纳凉、等萤火虫，不保证会看见',
    phases: ['选一件想摆出来的东西，说明为什么愿意拿出来。', '有人可以提前问价或提出用别的东西交换，不替对方答应。', '聚焦一个摊位上的一次选择，允许空手而归。雷雨天可收摊或取消。'],
  },
  autumn: {
    day: 14, name: '百家宴',
    custom: '邻居各带一点吃的凑成一桌，没空做菜的人也能帮忙或作客',
    accent: '可以捡一颗松果当座签，或用当季收获装点餐桌',
    phases: ['有人先打听邻居想吃什么，或提议一起凑桌。', '根据已知口味和分工调整准备，别把易坏菜品提前摆好。', '只写席间一道菜、一处空位或一次互相照顾，不罗列菜单。'],
  },
  winter: {
    day: 21, name: '冬日赠礼节',
    custom: '根据亲历的小事为邻居准备一份合心意的小礼物，不要求回礼',
    accent: '可以在长夜点一盏灯，给晚来的人留一点光',
    phases: ['从送礼者知道的真事里找一个选礼物的理由。', '写准备中的一点犹豫或改变，收礼者不能提前知道秘密。', '写礼物是否送达和收礼者自己的选择，允许没送成。'],
  },
}

export function daysUntilFestival(w: Pick<WorldState, 'season' | 'dayOfSeason'>): number {
  return observances[w.season].day - w.dayOfSeason
}

export function festivalWindow(w: Pick<WorldState, 'season' | 'dayOfSeason'>): boolean {
  const until = daysUntilFestival(w)
  return until >= 0 && until <= 2
}

export function evidence(e: HistoryEvent) {
  return `第${e.day}日，亲历者${e.residentIds.join('、')}：${e.summary}`
}

export function annual(w: WorldState) {
  const { day, name, custom, accent, phases } = observances[w.season]
  const phase = w.dayOfSeason - day
  if (w.note || phase < -2 || phase > 0) return ''
  const start = w.day - phase - 2
  // Only the proposal receives last year's evidence. Later days follow this year's actions.
  const past = phase === -2 ? w.history.find(e => e.year === w.year - 1 && e.season === w.season
    && e.dayOfSeason === day && e.story === 'festival' && (e.summary + e.title).includes(name)) : undefined
  const chain = w.history.filter(e => e.day >= start && e.day < w.day && e.story === 'festival')
  const timing = ['后天过节', '明天过节', '今天过节'][phase + 2]
  return [
    `公开节历：本季第${day}日是${name}，习俗是${custom}。写清节名。参与自愿，天气不合适可缩小或取消。`,
    `${timing}。${phases[phase + 2]} 可选细节：${accent}。不必每年都用，不另设节日。`,
    ...chain.map(evidence),
    past ? '去年同日，仅亲历者能提起，旧物不一定还在。' + evidence(past) : '只依据今年已发生的事，不虚构往届。',
    '在三个候选中保留一件无关的普通日常。前情不足时可以不参加，不能补写邀约或答复。',
    '先交代谁如何知道。公开节日不代表私人安排已传开。只延续真实发生过的事，不预设全员到场或旧物仍在。',
  ].join('\n')
}
