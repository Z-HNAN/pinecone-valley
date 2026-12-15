import { randomUUID } from 'node:crypto'
import { mkdir, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { WorldState } from '../types/world.ts'
import { dayFileName } from '../utils/format.ts'
import type { WorldPaths } from '../world/paths.ts'

async function writeJson(filePath: string, world: WorldState): Promise<void> {
  await atomicWrite(filePath, `${JSON.stringify(world, null, 2)}\n`)
}

async function atomicWrite(filePath: string, contents: string): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true })
  const temporaryPath = `${filePath}.tmp-${randomUUID()}`
  try {
    await writeFile(temporaryPath, contents, { encoding: 'utf8', flag: 'wx' })
    await rename(temporaryPath, filePath)
  } finally {
    await rm(temporaryPath, { force: true })
  }
}

export async function saveWorld(paths: WorldPaths, world: WorldState): Promise<void> {
  await writeJson(paths.state, world)
}

export async function saveSnapshot(paths: WorldPaths, world: WorldState): Promise<string> {
  const directory = paths.snapshots
  const fileName = dayFileName(world.day, 'json')
  await mkdir(directory, { recursive: true })
  await writeJson(path.join(directory, fileName), world)
  return path.join('snapshots', fileName)
}

export async function saveReport(paths: WorldPaths, day: number, report: string): Promise<string> {
  const directory = paths.reports
  const fileName = dayFileName(day, 'md')
  await mkdir(directory, { recursive: true })
  await atomicWrite(path.join(directory, fileName), `${report.trim()}\n`)
  return path.join('reports', fileName)
}
