import { candidateStoryRules } from '../../story/continuity.ts'
import type { ResidentPlan, WorldState } from '../../types/world.ts'
import type { NotePhase } from '../../notes/getNotePhase.ts'
import { socialContext } from './socialContext.ts'
import { worldPromptContext } from './common.ts'

export function dailyEventPrompt(
  world: WorldState,
  lore: string,
  plans: ResidentPlan[],
  notePhase: NotePhase | null,
): string {
  const noteRules = world.note === null
    ? ''
    : `note 使用规则：
- notePhase 为 foreshadow 时只能轻微铺垫；pre_arrival 时可以明确预告，但仍不能正式完成。
- notePhase 为 arrival 或 overdue 时，今天是当前 note 正式融入世界的关键日。除非完全不自然，今日正式事件应优先围绕 note 展开。
- new_resident 在 arrival/overdue 事件中应第一次被小镇清晰注意到，让读者理解这位居民正在进入小镇生活。
- new_place 在 arrival/overdue 事件中应第一次被明确使用、命名或注意到，不要只把地点当作普通背景。
- resident_interest 在 arrival/overdue 事件中应第一次明确成为该居民行动的一部分。`
  return `你是松果谷的小镇日报观察员。请从居民今天各自的计划中提出三件不同的候选小事，供下一步选择今日唯一的正式事件。

判断优先级从高到低：
1. 人物真的像在过日子：行为符合生活常识，动机自然，地点合适。
2. 这件事本身值得读：人物为何停在这里，做了什么、说了什么或心里掠过什么，前后有什么轻微变化。声音、短句和人物自己的想法同样是生活的一部分；不必为了日后插画而挑只靠视觉成立的事件。可以来自尝试、玩耍、分享、帮助、发现或放松；不必先制造问题，也不必得到实用成果。
3. 避免近期动作模板，但不要为了新奇安排古怪行为。

以下是稳定世界观，只描述长期不变的基调与边界：
${lore}

以下是当前动态世界状态，居民、兴趣、地点、关系、note 和历史均以此为准：
${worldPromptContext(world, notePhase)}

${socialContext(world, notePhase)}
若计划允许，用一个候选写两人想法不同，回应让原来的做法发生一点变化。可以开玩笑、婉拒、反过来邀对方试试。另留一个不依赖旧事的新鲜日常。

今日居民个人计划：
${JSON.stringify(plans, null, 2)}

${noteRules}

新近内容规则：
- 如果事件自然涉及新近居民，请适度展示其职业、习惯或性格，不要写得像读者已经非常熟悉。
- 如果事件自然发生在新近地点，请适度展示其空间特点，不要只把它当作普通地点名。
- 不要为了介绍新近内容而强行安排。

规则：
1. 每个候选都是一件轻量、温暖、有生活感的小事。三个候选的中心行为应实质不同，不要只是同一动作换材料或地点；可以来自不同居民计划。
2. solo 完全可以成立，不要为了热闹或关系增长强行互动。pair 必须来自计划里真实可交接、可分享或共同体验的一件事；两人只是同地各做各事时，应选择 solo。如果有自然的 pair，请让一个候选呈现它；没有则不必凑。两人见面默认可以说一两句具体的、属于他们此刻的话，并让对方有回应；不要让每次相遇都无声地递东西、点头或并排看风景。若沉默本身是这次相处的重点，才有意识地保留沉默。
3. 不把空泛的凝视或气味交织当成事件；但让人舒服的闲坐、吃东西、听声音、陪伴，以及显出性格的摆放和小动作，都可以成为事件。不要为了赋予意义而硬写一次修理、加工或问题解决，也不要编造不成立的问题和解决办法。
4. 行动必须符合地点、天气与常识。食物只使用明确可食用的常见原料。
5. 不要复刻最近几件历史的核心动作、主要物品或同一烦恼；只换天气、地点或材料仍算重复。若同一居民近期反复围绕职业任务或标志物行动，今天应改选其工作之外的计划，除非存在必须承接的未完事实。候选里不要再次靠固定道具撑起故事。
6. group 仅在公共地点且非常自然时使用。不要新增居民、地点或重大剧情；仅 arrival/overdue 时允许使用 note payload 中的新居民或地点。
7. summary 用二到三句话写清楚场景、具体举动以及这一刻的小变化。若有人开口，写出一句简短的原话（用中文引号）和对方的回答或反应，供日报忠实展开；不要只写“他们聊了聊”或空泛感悟。独处时可写人物当下一个具体的念头、轻声自语或身体感受，但不是每天都必须自言自语。至少给出一个和行动有关的细节；休息日可以没有实用成果，不要硬塞行动，也不要杜撰过去经历或凭空决定他人的内心。
8. 标题和原话不能点名缺席者。仅在独处时，摘要可以用一句简短的内心活动写明想着谁，勿把对方写成在场或知情。每个候选事件只发生在各自 placeIds 列出的地点；title 和 summary 不得提及其他已有地点，也不要附带尚未发生的下一站计划。不要编造已有状态未记录的旧经历、无名顾客或路人。

${candidateStoryRules(world)}

只输出 JSON，不要解释；candidates 必须恰好三个：
{"candidates":[{"type":"solo | pair | group","title":"事件标题","summary":"二到三句话","residentIds":["居民 id"],"placeIds":["地点 id"]}]}`
}
