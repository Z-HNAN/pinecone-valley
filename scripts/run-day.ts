import { runDay } from '../src/runner/runDay.ts'
import { getLLMRuntimeInfo } from '../src/llm/callLLM.ts'
import { logger } from '../src/utils/logger.ts'
import { parseOptions, worldPathsFromOptions } from '../src/cli/options.ts'

try {
  const paths = worldPathsFromOptions(parseOptions(process.argv.slice(2)))
  const llm = getLLMRuntimeInfo()
  logger.info('run-day', 'LLM runtime', llm)

  const result = await runDay({ paths })

  logger.info('run-day', `${paths.worldId} 第 ${result.world.day} 天运行完成`, {
    date: result.today.dateLabel,
    weather: result.world.weather,
    event: {
      title: result.event.title,
      summary: result.event.summary,
    },
    saved: result.saved,
  })
} catch (error) {
  logger.error('run-day', '松果谷今日运行失败', error)
  process.exitCode = 1
}
