import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { projectRoot } from '../utils/path.ts'
import { initializeWorld } from './initWorld.ts'
import { loadWorldBundle } from './loadWorldBundle.ts'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

test('initializeWorld copies a self-contained seed and isolates multiple worlds', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-world-init-'))
  const seedsRoot = path.join(projectRoot, 'seeds')
  try {
    const first = await initializeWorld({
      dataRoot,
      seedsRoot,
      seedId: 'pinecone-starter-v1',
      worldId: 'first-town',
      now: () => new Date('2026-01-01T00:00:00.000Z'),
    })
    const second = await initializeWorld({
      dataRoot,
      seedsRoot,
      seedId: 'pinecone-starter-v1',
      worldId: 'second-town',
      now: () => new Date('2026-01-01T00:00:00.000Z'),
    })

    const [firstBundle, secondBundle] = await Promise.all([
      loadWorldBundle(first.paths),
      loadWorldBundle(second.paths),
    ])
    assert.equal(firstBundle.world.residents.length, 3)
    assert.equal(firstBundle.world.places.length, 3)
    assert.equal(firstBundle.world.day, 0)
    assert.equal(firstBundle.manifest.seedStatus, 'provisional')
    assert.match(firstBundle.manifest.seedDigest, /^[a-f0-9]{64}$/)
    assert.match(firstBundle.lore, /松果谷稳定世界观/)
    await readFile(path.join(first.paths.assets, 'characters', 'momo', 'ref.png'))
    assert.equal((await execFileAsync('git', ['-C', first.paths.root, 'rev-parse', '--show-toplevel'])).stdout.trim(), first.paths.root)
    assert.equal((await execFileAsync('git', ['-C', second.paths.root, 'rev-list', '--count', 'HEAD'])).stdout.trim(), '1')
    assert.equal((await execFileAsync('git', ['-C', first.paths.root, 'status', '--porcelain'])).stdout, '')

    const changed = structuredClone(firstBundle.world)
    changed.weather = '测试天气'
    await writeFile(first.paths.state, `${JSON.stringify(changed, null, 2)}\n`, 'utf8')
    assert.equal((await loadWorldBundle(second.paths)).world.weather, secondBundle.world.weather)

    await assert.rejects(
      initializeWorld({ dataRoot, seedsRoot, seedId: 'pinecone-starter-v1', worldId: 'first-town' }),
      /World already exists/,
    )
  } finally {
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('initializeWorld rejects unsafe IDs before writing outside the data root', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-world-init-'))
  try {
    await assert.rejects(
      initializeWorld({
        dataRoot,
        seedsRoot: path.join(projectRoot, 'seeds'),
        seedId: 'pinecone-starter-v1',
        worldId: '../outside',
      }),
      /world ID/,
    )
  } finally {
    await rm(dataRoot, { recursive: true, force: true })
  }
})
