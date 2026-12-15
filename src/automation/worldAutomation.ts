import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { loadWorld } from '../data/loadWorld.ts'
import { loadApprovedNote, loadNoteProposal, proposeNotes, regenerateNotes } from '../notes/noteProposal.ts'
import { approveNote } from '../notes/noteProposal.ts'
import type { NoteAssetOptions } from '../notes/noteAssets.ts'
import { recoverPendingDay, withWorldDayLock } from '../runner/dayCommit.ts'
import { runDay } from '../runner/runDay.ts'
import { dayFileName } from '../utils/format.ts'
import type { WorldPaths } from '../world/paths.ts'
import { validateWorldCheckpoint } from '../world/worldGit.ts'

export type AutomationState = {
  formatVersion: 1
  lastCompletedDay: number
  lastSuccessfulRunAt: string | null
  lastNoteResolvedDay: number
  status: 'running' | 'waiting_note' | 'completed'
  inFlight?: { baseDay: number; startedAt: string }
}

export type TickResult = {
  outcome: 'not_due' | 'advanced' | 'waiting_note' | 'completed'
  day: number
  nextDueAt?: string
}

const automationFile = 'automation.json'

function statePath(paths: WorldPaths): string {
  return path.join(paths.runs, automationFile)
}

function skippedPath(paths: WorldPaths, day: number): string {
  return path.join(paths.root, 'proposals', `skipped-${dayFileName(day, 'json')}`)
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

function parseState(value: unknown): AutomationState {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('World automation state is not an object')
  }
  const state = value as Record<string, unknown>
  if (state.formatVersion !== 1 || !Number.isInteger(state.lastCompletedDay)
    || (state.lastCompletedDay as number) < 0 || !Number.isInteger(state.lastNoteResolvedDay)
    || (state.lastNoteResolvedDay as number) < 0 || !['running', 'waiting_note', 'completed'].includes(String(state.status))) {
    throw new Error('World automation state is invalid')
  }
  if (state.lastSuccessfulRunAt !== null
    && (typeof state.lastSuccessfulRunAt !== 'string' || !Number.isFinite(Date.parse(state.lastSuccessfulRunAt)))) {
    throw new Error('World automation lastSuccessfulRunAt is invalid')
  }
  if (state.inFlight !== undefined) {
    const pending = state.inFlight as Record<string, unknown>
    if (typeof pending !== 'object' || pending === null || !Number.isInteger(pending.baseDay)
      || pending.baseDay !== state.lastCompletedDay || typeof pending.startedAt !== 'string'
      || !Number.isFinite(Date.parse(pending.startedAt))) {
      throw new Error('World automation inFlight is invalid')
    }
  }
  if ((state.lastNoteResolvedDay as number) > (state.lastCompletedDay as number)) {
    throw new Error('World automation Note checkpoint is ahead of the World')
  }
  return state as AutomationState
}

export async function loadAutomationState(paths: WorldPaths): Promise<AutomationState> {
  return parseState(JSON.parse(await readFile(statePath(paths), 'utf8')) as unknown)
}

async function saveAutomationState(paths: WorldPaths, state: AutomationState): Promise<void> {
  parseState(state)
  const filePath = statePath(paths)
  const temporaryPath = `${filePath}.tmp-${randomUUID()}`
  await mkdir(paths.runs, { recursive: true })
  try {
    await writeFile(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, { flag: 'wx' })
    await rename(temporaryPath, filePath)
  } finally {
    await rm(temporaryPath, { force: true })
  }
}

export async function initializeAutomation(paths: WorldPaths): Promise<void> {
  if (await exists(statePath(paths))) throw new Error('World automation is already initialized')
  const world = await loadWorld(paths.state)
  if (world.day !== 0) throw new Error('Deployed World automation must start at day 0')
  await saveAutomationState(paths, {
    formatVersion: 1,
    lastCompletedDay: 0,
    lastSuccessfulRunAt: null,
    lastNoteResolvedDay: 0,
    status: 'running',
  })
}

async function withAutomationLock<T>(paths: WorldPaths, action: () => Promise<T>): Promise<T> {
  await mkdir(paths.runs, { recursive: true })
  const lockPath = path.join(paths.runs, '.automation-lock')
  try {
    await mkdir(lockPath)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new Error(`World automation is locked: ${lockPath}. Verify the process is gone before removing a stale lock.`)
    }
    throw error
  }
  try {
    return await action()
  } finally {
    await rmdir(lockPath)
  }
}

async function reconcileInterruptedTick(paths: WorldPaths, state: AutomationState): Promise<AutomationState> {
  let world = await loadWorld(paths.state)
  if (state.inFlight) {
    if (world.day === state.inFlight.baseDay && await exists(path.join(paths.runs, 'pending-day.json'))) {
      await withWorldDayLock(paths, () => recoverPendingDay(paths))
      world = await loadWorld(paths.state)
    }
    if (world.day === state.inFlight.baseDay + 1) {
      await validateWorldCheckpoint(paths, world)
      state = {
        ...state,
        lastCompletedDay: world.day,
        lastSuccessfulRunAt: state.inFlight.startedAt,
        inFlight: undefined,
      }
      await saveAutomationState(paths, state)
    } else if (world.day === state.inFlight.baseDay) {
      state = { ...state, inFlight: undefined }
      await saveAutomationState(paths, state)
    } else {
      throw new Error('World day and interrupted automation run disagree; manual inspection is required')
    }
  }
  if (world.day !== state.lastCompletedDay) {
    throw new Error(`World day ${world.day} differs from automation day ${state.lastCompletedDay}; refusing to generate another day`)
  }
  return state
}

async function resolveWaitingDecision(paths: WorldPaths, state: AutomationState): Promise<AutomationState> {
  if (state.status !== 'waiting_note') return state
  const world = await loadWorld(paths.state)
  const approved = await loadApprovedNote(paths, world)
  const skipped = await exists(skippedPath(paths, world.day))
  if (approved && skipped) throw new Error('World has both an approved and skipped Note decision')
  if (!approved && !skipped) return state
  const next = { ...state, status: 'running' as const, lastNoteResolvedDay: world.day }
  await saveAutomationState(paths, next)
  return next
}

async function ensureNoteGate(
  paths: WorldPaths,
  state: AutomationState,
  noteAfterDays: number,
  propose: (paths: WorldPaths) => Promise<unknown>,
): Promise<AutomationState> {
  const world = await loadWorld(paths.state)
  // A failed proposal must not be retried by every scheduler heartbeat.
  // The World remains paused until a human or agent explicitly runs note.sh retry.
  if (state.status === 'waiting_note') return state
  if (world.day < state.lastNoteResolvedDay + noteAfterDays || world.note !== null) return state
  const waiting = { ...state, status: 'waiting_note' as const }
  await saveAutomationState(paths, waiting)
  if (await loadNoteProposal(paths) === null) await propose(paths)
  return waiting
}

export async function tickWorld(options: {
  paths: WorldPaths
  everyHours: number
  noteAfterDays: number
  stopAfterDays?: number
  force?: boolean
  now?: () => Date
  advance?: (paths: WorldPaths) => Promise<unknown>
  propose?: (paths: WorldPaths) => Promise<unknown>
}): Promise<TickResult> {
  if (!Number.isInteger(options.everyHours) || options.everyHours < 1
    || !Number.isInteger(options.noteAfterDays) || options.noteAfterDays < 1
    || (options.stopAfterDays !== undefined && (!Number.isInteger(options.stopAfterDays) || options.stopAfterDays < 1))) {
    throw new Error('RUN_EVERY_HOURS, NOTE_AFTER_WORLD_DAYS and MAX_WORLD_DAYS must be positive integers')
  }
  return withAutomationLock(options.paths, async () => {
    let state = await reconcileInterruptedTick(options.paths, await loadAutomationState(options.paths))
    if (state.status === 'completed') return { outcome: 'completed', day: state.lastCompletedDay }
    if (options.stopAfterDays !== undefined && state.lastCompletedDay >= options.stopAfterDays) {
      state = { ...state, status: 'completed' }
      await saveAutomationState(options.paths, state)
      return { outcome: 'completed', day: state.lastCompletedDay }
    }
    state = await resolveWaitingDecision(options.paths, state)
    state = await ensureNoteGate(options.paths, state, options.noteAfterDays, options.propose ?? proposeNotes)
    if (state.status === 'waiting_note') return { outcome: 'waiting_note', day: state.lastCompletedDay }

    const now = options.now?.() ?? new Date()
    if (!Number.isFinite(now.getTime())) throw new Error('Current time is invalid')
    if (!options.force && state.lastSuccessfulRunAt !== null) {
      const nextDue = Date.parse(state.lastSuccessfulRunAt) + options.everyHours * 60 * 60 * 1000
      if (now.getTime() < nextDue) {
        return { outcome: 'not_due', day: state.lastCompletedDay, nextDueAt: new Date(nextDue).toISOString() }
      }
    }

    state = { ...state, inFlight: { baseDay: state.lastCompletedDay, startedAt: now.toISOString() } }
    await saveAutomationState(options.paths, state)
    try {
      await (options.advance ?? ((paths) => runDay({ paths })))(options.paths)
    } catch (error) {
      // A partial day may have been written. Reconcile on the next invocation;
      // never blindly run another day after an ambiguous failure.
      throw error
    }
    const world = await loadWorld(options.paths.state)
    if (world.day !== state.lastCompletedDay + 1) {
      throw new Error('Daily workflow returned without advancing exactly one day')
    }
    await validateWorldCheckpoint(options.paths, world)
    // Record the start time of a successful run so an hourly cron tick does
    // not drift to every second hour when generation takes a few minutes.
    state = { ...state, lastCompletedDay: world.day, lastSuccessfulRunAt: now.toISOString(), inFlight: undefined }
    if (options.stopAfterDays !== undefined && world.day >= options.stopAfterDays) {
      state = { ...state, status: 'completed' }
      await saveAutomationState(options.paths, state)
      return { outcome: 'completed', day: world.day }
    }
    await saveAutomationState(options.paths, state)
    state = await ensureNoteGate(options.paths, state, options.noteAfterDays, options.propose ?? proposeNotes)
    return { outcome: state.status === 'waiting_note' ? 'waiting_note' : 'advanced', day: world.day }
  })
}

export async function reviewNote(paths: WorldPaths, action: 'approve' | 'skip' | 'retry', choice?: number, assetOptions: NoteAssetOptions = {}): Promise<void> {
  await withAutomationLock(paths, async () => {
    let state = await reconcileInterruptedTick(paths, await loadAutomationState(paths))
    state = await resolveWaitingDecision(paths, state)
    if (state.status !== 'waiting_note') throw new Error('World is not waiting for a Note decision')
    const world = await loadWorld(paths.state)
    if (action === 'retry') {
      if (await loadNoteProposal(paths) === null) await proposeNotes(paths)
      else await regenerateNotes(paths)
      return
    }
    if (action === 'approve') {
      if (await loadNoteProposal(paths) === null) throw new Error('No Note candidates exist yet; retry generation first')
      if (!Number.isInteger(choice) || choice! < 1 || choice! > 3) throw new Error('Choose candidate 1, 2 or 3')
      await approveNote(paths, choice! - 1, assetOptions)
    } else {
      await writeFile(skippedPath(paths, world.day), `${JSON.stringify({ worldId: paths.worldId, baseDay: world.day, decision: 'skip' }, null, 2)}\n`, { flag: 'wx' })
    }
    await resolveWaitingDecision(paths, state)
  })
}
