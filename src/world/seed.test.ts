import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { projectRoot } from '../utils/path.ts'
import { validateSeedManifest, validateWorldState } from './validation.ts'
import { validateSeedPackage } from './seedPackage.ts'

const seedRoot = path.join(projectRoot, 'seeds', 'pinecone-starter-v1')

test('provisional starter seed contains exactly the earliest three residents and places', async () => {
  const manifest = validateSeedManifest(JSON.parse(await readFile(path.join(seedRoot, 'manifest.json'), 'utf8')))
  const world = validateWorldState(JSON.parse(await readFile(path.join(seedRoot, 'state', 'world.json'), 'utf8')))

  assert.equal(manifest.status, 'provisional')
  assert.equal(world.day, 0)
  assert.deepEqual(world.residents.map(({ id }) => id), ['momo', 'lina', 'otto'])
  assert.deepEqual(world.places.map(({ id }) => id), ['riverside', 'bakery', 'windbell_square'])
  assert.deepEqual(world.relationships, [])
  assert.deepEqual(world.history, [])
  assert.equal(world.note, null)
})

test('starter seed owns lore and only the selected illustration assets', async () => {
  const assets = path.join(seedRoot, 'assets', 'illustration')
  const characters = (await readdir(path.join(assets, 'characters'))).sort()
  const locations = (await readdir(path.join(assets, 'locations'))).sort()
  assert.deepEqual(characters, ['lina', 'momo', 'otto'])
  assert.deepEqual(locations, ['bakery', 'riverside', 'windbell_square'])
  await Promise.all(characters.flatMap((id) => [
    readFile(path.join(assets, 'characters', id, 'profile.md'), 'utf8'),
    readFile(path.join(assets, 'characters', id, 'ref.png')),
  ]))
  assert.match(await readFile(path.join(seedRoot, 'lore', 'world.md'), 'utf8'), /长期叙事边界/)
  assert.match(await readFile(path.join(assets, 'style.md'), 'utf8'), /温暖童话绘本风/)
})

test('V3 experiment seed stays provisional and has complete visual references', async () => {
  const root = path.join(projectRoot, 'seeds', 'pinecone-starter-v2')
  const manifest = validateSeedManifest(JSON.parse(await readFile(path.join(root, 'manifest.json'), 'utf8')))
  const world = validateWorldState(JSON.parse(await readFile(path.join(root, 'state', 'world.json'), 'utf8')))
  assert.equal(manifest.seedId, 'pinecone-starter-v2')
  assert.equal(manifest.seedVersion, 2)
  assert.equal(manifest.status, 'provisional')
  assert.equal(world.day, 0)
  assert.deepEqual(world.residents.map(({ id }) => id), ['momo', 'lina', 'otto'])
  assert.deepEqual(world.places.map(({ id }) => id), ['riverside', 'bakery', 'windbell_square'])
  assert.match(await validateSeedPackage(root, world), /^[a-f0-9]{64}$/)
})
