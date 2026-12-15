import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { voiceMetrics } from '../src/analysis/voiceMetrics.ts'
import { parseOptions, worldPathsFromOptions } from '../src/cli/options.ts'
import { dayFileName } from '../src/utils/format.ts'
import { loadWorldBundle } from '../src/world/loadWorldBundle.ts'

const paths = worldPathsFromOptions(parseOptions(process.argv.slice(2)))
const { world } = await loadWorldBundle(paths)
const reports = new Map<number, string>()
for (const event of world.history) {
  reports.set(event.day, await readFile(path.join(paths.reports, dayFileName(event.day, 'md')), 'utf8'))
}
const days = voiceMetrics(world.history, reports)
const pairDays = days.filter((day) => day.type === 'pair')
const withEventQuote = days.filter((day) => day.eventQuotes > 0).length
const withReportQuote = days.filter((day) => day.reportQuotes > 0).length
const pairWithReportQuote = pairDays.filter((day) => day.reportQuotes > 0).length

console.log(`人物声音筛查（${days.length} 天；引号片段不一定是对话，仍需人工阅读）`)
console.log(`带引号的正式事件摘要：${withEventQuote}/${days.length}`)
console.log(`带引号的日报：${withReportQuote}/${days.length}`)
console.log(`带引号的双人日报：${pairWithReportQuote}/${pairDays.length}`)
for (const day of days) {
  console.log(`第 ${day.day} 天｜${day.type}｜事件引号 ${day.eventQuotes}｜日报引号 ${day.reportQuotes}`)
}
