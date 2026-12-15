import type { EventType, HistoryEvent, WorldState } from '../types/world.ts'
import { recentPatternSummary, relationshipSummary } from '../llm/prompts/common.ts'

const NOTE_HISTORY_LIMIT = 30
const eventTypes: EventType[] = ['solo', 'pair', 'group']

function countIds(events: HistoryEvent[], key: 'residentIds' | 'placeIds'): Map<string, number> {
  const counts = new Map<string, number>()
  for (const event of events) {
    for (const id of event[key]) {
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  }
  return counts
}

function formatCounts(items: { id: string; name: string }[], counts: Map<string, number>): string {
  return items
    .map((item) => `- ${item.name} (${item.id}): ${counts.get(item.id) ?? 0}`)
    .join('\n')
}

function relationshipDistribution(world: WorldState): string {
  const counts = new Map<number, number>()
  for (const relationship of world.relationships) {
    counts.set(relationship.score, (counts.get(relationship.score) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort(([left], [right]) => left - right)
    .map(([score, count]) => `- 分数 ${score}: ${count} 组`)
    .join('\n') || '- 暂无关系分数'
}

export function buildNoteGeneratorPrompt(world: WorldState, lore: string): string {
  const recentHistory = world.history.slice(-NOTE_HISTORY_LIMIT)
  const residentCounts = countIds(recentHistory, 'residentIds')
  const placeCounts = countIds(recentHistory, 'placeIds')
  const eventStats = Object.fromEntries(
    eventTypes.map((type) => [type, recentHistory.filter((event) => event.type === type).length]),
  )
  const currentNoteWarning = world.note === null
    ? '当前没有未完成 note，可以提出新的候选。'
    : '当前已有未完成 note，不建议生成新 note，除非是用于替换或取消。'

  return `你是松果谷的世界扩展顾问。

你的任务不是写今日事件，而是根据当前世界状态，提出 3 个“世界笔记 note”候选。
这些 note 会被人工挑选后写入 world.note，并在后续几天的 runDay 中逐渐被世界吸收。

稳定世界观（只描述长期不变的基调与边界）：
${lore}

当前动态世界状态：

当前时间：
第 ${world.year} 年，${world.season} 第 ${world.dayOfSeason} 日，总第 ${world.day} 天，天气 ${world.weather}

当前居民：
${JSON.stringify(world.residents, null, 2)}

当前地点：
${JSON.stringify(world.places, null, 2)}

当前关系：
${relationshipSummary(world)}

关系分数分布：
${relationshipDistribution(world)}

最近 ${NOTE_HISTORY_LIMIT} 条事件类型统计：
${JSON.stringify(eventStats, null, 2)}

居民出现次数：
${formatCounts(world.residents, residentCounts)}

地点出现次数：
${formatCounts(world.places, placeCounts)}

最近标题：
${recentHistory.map((event) => `- 第 ${event.day} 天：${event.title}`).join('\n') || '- 暂无历史标题'}

当前观察到的高频模式：
${recentPatternSummary({ ...world, history: recentHistory })}

当前 note 状态：
${JSON.stringify(world.note, null, 2)}
${currentNoteWarning}

请提出 3 个 note 候选。

note 只能是以下三种类型之一：
1. new_resident
2. new_place
3. resident_interest

要求：
- 每个 note 只能引入一个变化。
- 变化要能在 3-5 天内自然融入。
- 不要直接改写世界观。
- 不要引入战争、死亡、灾难、阴谋、魔法大事件。
- 优先解决当前世界的问题，例如地点太少、关系不均衡、角色行为重复。
- new_resident 的人物资料和 resident_interest 应描述性格、关注点、审美或宽泛好奇心，不要写成可每天重复执行的具体动作、固定道具或行动流程。
- note 是临时变化种子，不是历史记录。
- note 被消费后会写入正式 world 状态，然后 note 会被清空。
- 只有本 NoteGenerator 可以建议新增居民或地点；其他每日流程不得自行新增。
- createdDay 必须是 ${world.day}。
- targetDay 必须在 ${world.day + 3} 到 ${world.day + 5} 之间。

三种 payload 格式：
- new_place: {"place":{"id":"唯一地点 id","name":"地点名","description":"地点描述"}}
- new_resident: {"resident":{"id":"唯一居民 id","name":"居民名","species":"物种","personality":"性格","job":"职业","description":"描述","interests":["可选兴趣"]}}
- resident_interest: {"residentId":"已有居民 id","interest":"新兴趣"}

请只输出一个 Markdown JSON 代码块，不要在代码块前后输出解释文本。
输出格式：
\`\`\`json
[
  {
    "name": "候选名称",
    "reason": "为什么建议这个 note，它解决什么问题",
    "note": {
      "type": "new_place | new_resident | resident_interest",
      "status": "pending",
      "createdDay": ${world.day},
      "targetDay": ${world.day + 4},
      "title": "note 标题",
      "content": "说明这个变化如何开始酝酿",
      "payload": {}
    }
  }
]
\`\`\``
}
