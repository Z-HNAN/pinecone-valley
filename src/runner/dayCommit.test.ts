import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { loadWorld } from '../data/loadWorld.ts'
import type { WorldState } from '../types/world.ts'
import { projectRoot } from '../utils/path.ts'
import { initializeWorld } from '../world/initWorld.ts'
import { commitDay, recoverPendingDay, withWorldDayLock } from './dayCommit.ts'

function nextWorld(base: WorldState): WorldState {
  const resident = base.residents[0]!
  const place = base.places[0]!
  return {
    ...base,
    day: 1,
    dayOfSeason: 1,
    history: [{
      day: 1,
      year: 1,
      season: 'spring',
      dayOfSeason: 1,
      weather: base.weather,
      type: 'solo',
      title: '试验日',
      summary: `${resident.name}在${place.name}散步。`,
      residentIds: [resident.id],
      placeIds: [place.id],
    }],
  }
}

test('interrupted day commit can be replayed without generating another day', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-commit-'))
  try {
    const { paths } = await initializeWorld({
      dataRoot,
      seedsRoot: path.join(projectRoot, 'seeds'),
      seedId: 'pinecone-starter-v1',
      worldId: 'recovery-test',
    })
    const base = await loadWorld(paths.state)
    const next = nextWorld(base)
    const snapshotPath = path.join(paths.snapshots, 'day-001.json')
    await writeFile(path.join(paths.runs, 'pending-day.json'), JSON.stringify({
      baseDay: 0,
      baseDigest: createHash('sha256').update(JSON.stringify(base)).digest('hex'),
      world: next,
      report: '测试日报',
    }))
    await writeFile(path.join(paths.reports, 'day-001.md'), '测试日报\n')
    assert.equal((await loadWorld(paths.state)).day, 0)
    await access(path.join(paths.runs, 'pending-day.json'))

    assert.equal(await recoverPendingDay(paths), 1)
    assert.equal(await recoverPendingDay(paths), null)
    assert.deepEqual(await loadWorld(paths.state), next)
    assert.equal(await readFile(path.join(paths.reports, 'day-001.md'), 'utf8'), '测试日报\n')
    assert.deepEqual(JSON.parse(await readFile(snapshotPath, 'utf8')), next)
    await assert.rejects(commitDay(paths, base, next, '另一个日报'), /already has output/)
  } finally {
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('one world cannot advance concurrently', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-lock-'))
  try {
    const { paths } = await initializeWorld({
      dataRoot,
      seedsRoot: path.join(projectRoot, 'seeds'),
      seedId: 'pinecone-starter-v1',
      worldId: 'lock-test',
    })
    await withWorldDayLock(paths, async () => {
      await assert.rejects(withWorldDayLock(paths, async () => undefined), /World is locked/)
    })
    await withWorldDayLock(paths, async () => undefined)
  } finally {
    await rm(dataRoot, { recursive: true, force: true })
  }
})
