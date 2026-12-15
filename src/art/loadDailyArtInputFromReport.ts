import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { WorldState } from '../types/world.ts'
import type { ArtSubjectRef, DailyArtInput } from './buildDailyArtPrompt.ts'

const REPORT_FILE_PATTERN = /^day-(\d+)\.md$/

function reportDay(filePath: string): number {
  const match = path.basename(filePath).match(REPORT_FILE_PATTERN)
  const day = Number(match?.[1])
  if (!Number.isInteger(day) || day < 1) {
    throw new Error(`Report path must end with day-NNN.md: ${filePath}`)
  }
  return day
}

function todayDate(): string {
  return new Date().toISOString().slice(0, 10)
}

async function readText(filePath: string, missingMessage: string): Promise<string> {
  try {
    return await readFile(filePath, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(missingMessage)
    }
    throw error
  }
}

function resolveSubjects(
  ids: string[],
  subjects: { id: string; name: string }[],
  type: 'resident' | 'place',
  snapshotDisplayPath: string,
): ArtSubjectRef[] {
  const names = new Map(subjects.map((subject) => [subject.id, subject.name]))
  return ids.map((id) => {
    const name = names.get(id)
    if (!name) {
      throw new Error(`Unknown ${type} ID "${id}" in matching snapshot: ${snapshotDisplayPath}`)
    }
    return { id, name }
  })
}

export async function findLatestReportPath(
  worldRoot: string,
  reportsDir = 'reports',
): Promise<string> {
  const directory = path.resolve(worldRoot, reportsDir)
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`Reports directory not found: ${reportsDir}`)
    }
    throw error
  }

  const latest = entries
    .filter((entry) => entry.isFile() && REPORT_FILE_PATTERN.test(entry.name))
    .map((entry) => ({ name: entry.name, day: reportDay(entry.name) }))
    .sort((a, b) => b.day - a.day)[0]

  if (!latest) {
    throw new Error(`No day-NNN.md reports found in: ${reportsDir}`)
  }
  return path.join(directory, latest.name)
}

export async function loadDailyArtInputFromReport(
  reportPath: string,
  options: {
    worldRoot: string
    snapshotsDir?: string
    date?: string
  },
): Promise<DailyArtInput> {
  const resolvedReportPath = path.resolve(options.worldRoot, reportPath)
  const day = reportDay(resolvedReportPath)
  const reportDisplayPath = path.relative(options.worldRoot, resolvedReportPath).split(path.sep).join('/')
  const dailyReport = (await readText(
    resolvedReportPath,
    `Report file not found: ${reportDisplayPath}`,
  )).trim()
  if (!dailyReport) {
    throw new Error(`Report file is empty: ${reportDisplayPath}`)
  }

  const snapshotPath = path.resolve(
    options.worldRoot,
    options.snapshotsDir ?? 'snapshots',
    `day-${String(day).padStart(3, '0')}.json`,
  )
  const snapshotDisplayPath = path.relative(options.worldRoot, snapshotPath).split(path.sep).join('/')
  let snapshot: WorldState
  try {
    snapshot = JSON.parse(await readText(
      snapshotPath,
      `Matching snapshot not found: ${snapshotDisplayPath}`,
    )) as WorldState
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error(`Matching snapshot is not valid JSON: ${snapshotDisplayPath}`, { cause: error })
    }
    throw error
  }

  const event = snapshot.history?.at(-1)
  if (
    snapshot.day !== day
    || event?.day !== day
    || !Array.isArray(event.residentIds)
    || !Array.isArray(event.placeIds)
  ) {
    throw new Error(`Matching snapshot does not contain the day ${day} event: ${snapshotDisplayPath}`)
  }

  return {
    date: options.date ?? todayDate(),
    dailyReport,
    characters: resolveSubjects(event.residentIds, snapshot.residents, 'resident', snapshotDisplayPath),
    locations: resolveSubjects(event.placeIds, snapshot.places, 'place', snapshotDisplayPath),
  }
}
