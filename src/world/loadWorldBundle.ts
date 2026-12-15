import { loadLore } from '../data/loadLore.ts'
import { loadWorld } from '../data/loadWorld.ts'
import type { WorldManifest, WorldState } from '../types/world.ts'
import { readJson } from './files.ts'
import type { WorldPaths } from './paths.ts'
import { validateWorldManifest } from './validation.ts'

export type WorldBundle = {
  paths: WorldPaths
  manifest: WorldManifest
  world: WorldState
  lore: string
}

export async function loadWorldBundle(paths: WorldPaths): Promise<WorldBundle> {
  const [manifestValue, world, lore] = await Promise.all([
    readJson(paths.manifest, 'World manifest'),
    loadWorld(paths.state),
    loadLore(paths.lore),
  ])
  return {
    paths,
    manifest: validateWorldManifest(manifestValue, paths.worldId),
    world,
    lore,
  }
}
