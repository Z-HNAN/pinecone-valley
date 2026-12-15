import { parseOptions, stringOption, worldPathsFromOptions } from '../src/cli/options.ts'
import { tickWorld } from '../src/automation/worldAutomation.ts'

try {
  const options = parseOptions(process.argv.slice(2))
  const paths = worldPathsFromOptions(options)
  const everyHours = Number(stringOption(options, 'every-hours', true))
  const noteAfterDays = Number(stringOption(options, 'note-after-days', true))
  const stopAfterDays = options['max-days'] === undefined ? undefined : Number(stringOption(options, 'max-days'))
  if (options.force !== undefined && options.force !== true) throw new Error('--force does not accept a value')
  const result = await tickWorld({ paths, everyHours, noteAfterDays, stopAfterDays, force: options.force === true })
  if (result.outcome === 'not_due') console.log(`第 ${result.day} 天；下次最早运行：${result.nextDueAt}`)
  else if (result.outcome === 'waiting_note') console.log(`第 ${result.day} 天；等待 Note 决策。运行 ./note.sh 查看候选。`)
  else if (result.outcome === 'completed') console.log(`第 ${result.day} 天；已达到世界日上限，停止推进。`)
  else console.log(`第 ${result.day} 天已完成。`)
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
