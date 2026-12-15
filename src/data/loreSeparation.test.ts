import assert from 'node:assert/strict'
import test from 'node:test'
import path from 'node:path'
import { loadLore } from './loadLore.ts'
import { projectRoot } from '../utils/path.ts'

test('stable lore excludes dynamic residents, places, and workflow rules', async () => {
  const lore = await loadLore(path.join(projectRoot, 'seeds/pinecone-starter-v1/lore/world.md'))

  for (const dynamicId of ['momo', 'lina', 'otto', 'zhenzhen', 'riverside', 'bakery', 'windbell_square', 'shaded_path']) {
    assert.doesNotMatch(lore, new RegExp(dynamicId))
  }
  assert.doesNotMatch(lore, /每天只记录一件小事/)
  assert.doesNotMatch(lore, /先检查居民计划/)
  assert.doesNotMatch(lore, /db\/world\.json/)
  assert.match(lore, /稳定世界观/)
})
