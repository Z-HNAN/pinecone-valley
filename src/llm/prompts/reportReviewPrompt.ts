import { privateThought } from '../../story/references.ts'
import type { DailyEvent, WorldState } from '../../types/world.ts'

export function reportReviewPrompt(world: WorldState, event: DailyEvent, report: string): string {
  const thought = privateThought(world, event)
  const residents = world.residents.filter((resident) => event.residentIds.includes(resident.id))
  const places = world.places.filter((place) => event.placeIds.includes(place.id))
  return `你是松果谷日报的事实与声线审稿员。核查日报有没有越出正式事件，以及事件中已有的话语是否被无声动作取代；不评价华丽程度，不要求增加情节。

今日天气：${world.weather}
正式事件：${JSON.stringify(event)}
允许出场的居民：${JSON.stringify(residents)}
允许发生的地点：${JSON.stringify(places)}
日报正文：
${report}

拒绝明确问题：
- 出现未列在事件 residentIds 的人物，即使无名顾客、路人、店员、旁观者也不行；把事件中假设或未来可能出现的人写成实际出场也不行。${thought ? `“${thought}”只表达正式事件中已有的念头，允许这一句。若写成对方实际在场、知情或已有约定，必须拒绝。` : ''}
- 物品归属、用途或去向与原文矛盾，新增第二件事、改变正式事件结果、移到别的地点、编造未记录的旧经历，或把不确定的生活常识写成确定因果。
- 对性别没有明确定义的居民擅自使用“他”或“她”。

同时检查声音与视角：如果正式事件 summary 有带引号的原话，日报不能删掉、改掉或只概括为“说了几句”；如果两人有明确交流，不能把一方的回答全部写成无声动作。没有对话的独处事件不必硬添自言自语；有意沉默也可以成立。人物的即时念头只能立足当下事实，不得凭空补旧经历或替另一人断言内心。

允许为正式事件补足合理的手部动作、物件触感、自然对话和无产出的休息片刻。仅当有明确问题时拒绝；拒绝理由指出具体句子和如何修正。只输出 JSON：{"accept":true,"reason":"具体理由"}`
}
