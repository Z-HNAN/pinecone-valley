import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { saveReport, saveSnapshot, saveWorld } from '../data/saveWorld.ts'
import type { WorldState } from '../types/world.ts'
import { dayFileName } from '../utils/format.ts'
import type { WorldPaths } from '../world/paths.ts'
import { validateWorldState } from '../world/validation.ts'

type PendingDay = {
  baseDay: number
  baseDigest: string
  world: WorldState
  report: string
}

function digest(world: WorldState): string {
  return createHash('sha256').update(JSON.stringify(world)).digest('hex')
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

function pendingPath(paths: WorldPaths): string {
  return path.join(paths.runs, 'pending-day.json')
}

export async function withWorldDayLock<T>(paths: WorldPaths, action: () => Promise<T>): Promise<T> {
  await mkdir(paths.runs, { recursive: true })
  const lockPath = path.join(paths.runs, '.day-lock')
  try {
    await mkdir(lockPath)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error(`World is locked for daily advancement: ${lockPath}. Check for a running process before removing a stale lock.`)
    }
    throw error
  }
  try {
    return await action()
  } finally {
    await rmdir(lockPath)
  }
}

async function replay(paths: WorldPaths, pending: PendingDay): Promise<void> {
  const current = validateWorldState(JSON.parse(await readFile(paths.state, 'utf8')))
  if (current.day === pending.baseDay) {
    if (digest(current) !== pending.baseDigest) {
      throw new Error('Pending day base state has changed; manual recovery is required')
    }
  } else if (current.day !== pending.world.day || digest(current) !== digest(pending.world)) {
    throw new Error('Pending day conflicts with the current world state; manual recovery is required')
  }
  await saveReport(paths, pending.world.day, pending.report)
  await saveSnapshot(paths, pending.world)
  await saveWorld(paths, pending.world)
  await rm(pendingPath(paths))
}

export async function recoverPendingDay(paths: WorldPaths): Promise<number | null> {
  let raw: string
  try {
    raw = await readFile(pendingPath(paths), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
  const pending = JSON.parse(raw) as PendingDay
  validateWorldState(pending.world)
  if (!Number.isInteger(pending.baseDay) || pending.world.day !== pending.baseDay + 1
    || typeof pending.baseDigest !== 'string' || typeof pending.report !== 'string' || !pending.report.trim()) {
    throw new Error('Pending day journal is invalid; manual recovery is required')
  }
  await replay(paths, pending)
  return pending.world.day
}

export async function commitDay(paths: WorldPaths, base: WorldState, world: WorldState, report: string): Promise<{
  reportPath: string
  snapshotPath: string
}> {
  if (world.day !== base.day + 1) throw new Error('A daily commit must advance exactly one day')
  validateWorldState(world)
  const reportPath = path.join(paths.reports, dayFileName(world.day, 'md'))
  const snapshotPath = path.join(paths.snapshots, dayFileName(world.day, 'json'))
  if (await exists(pendingPath(paths)) || await exists(reportPath) || await exists(snapshotPath)) {
    throw new Error(`Day ${world.day} already has output or a pending journal; refusing to overwrite it`)
  }

  const pending: PendingDay = { baseDay: base.day, baseDigest: digest(base), world, report }
  const temporaryPath = path.join(paths.runs, `.pending-day-${randomUUID()}.tmp`)
  try {
    await writeFile(temporaryPath, `${JSON.stringify(pending, null, 2)}\n`, { flag: 'wx' })
    await rename(temporaryPath, pendingPath(paths))
  } finally {
    await rm(temporaryPath, { force: true })
  }
  await replay(paths, pending)
  return {
    reportPath: path.join('reports', dayFileName(world.day, 'md')),
    snapshotPath: path.join('snapshots', dayFileName(world.day, 'json')),
  }
}
