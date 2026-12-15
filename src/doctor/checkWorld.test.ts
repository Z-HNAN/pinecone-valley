import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { initializeAutomation } from '../automation/worldAutomation.ts'
import { projectRoot } from '../utils/path.ts'
import { initializeWorld } from '../world/initWorld.ts'
import { checkWorld } from './checkWorld.ts'

test('doctor reports missing visual assets without changing the World', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-doctor-'))
  try {
    const { paths } = await initializeWorld({
      dataRoot, seedsRoot: path.join(projectRoot, 'seeds'), seedId: 'pinecone-starter-v1', worldId: 'doctor-test',
    })
    await initializeAutomation(paths)
    const clean = await checkWorld(paths)
    assert.equal(clean.some((finding) => finding.level === 'error'), false)
    await rm(path.join(paths.assets, 'locations', 'bakery', 'profile.md'))
    await rm(path.join(paths.assets, 'characters', 'momo', 'ref.png'))
    const missing = await checkWorld(paths)
    assert.match(missing.map((finding) => finding.message).join('\n'), /locations\/bakery\/profile\.md/)
    assert.match(missing.map((finding) => finding.message).join('\n'), /characters\/momo\/ref\.png/)
  } finally {
    await rm(dataRoot, { recursive: true, force: true })
  }
})
