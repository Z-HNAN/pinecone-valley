import path from 'node:path'
import { parseOptions, stringOption } from '../src/cli/options.ts'
import { initializeWorld } from '../src/world/initWorld.ts'
import { resolveDataRoot } from '../src/world/paths.ts'
import { projectRoot } from '../src/utils/path.ts'

try {
  const options = parseOptions(process.argv.slice(2))
  const seedId = stringOption(options, 'seed', true)!
  const worldId = stringOption(options, 'world', true)!
  const dataRoot = resolveDataRoot(stringOption(options, 'data-root'))
  const result = await initializeWorld({
    dataRoot,
    seedsRoot: path.join(projectRoot, 'seeds'),
    seedId,
    worldId,
    worldName: stringOption(options, 'name'),
  })
  console.log(`世界已初始化：${result.manifest.name} (${result.manifest.worldId})`)
  console.log(`位置：${result.paths.root}`)
  if (result.manifest.seedStatus === 'provisional') {
    console.log('提示：该世界来自 provisional Seed，不代表已确认的正式开镇设定。')
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
