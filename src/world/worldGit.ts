import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFile, realpath, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { WorldState } from '../types/world.ts'
import { dayFileName } from '../utils/format.ts'
import { loadWorld } from '../data/loadWorld.ts'
import { loadWorldBundle } from './loadWorldBundle.ts'
import type { WorldPaths } from './paths.ts'

const execFileAsync = promisify(execFile)
const gitIgnore = ['runs/.day-lock/', 'runs/.automation-lock/', 'runs/pending-day.json', 'runs/.pending-day-*.tmp', '*.tmp-*']
const automatedIdentity = [
  '-c', 'user.name=Pinecone Workflow',
  '-c', 'user.email=workflow@pinecone.local',
  '-c', 'commit.gpgsign=false',
  '-c', 'core.hooksPath=/dev/null',
]

async function git(root: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await execFileAsync('git', ['-C', root, ...args], { maxBuffer: 10 * 1024 * 1024 })
    return stdout.trim()
  } catch (error) {
    const detail = (error as { stderr?: string }).stderr?.trim()
    throw new Error(`World Git command failed: git ${args.join(' ')}${detail ? `: ${detail}` : ''}`, { cause: error })
  }
}

async function hasOwnGitDirectory(root: string): Promise<boolean> {
  try {
    return (await stat(path.join(root, '.git'))).isDirectory()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

async function ensureWorldIgnore(root: string): Promise<void> {
  const file = path.join(root, '.gitignore')
  let contents = ''
  try {
    contents = await readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const existing = new Set(contents.split(/\r?\n/))
  const missing = gitIgnore.filter((line) => !existing.has(line))
  if (missing.length > 0) {
    await writeFile(file, `${contents}${contents && !contents.endsWith('\n') ? '\n' : ''}${missing.join('\n')}\n`, 'utf8')
  }
}

export async function assertOwnWorldGit(root: string): Promise<void> {
  if (!await hasOwnGitDirectory(root)) {
    throw new Error(`World has no independent Git repository: ${root}. Run world:git-init before advancing.`)
  }
  const topLevel = await git(root, ['rev-parse', '--show-toplevel'])
  if (await realpath(topLevel) !== await realpath(root)) {
    throw new Error(`World Git repository root does not match World directory: ${root}`)
  }
}

export async function getWorldGitStatus(root: string): Promise<{ initialized: boolean; head?: string; dirty?: boolean }> {
  if (!await hasOwnGitDirectory(root)) return { initialized: false }
  await assertOwnWorldGit(root)
  const [head, changes] = await Promise.all([
    git(root, ['rev-parse', '--short', 'HEAD']),
    git(root, ['status', '--porcelain=v1', '--untracked-files=all']),
  ])
  return { initialized: true, head, dirty: Boolean(changes) }
}

async function gitCommitAll(root: string, message: string): Promise<void> {
  await git(root, ['add', '-A'])
  await git(root, [...automatedIdentity, 'commit', '-m', message])
}

export async function initializeWorldGit(root: string, message: string): Promise<void> {
  if (await hasOwnGitDirectory(root)) throw new Error(`World already has its own Git repository: ${root}`)
  await ensureWorldIgnore(root)
  await git(root, ['init', '-b', 'main'])
  await assertOwnWorldGit(root)
  await gitCommitAll(root, message)
}

export async function validateWorldCheckpoint(paths: WorldPaths, world: WorldState): Promise<void> {
  if (world.day === 0) return
  const snapshot = await loadWorld(path.join(paths.snapshots, dayFileName(world.day, 'json')))
  if (JSON.stringify(snapshot) !== JSON.stringify(world)) {
    throw new Error(`World day ${world.day} does not match its latest snapshot; refusing to checkpoint`)
  }
  const report = await readFile(path.join(paths.reports, dayFileName(world.day, 'md')), 'utf8')
  if (!report.trim()) throw new Error(`World day ${world.day} has an empty report; refusing to checkpoint`)
}

export async function adoptExistingWorldGit(paths: WorldPaths): Promise<void> {
  try {
    await stat(path.join(paths.runs, 'pending-day.json'))
    throw new Error('World has a pending day journal; recover it before initializing Git')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const { world } = await loadWorldBundle(paths)
  await validateWorldCheckpoint(paths, world)
  await initializeWorldGit(paths.root, `Adopt existing world at day ${world.day}`)
}

export async function checkpointBeforeAdvance(paths: WorldPaths, world: WorldState): Promise<boolean> {
  await assertOwnWorldGit(paths.root)
  await validateWorldCheckpoint(paths, world)
  const nextDay = world.day + 1
  if (await exists(path.join(paths.reports, dayFileName(nextDay, 'md')))
    || await exists(path.join(paths.snapshots, dayFileName(nextDay, 'json')))) {
    throw new Error(`World has output for day ${nextDay} while its state is still day ${world.day}; refusing to checkpoint or advance`)
  }
  const dirty = await git(paths.root, ['status', '--porcelain=v1', '--untracked-files=all'])
  if (!dirty) return false
  await gitCommitAll(paths.root, `Checkpoint world at day ${world.day} before advancing`)
  if (await git(paths.root, ['status', '--porcelain=v1', '--untracked-files=all'])) {
    throw new Error('World changed while creating its Git checkpoint; refusing to advance')
  }
  return true
}
