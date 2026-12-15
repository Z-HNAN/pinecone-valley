import { saveDailyIllustrationBrief } from '../src/art/saveDailyIllustrationBrief.ts'
import { parseOptions, stringOption, worldPathsFromOptions } from '../src/cli/options.ts'
import { loadWorldBundle } from '../src/world/loadWorldBundle.ts'

try {
  const options = parseOptions(process.argv.slice(2))
  const paths = worldPathsFromOptions(options)
  const { world } = await loadWorldBundle(paths)
  const requestedDay = stringOption(options, 'day')
  const day = requestedDay === undefined ? world.day : Number(requestedDay)
  if (!Number.isInteger(day) || day < 1 || day > world.day) {
    throw new Error(`--day must be between 1 and the current World day (${world.day})`)
  }
  const result = await saveDailyIllustrationBrief(paths, day)
  console.log(`${result.created ? '已生成' : '已存在'}：${result.path}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
