import path from 'node:path'

export const CONTENT_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export type WorldPaths = {
  dataRoot: string
  worldId: string
  root: string
  manifest: string
  lore: string
  state: string
  reports: string
  dailyIllustrations: string
  snapshots: string
  runs: string
  assets: string
}

export function validateContentId(value: string, label: string): string {
  if (!CONTENT_ID_PATTERN.test(value)) {
    throw new Error(`${label} must contain lowercase letters, numbers, and single hyphens only`)
  }
  return value
}

export function resolveDataRoot(configured?: string): string {
  const value = configured ?? process.env.PINECONE_DATA_ROOT
  if (!value?.trim()) {
    throw new Error('A data root is required. Pass --data-root or set PINECONE_DATA_ROOT.')
  }
  return path.resolve(value)
}

export function resolveWorldPaths(dataRootInput: string, worldIdInput: string): WorldPaths {
  const dataRoot = path.resolve(dataRootInput)
  const worldId = validateContentId(worldIdInput, 'world ID')
  const root = path.join(dataRoot, 'worlds', worldId)
  return {
    dataRoot,
    worldId,
    root,
    manifest: path.join(root, 'manifest.json'),
    lore: path.join(root, 'lore', 'world.md'),
    state: path.join(root, 'state', 'world.json'),
    reports: path.join(root, 'reports'),
    dailyIllustrations: path.join(root, 'daily-illustrations'),
    snapshots: path.join(root, 'snapshots'),
    runs: path.join(root, 'runs'),
    assets: path.join(root, 'assets', 'illustration'),
  }
}

export function resolveSeedRoot(seedsRoot: string, seedIdInput: string): string {
  const seedId = validateContentId(seedIdInput, 'seed ID')
  return path.join(path.resolve(seedsRoot), seedId)
}
