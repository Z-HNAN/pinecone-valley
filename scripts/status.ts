import { parseOptions, worldPathsFromOptions } from '../src/cli/options.ts'
import { loadWorldBundle } from '../src/world/loadWorldBundle.ts'
import { getWorldGitStatus } from '../src/world/worldGit.ts'

try {
  const options = parseOptions(process.argv.slice(2))
  const bundle = await loadWorldBundle(worldPathsFromOptions(options))
  const git = await getWorldGitStatus(bundle.paths.root)
  const status = {
    worldId: bundle.manifest.worldId,
    name: bundle.manifest.name,
    seed: `${bundle.manifest.seedId}@${bundle.manifest.seedVersion}`,
    seedStatus: bundle.manifest.seedStatus,
    schemaVersion: bundle.world.schemaVersion,
    day: bundle.world.day,
    residents: bundle.world.residents.length,
    places: bundle.world.places.length,
    historyEvents: bundle.world.history.length,
    note: bundle.world.note,
    git,
  }
  if (options.json === true) console.log(JSON.stringify(status, null, 2))
  else {
    console.log(`${status.name} (${status.worldId})`)
    console.log(`Seed: ${status.seed} [${status.seedStatus}]`)
    console.log(`第 ${status.day} 天｜居民 ${status.residents}｜地点 ${status.places}｜历史 ${status.historyEvents}`)
    console.log(`Note: ${status.note ? status.note.title : '无'}`)
    console.log(`Git: ${git.initialized ? `${git.head} · ${git.dirty ? '有待审阅改动' : '干净'}` : '未初始化'}`)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
