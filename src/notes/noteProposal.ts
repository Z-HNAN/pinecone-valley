import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { callLLM } from '../llm/callLLM.ts'
import type { WorldNote, WorldState } from '../types/world.ts'
import { dayFileName } from '../utils/format.ts'
import { parseJsonFromText } from '../utils/json.ts'
import { withWorldDayLock } from '../runner/dayCommit.ts'
import { loadWorldBundle } from '../world/loadWorldBundle.ts'
import type { WorldPaths } from '../world/paths.ts'
import { validateWorldState } from '../world/validation.ts'
import { buildNoteGeneratorPrompt } from './buildNoteGeneratorPrompt.ts'
import { prepareNoteAssets, rollbackNoteAssets, type NoteAssetOptions } from './noteAssets.ts'

export type NoteCandidate = { name: string; reason: string; note: WorldNote }
export type Proposal = { worldId: string; baseDay: number; candidates: NoteCandidate[] }
type Approval = { worldId: string; baseDay: number; index: number; note: WorldNote }

function proposalPath(paths: WorldPaths, day: number): string {
  return path.join(paths.root, 'proposals', dayFileName(day, 'json'))
}

function approvalPath(paths: WorldPaths, day: number): string {
  return path.join(paths.root, 'proposals', `approved-${dayFileName(day, 'json')}`)
}

async function readOptionalJson(filePath: string): Promise<unknown | null> {
  try {
    return JSON.parse(await readFile(filePath, 'utf8')) as unknown
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function validateNoteCandidates(value: unknown, world: WorldState): NoteCandidate[] {
  if (!Array.isArray(value) || value.length !== 3) {
    throw new Error('Note proposal must contain exactly three candidates')
  }
  if (world.note !== null) throw new Error('World already has a pending note')
  return value.map((item, index) => {
    if (!record(item) || typeof item.name !== 'string' || !item.name.trim()
      || typeof item.reason !== 'string' || !item.reason.trim() || !record(item.note)) {
      throw new Error(`Note candidate ${index} has an invalid shape`)
    }
    const note = item.note as WorldNote
    if (note.createdDay !== world.day || note.targetDay < world.day + 3 || note.targetDay > world.day + 5) {
      throw new Error(`Note candidate ${index} has an invalid date`)
    }
    validateWorldState({ ...world, note })
    return { name: item.name, reason: item.reason, note }
  })
}

function validateProposal(value: unknown, paths: WorldPaths, world: WorldState): Proposal {
  if (!record(value) || value.worldId !== paths.worldId || value.baseDay !== world.day) {
    throw new Error('Note proposal does not match the current World checkpoint')
  }
  return { worldId: paths.worldId, baseDay: world.day, candidates: validateNoteCandidates(value.candidates, world) }
}

export async function loadNoteProposal(paths: WorldPaths): Promise<Proposal | null> {
  const { world } = await loadWorldBundle(paths)
  const value = await readOptionalJson(proposalPath(paths, world.day))
  return value === null ? null : validateProposal(value, paths, world)
}

async function generateCandidates(paths: WorldPaths, world: WorldState, lore: string): Promise<NoteCandidate[]> {
  const prompt = buildNoteGeneratorPrompt(world, lore)
  let correction = ''
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const raw = await callLLM(`${prompt}${correction}`, { name: 'note-proposal' })
      return validateNoteCandidates(parseJsonFromText<unknown>(raw), world)
    } catch (error) {
      if (attempt === 2) throw error
      correction = `\n\n上次候选未通过结构校验：${String(error)}。请完整重写三个合规候选。`
    }
  }
  throw new Error('Note proposal exhausted retries')
}

export async function proposeNotes(paths: WorldPaths): Promise<Proposal> {
  const { world, lore } = await loadWorldBundle(paths)
  if (world.note !== null) throw new Error('Finish the current note before proposing another')
  if (await readOptionalJson(proposalPath(paths, world.day)) !== null) {
    throw new Error(`Note proposal for day ${world.day} already exists`)
  }
  const candidates = await generateCandidates(paths, world, lore)
  const current = (await loadWorldBundle(paths)).world
  if (JSON.stringify(current) !== JSON.stringify(world)) {
    throw new Error('World changed while generating note proposals; discard and retry')
  }
  const proposal: Proposal = { worldId: paths.worldId, baseDay: world.day, candidates }
  await mkdir(path.dirname(proposalPath(paths, world.day)), { recursive: true })
  await writeFile(proposalPath(paths, world.day), `${JSON.stringify(proposal, null, 2)}\n`, { flag: 'wx' })
  return proposal
}

export async function regenerateNotes(paths: WorldPaths): Promise<Proposal> {
  const { world, lore } = await loadWorldBundle(paths)
  const previous = await loadNoteProposal(paths)
  if (previous === null) throw new Error('No current Note proposal to regenerate')
  const candidates = await generateCandidates(paths, world, lore)
  const current = (await loadWorldBundle(paths)).world
  if (JSON.stringify(current) !== JSON.stringify(world)) {
    throw new Error('World changed while regenerating Note proposals; original candidates were kept')
  }
  const proposal: Proposal = { worldId: paths.worldId, baseDay: world.day, candidates }
  const filePath = proposalPath(paths, world.day)
  const backupPath = path.join(paths.root, 'proposals', `rejected-${dayFileName(world.day, 'json').replace('.json', '')}-${randomUUID()}.json`)
  const temporaryPath = `${filePath}.tmp-${randomUUID()}`
  try {
    await writeFile(backupPath, `${JSON.stringify(previous, null, 2)}\n`, { flag: 'wx' })
    await writeFile(temporaryPath, `${JSON.stringify(proposal, null, 2)}\n`, { flag: 'wx' })
    await rename(temporaryPath, filePath)
  } finally {
    await rm(temporaryPath, { force: true })
  }
  return proposal
}

export async function approveNote(paths: WorldPaths, index: number, assetOptions: NoteAssetOptions = {}): Promise<Approval> {
  return withWorldDayLock(paths, async () => {
    const { world } = await loadWorldBundle(paths)
    if (world.note !== null) throw new Error('World already has a pending note')
    if (!Number.isInteger(index) || index < 0 || index > 2) throw new Error('Candidate index must be 0, 1 or 2')
    const proposal = validateProposal(await readOptionalJson(proposalPath(paths, world.day)), paths, world)
    const note = proposal.candidates[index]!.note
    const approval: Approval = { worldId: paths.worldId, baseDay: world.day, index, note }
    if (await readOptionalJson(approvalPath(paths, world.day)) !== null) {
      throw new Error('Note is already approved for this checkpoint')
    }
    const createdAssets = await prepareNoteAssets(paths, note, assetOptions)
    try {
      await writeFile(approvalPath(paths, world.day), `${JSON.stringify(approval, null, 2)}\n`, { flag: 'wx' })
    } catch (error) {
      await rollbackNoteAssets(createdAssets)
      throw error
    }
    return approval
  })
}

export async function loadApprovedNote(paths: WorldPaths, world: WorldState): Promise<WorldNote | null> {
  const value = await readOptionalJson(approvalPath(paths, world.day))
  if (value === null) return null
  if (!record(value) || value.worldId !== paths.worldId || value.baseDay !== world.day
    || !Number.isInteger(value.index) || !record(value.note)) {
    throw new Error('Approved note is invalid or for another World checkpoint')
  }
  if (world.note !== null) throw new Error('World already has a pending note; cannot load another approval')
  validateWorldState({ ...world, note: value.note })
  return value.note as WorldNote
}
