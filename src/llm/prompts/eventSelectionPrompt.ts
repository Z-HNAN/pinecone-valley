import type { DailyEvent, ResidentPlan, WorldState } from '../../types/world.ts'
import type { NotePhase } from '../../notes/getNotePhase.ts'
import { socialContext } from './socialContext.ts'
import { worldPromptContext } from './common.ts'

export function eventSelectionPrompt(
  world: WorldState,
  lore: string,
  plans: ResidentPlan[],
  candidates: DailyEvent[],
  notePhase: NotePhase | null,
): string {
  const longerHistory = world.history.slice(-20).map((event) => (
    `- 第 ${event.day} 天｜${event.residentIds.join('、')}｜${event.title}：${event.summary}`
  )).join('\n') || '- 暂无'

  return `你是松果谷日报的选题审稿员。今天只能留下一个正式事件。请在三个候选中选出最像真实小镇生活、最值得读者看见的一件；如果三件都有明确问题，返回 null 并给出具体的重写方向。

稳定题材边界：
${lore}

今日世界事实：
${worldPromptContext(world, notePhase)}

${socialContext(world, notePhase)}
同样可信时，优先让较少出场的人推动事情。接续旧事要看对方的选择有没有改变结果，单纯重提旧物不加分。

最近二十天标题与核心内容（用于识别跨地点、换材料的同一母题）：
${longerHistory}

今日个人计划：${JSON.stringify(plans)}
三个候选，索引从 0 开始：${JSON.stringify(candidates)}

按以下顺序判断：
1. 人物为什么愿意停在这一刻？动作、感官细节、自然的说话方式或当下念头是否显出这个人物，而不只是完成职业任务、整理物品或给环境留下印记？安静休息、吃点心、无产出地玩一会儿完全可以胜出。
2. 与最近二十天相比，核心体验是否真的新鲜？不要把同一人的标志道具、同一种返潮／修补／对齐问题换个地点和材料又讲一遍。
3. 地点、天气、食物、工艺与已有事实是否可信？不要凭空补旧经历、额外出场人物或别的地点。候选必须只涉及自己的 residentIds、placeIds。
4. 若两个居民有真实分享、请教或共同体验，pair 很好；若只是并排做事，solo 更好。优先选择能听见人物自己的话、看见对方回应的自然相遇；“温暖、克制”不是所有人都不说话。不要把无声递物、互相点头当成每次 pair 的模板，也不要为了对话硬塞格言或解释性台词。有意的沉默可以成立，但不能让整个小镇长期像哑剧。不要为了关系分数强迫互动，也不要因为独处容易就忽略自然的相遇。
5. 若有待到来的 note，在 arrival/overdue 时优先选能让它自然进入世界的候选。

节日、到期邀请或未完目标有可信候选时，优先选择有实际进展或收尾的那件。未送达的邀请不代表赴约，不能让居民知道没亲历或没听说的事。若前提不成立或物品已过期，保留普通日常。连续三天都是同一人独处时，优先选择其他人。
接受时输出索引 0、1 或 2；只有三件都不合格才输出 null。理由须指向具体候选的优点或缺陷，不写笼统表扬。只输出 JSON：{"index":0,"reason":"具体理由"}`
}
