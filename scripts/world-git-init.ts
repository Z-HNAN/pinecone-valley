import { parseOptions, worldPathsFromOptions } from '../src/cli/options.ts'
import { adoptExistingWorldGit } from '../src/world/worldGit.ts'
import { withWorldDayLock } from '../src/runner/dayCommit.ts'

try {
  const paths = worldPathsFromOptions(parseOptions(process.argv.slice(2)))
  await withWorldDayLock(paths, () => adoptExistingWorldGit(paths))
  console.log(`已为现有 World 创建独立 Git 仓库并提交当前检查点：${paths.root}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
