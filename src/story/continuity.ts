import type { DailyEvent, HistoryEvent, StoryAction, WorldState } from '../types/world.ts'
import { annual, daysUntilFestival, evidence, festivalWindow } from './calendar.ts'

// The date, cast and place already live on the opening event. Following contiguous
// markers makes a restored snapshot sufficient and a missed day expires the thread.
export function activeStory(w: WorldState): HistoryEvent[] {
  if (w.note || festivalWindow(w)) return []
  const last = w.history.at(-1)
  if (!last || last.day !== w.day - 1) return []
  if (last.story === 'invite' || last.story === 'goal') return [last]
  const start = w.history.at(-2)
  if (last.story === 'progress' && start?.story === 'goal' && start.day === w.day - 2) return [start, last]
  return []
}

function firstSnow(w: WorldState): boolean {
  return w.season === 'winter' && w.weather === '小雪'
    && !w.history.some(e => e.year === w.year && e.weather === '小雪')
}

export function storyOptions(w: WorldState): StoryAction[] {
  if (w.note) return []
  if (festivalWindow(w)) return ['festival']
  const thread = activeStory(w)
  if (thread.length) return thread.at(-1)?.story === 'goal' ? ['progress', 'close'] : ['close']
  const until = daysUntilFestival(w)
  // Reserve the preparations and a quiet day on either side. Never open a
  // three-day thread whose conclusion would collide with preparations.
  if ((until >= -1 && until <= 4) || w.history.slice(-5).some(e => e.story)) return []
  if (w.day % 5 !== 0 && !firstSnow(w)) return []
  return ['invite', 'goal']
}

export function storyContext(w: WorldState): string {
  if (w.note) return ''
  if (festivalWindow(w)) return annual(w)
  const thread = activeStory(w)
  if (thread.length) {
    const action = thread.at(-1)!.story
    const task = action === 'invite'
      ? '昨日的一次性邀请今天到期。写出实际回应、改法、婉拒、取消或无人来。旧纸条不能续约。'
      : action === 'goal'
        ? '接续昨天的小目标。可以今天结束，或让一次尝试改变办法，留下明天能验证的问题。'
        : '今天收尾，回答最初的问题。没有做到、放弃或天气不允许也是结果，不再延期。'
    return [task, ...thread.map(evidence),
      '只有亲历者知情，后来者须现场发现或听说。优先让已有当事人行动。前情不足时可让事情自然淡去。'].join('\n')
  }
  if (storyOptions(w).includes('invite')) {
    return [
      firstSnow(w) ? '今年初雪，可以临时相约踩雪，也可以留在家里。' : '',
      '今天可从真实经历里选一件值得延续的小事。居民可以发出明天有效的邀请，或迈出两三天能看出成败的小目标的第一步。没有合适的事就照常生活。',
      '按情境考虑试吃、交换手作、小游戏或迎接真实新邻居。不要新增节日或编造新人。',
      w.weather === '晴' && w.season !== 'winter' ? '好天气还可以商量野餐，明天再决定能否成行。' : '',
    ].filter(Boolean).join('\n')
  }
  return ''
}

const actionRules: Record<StoryAction, string> = {
  invite: 'invite 只用于今天实际说出口或公开写下的次日邀请，摘要写明“明天”及谁能得知，心里打算不算',
  goal: 'goal 用于明确提出小目标并开始尝试，摘要交代判断成败的条件',
  progress: 'progress 用于推进昨天的目标且还未结束',
  close: 'close 用于交代先前邀请或目标的真实结果，包括未成',
  festival: 'festival 用于本季节日或它的筹备，摘要请点明节名',
}

export function candidateStoryRules(w: WorldState): string {
  const allowed = storyOptions(w)
  if (!allowed.length) return '今天不新开活动，不输出 story。'
  return [
    '只有相关候选才加 story 字段，值仅限下列英文标记之一。普通日常省略该字段。保留一个普通日常候选。',
    ...allowed.map(action => actionRules[action]),
  ].join('\n')
}

export function checkStory(w: WorldState, event: DailyEvent): void {
  if (event.story === undefined) return
  if (!storyOptions(w).includes(event.story)) throw new Error('story 不符合今天的节历或故事阶段，普通事件省略 story')
  if (event.story === 'invite' && !/明天|明日/.test(event.summary)) throw new Error('次日邀请须在摘要中写明明天')
}
