import { eventQuotes, privateThought } from '../../story/references.ts'
import type { DailyEvent, WorldState } from '../../types/world.ts'
import { formatDateLabel } from '../../utils/format.ts'

export function reportPrompt(world: WorldState, lore: string, event: DailyEvent): string {
  const quotes = eventQuotes(event.summary)
  const thought = privateThought(world, event)
  const relatedResidents = world.residents.filter((resident) => event.residentIds.includes(resident.id))
  const relatedPlaces = world.places.filter((place) => event.placeIds.includes(place.id))

  return `你是松果谷日报的记录员。把下面这一件今日正式事件写成温暖、具体、有生活感的小镇日报。

以下内容是今天唯一可以使用的事实：
今天是：${formatDateLabel(world.year, world.season, world.dayOfSeason)}
季节：${world.season}
天气：${world.weather}

今日正式事件：
${JSON.stringify(event, null, 2)}
${quotes.length ? '以下原话须逐条原样复制到正文，保留引号，不能在引号内增删标点。需要补句号请放在引号外。\n' + quotes.join('\n') : ''}

相关居民：
${JSON.stringify(relatedResidents, null, 2)}

相关地点：
${JSON.stringify(relatedPlaces, null, 2)}

稳定世界观仅用于把握题材边界，不代表今天存在额外居民、地点或事件：
${lore}

写作规则：
1. 今日正式事件不可改写。紧贴 summary 中的举动、现场、说出的原话和当下想法，只补充使它发生的细节；把这一件小事写成可以读的短篇日常：它怎样自然开始，人物在过程中怎样回应，最后停在什么具体变化或感受上。允许同一事件内的时间流动，不必压成一张静止画，也不能扩成第二件事。让读者既看见人物怎样和身边的小物件相处，也听见他们自然说话，或从一位人物的视角感到这一刻；不强求物理结果。
2. 只能让正式事件 residentIds 列出的居民出场。不能加入无名顾客、路人、店员、旁观者或其对话；也不新增地点、物品来源、过去经历、未来安排或另一件事。全文只发生在相关地点。人物的性别未明确时使用姓名，不猜代词。${thought ? `请在正文中原样保留一次“${thought}”这句内心活动，写清牵挂的具体缘由。其他地方省去缺席者的称呼，不用代词或“那位”代替，不得让缺席者出场、回应或知情。` : ''}
3. 如果 summary 有带引号的原话，日报要保留这句话及说话者，不要概括成“说了几句”；对方有回答时也写出来。若 summary 只概述交流，可在不增加新事实的前提下写一两句符合人物和情境的短话，让相处有来有往。独处时可贴近一个人物的即时念头或感受，不需每篇都自言自语，也不要擅自解释另一人的内心。对话要日常、具体、各人有自己的语气；“克制”不是全员失语，不要格言、说教、无来由的深情告白，也不要每句台词都总结主题。有意无声的片刻仍可安静。
4. 用两到三个彼此相连的准确细节支撑这段经历，而非罗列镜头。允许有用途的摆放、未用完的小物件、轻微的触感或环境声音；但人的声音不能总被环境声音取代。不要写制作教程，也不要用风、光、香气等氛围词填充篇幅。
5. 正文通常写 180-360 个汉字，以事件所需长度为准。写到这一刻自然结束就停，不总结升华，也不为凑字数追加任务。

输出 Markdown，第一行必须是今日正式事件的原始二级标题：## ${event.title}。不要自行改写标题，也不要生成日报总标题、日期或天气页头；程序会统一添加。正文可以自然提及天气，但不要再用日期和天气复述页头。`
}
