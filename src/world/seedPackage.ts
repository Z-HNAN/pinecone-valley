import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { WorldState } from '../types/world.ts'

async function listSeedFiles(root: string, relative = ''): Promise<string[]> {
  const entries = await readdir(path.join(root, relative), { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    const file = path.posix.join(relative, entry.name)
    if (entry.isDirectory()) files.push(...await listSeedFiles(root, file))
    else if (entry.isFile()) files.push(file)
    else throw new Error(`Seed contains an unsupported filesystem entry: ${file}`)
  }
  return files.sort()
}

export async function validateSeedPackage(root: string, world: WorldState): Promise<string> {
  const actual = await listSeedFiles(root)
  const expected = [
    'manifest.json',
    'lore/world.md',
    'state/world.json',
    'assets/illustration/style.md',
    ...world.residents.flatMap(({ id }) => [
      `assets/illustration/characters/${id}/profile.md`,
      `assets/illustration/characters/${id}/ref.png`,
    ]),
    ...world.places.map(({ id }) => `assets/illustration/locations/${id}/profile.md`),
  ].sort()
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`Seed package files do not match its initial residents and places. Expected ${expected.join(', ')}; found ${actual.join(', ')}`)
  }
  const hash = createHash('sha256')
  for (const file of actual) {
    const contents = await readFile(path.join(root, file))
    hash.update(`${file}\0${contents.length}\0`)
    hash.update(contents)
  }
  return hash.digest('hex')
}
