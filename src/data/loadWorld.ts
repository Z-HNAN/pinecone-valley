import { readFile } from 'node:fs/promises'
import type { WorldState } from '../types/world.ts'
import { validateWorldState } from '../world/validation.ts'

export async function loadWorld(worldPath: string): Promise<WorldState> {
  const contents = await readFile(worldPath, 'utf8')
  try {
    return validateWorldState(JSON.parse(contents))
  } catch (error) {
    throw new Error(`Invalid world state: ${worldPath}`, { cause: error })
  }
}
