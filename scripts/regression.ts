import { access, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { loadWorld } from '../src/data/loadWorld.ts'
import { runDay } from '../src/runner/runDay.ts'
import { projectRoot } from '../src/utils/path.ts'
import { initializeWorld } from '../src/world/initWorld.ts'

process.env.LLM_MODE = 'mock'

const DAYS_TO_RUN = 10
const temporaryRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-regression-'))

try {
  const { paths } = await initializeWorld({
    dataRoot: temporaryRoot,
    seedsRoot: path.join(projectRoot, 'seeds'),
    seedId: 'pinecone-starter-v1',
    worldId: 'regression-town',
    now: () => new Date('2026-01-01T00:00:00.000Z'),
  })

  for (let index = 1; index <= DAYS_TO_RUN; index += 1) {
    const result = await runDay({ paths, random: () => 0.5 })
    if (result.world.day !== index || result.world.history.length !== index) {
      throw new Error(`Regression day ${index} produced inconsistent state`)
    }
    await Promise.all([
      access(path.join(paths.root, result.saved.reportPath)),
      access(path.join(paths.root, result.saved.snapshotPath)),
    ])
  }

  const persisted = await loadWorld(paths.state)
  if (persisted.day !== DAYS_TO_RUN || persisted.history.length !== DAYS_TO_RUN) {
    throw new Error('Regression persisted world is inconsistent')
  }
  console.log(`隔离 mock 回归通过：${DAYS_TO_RUN} 天，未写入任何正式世界。`)
} finally {
  await rm(temporaryRoot, { recursive: true, force: true })
}
