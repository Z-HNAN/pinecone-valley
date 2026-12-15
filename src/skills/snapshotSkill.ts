import { saveSnapshot } from '../data/saveWorld.ts'
import type { WorldState } from '../types/world.ts'
import type { WorldPaths } from '../world/paths.ts'

export async function snapshotSkill(paths: WorldPaths, world: WorldState): Promise<string> {
  return saveSnapshot(paths, world)
}
