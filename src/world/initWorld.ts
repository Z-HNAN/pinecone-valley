import { cp, mkdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { WorldManifest } from '../types/world.ts'
import { loadLore } from '../data/loadLore.ts'
import { loadWorld } from '../data/loadWorld.ts'
import { readJson } from './files.ts'
import { resolveSeedRoot, resolveWorldPaths, validateContentId, type WorldPaths } from './paths.ts'
import { validateSeedManifest } from './validation.ts'
import { validateSeedPackage } from './seedPackage.ts'
import { initializeWorldGit } from './worldGit.ts'

async function exists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

export async function initializeWorld(options: {
  dataRoot: string
  seedsRoot: string
  seedId: string
  worldId: string
  worldName?: string
  now?: () => Date
}): Promise<{ paths: WorldPaths; manifest: WorldManifest }> {
  const seedId = validateContentId(options.seedId, 'seed ID')
  const seedRoot = resolveSeedRoot(options.seedsRoot, seedId)
  const paths = resolveWorldPaths(options.dataRoot, options.worldId)
  if (await exists(paths.root)) throw new Error(`World already exists: ${paths.worldId}`)

  const seedManifest = validateSeedManifest(await readJson(path.join(seedRoot, 'manifest.json'), 'Seed manifest'))
  if (seedManifest.seedId !== seedId) throw new Error('Seed manifest ID does not match its directory')
  await loadLore(path.join(seedRoot, 'lore', 'world.md'))
  const seedWorld = await loadWorld(path.join(seedRoot, 'state', 'world.json'))
  if (seedWorld.day !== 0 || seedWorld.history.length !== 0 || seedWorld.note !== null) {
    throw new Error('A seed must start at day 0 with empty history and no note')
  }
  const seedDigest = await validateSeedPackage(seedRoot, seedWorld)

  const manifest: WorldManifest = {
    kind: 'world',
    formatVersion: 1,
    worldId: paths.worldId,
    name: options.worldName?.trim() || seedManifest.name,
    seedId: seedManifest.seedId,
    seedVersion: seedManifest.seedVersion,
    seedStatus: seedManifest.status,
    seedDigest,
    initializedAt: (options.now?.() ?? new Date()).toISOString(),
  }
  const stagingParent = path.join(paths.dataRoot, '.staging')
  const stagingRoot = path.join(stagingParent, `${paths.worldId}-${process.pid}-${Date.now()}`)

  await mkdir(stagingParent, { recursive: true })
  try {
    await cp(seedRoot, stagingRoot, { recursive: true, errorOnExist: true, force: false })
    await Promise.all(['reports', 'daily-illustrations', 'snapshots', 'runs', 'proposals', 'reviews', 'guidance']
      .map((directory) => mkdir(path.join(stagingRoot, directory), { recursive: true })))
    await writeFile(path.join(stagingRoot, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
    await initializeWorldGit(stagingRoot, `Initialize world ${paths.worldId} from ${seedId}@${seedManifest.seedVersion}`)
    await mkdir(path.dirname(paths.root), { recursive: true })
    await rename(stagingRoot, paths.root)
  } catch (error) {
    await rm(stagingRoot, { recursive: true, force: true })
    throw error
  }

  return { paths, manifest }
}
