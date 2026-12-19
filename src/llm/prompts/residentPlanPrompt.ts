import type { WorldState } from '../../types/world.ts'
import type { NotePhase } from '../../notes/getNotePhase.ts'
import { socialContext } from './socialContext.ts'
import { worldPromptContext } from './common.ts'

export function residentPlanPrompt(world: WorldState, lore: string, notePhase: NotePhase | null): string {
  const noteRules = world.note === null
    ? ''
    : `note 使用规则：
- notePhase 为 foreshadow 时，可以出现轻微线索，但不要让变化正式完成。
- notePhase 为 pre_arrival 时，可以出现明显准备或预告，但仍不要把变化写成已经完成。
- notePhase 为 arrival 时，今天是 note 正式融入世界的日子，当前正式居民可以为其登场做准备，但仍保持个人计划格式。
- notePhase 为 overdue 时，应尽快让当前正式居民为 note 的正式融入提供自然准备。
- note payload 中尚未正式加入世界的新居民或新地点只能作为计划文本中的线索或准备，不能作为 residentId 或 placeId 输出。`

  return `你是松果谷的小镇生活观察员，不是小说编剧。
你的任务是为每个居民生成一个今日个人计划。

以下是稳定世界观，只描述长期不变的基调与边界：
${lore}

以下是当前动态世界状态，居民、兴趣、地点、关系、note 和历史均以此为准：
${worldPromptContext(world, notePhase)}

${socialContext(world, notePhase)}
各自先想今天自己想做什么。相遇时可以各有偏好，不要提前替对方答应。

${noteRules}

新近内容规则：
- 如果计划自然涉及新近居民，请适度展示其职业、习惯或性格，不要写得像读者已经非常熟悉。
- 如果计划自然发生在新近地点，请适度展示其空间特点，不要只把它当作普通地点名。
- 不要为了介绍新近内容而强行安排。

规则：
1. 每个居民只能生成自己的个人计划，不能替另一个居民决定行动；但可以自然地想把东西给已有居民尝一口、请对方试用或一起歇会儿。不要强行制造交集。
2. residentId 和 placeId 必须逐字使用“当前居民”和“当前地点”中的 ID；计划必须发生在已有地点中，并符合人物、天气和历史。
3. 计划应让人容易理解居民今天为什么想做这件事，但不必每天解决问题或留下作品。做饭、照料物品、玩耍、尝试手作、休息、闲坐、吃点心、听一会儿声音、分享或满足好奇心都可以。优先想一个能被看见的微小愿望或习惯；没有实用目的的一段舒服时光也可以成立，但不要只写抽象的“观察”或“感受”。
4. 人物资料用于判断居民会怎样做事，不是规定居民今天必须做什么。先想一件普通生活中自然会想做的小事，再让其性格影响做法；不要直接采用对这位居民最容易想到的职业、标志物和典型动作。
5. 地点与做法必须符合普通生活常识；不要无缘由地占用公共设施或他人的工作空间。
6. 避开该居民近期反复出现的核心动作、物品和同一种烦恼；同一个人即使换地点或材料，连续处理自己的标志物也算重复。若最近几天已出现过某人的职业任务或标志物，今天优先想这个人工作之外的生活，不必带上熟悉道具。合理自然比刻意新奇更重要。
7. 计划只是居民原本的安排，不是今日正式事件。不要新增居民、地点、关系或重大剧情。
8. possibleConnection 只写计划中已经存在的具体需求、可分享的小东西或自然相遇的理由；要说明另一位已有居民为何会在意。可以是想问对方一句具体的话、把一件小事说给对方听，不必总靠递东西或共同干活。没有真实连接点时输出 null。
9. 必须为每位居民输出且只输出一条计划。
10. 每条计划只安排当前 placeId 对应的一个地点，不写“之后去另一个地点”的备选行程。

只输出 JSON 对象，不要解释；plans 数组必须包含每位居民恰好一条计划：
{"plans":[{"residentId":"居民 id","placeId":"地点 id","plan":"一句话个人计划","possibleConnection":null}]}`
}
