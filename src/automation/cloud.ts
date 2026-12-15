import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { loadNoteProposal } from '../notes/noteProposal.ts'
import type { WorldPaths } from '../world/paths.ts'
import { loadAutomationState, reviewNote, tickWorld } from './worldAutomation.ts'

export async function inbox(paths: WorldPaths) {
  const state = await loadAutomationState(paths)
  if (state.status !== 'waiting_note') return { state }
  const proposal = await loadNoteProposal(paths)
  const ticket = createHash('sha256').update(JSON.stringify([paths.worldId, state, proposal])).digest('hex').slice(0, 16)
  return { state, proposal, ticket }
}

export async function cloudStep(options: Parameters<typeof tickWorld>[0], action: string, ticket: string,
  timeoutHours: number, policy: string, refImagePath?: string) {
  if (!Number.isSafeInteger(timeoutHours) || timeoutHours < 1 || !['skip', 'interest', 'hold'].includes(policy)) {
    throw new Error('Invalid review timeout or policy')
  }
  const { paths } = options
  const current = await inbox(paths)
  const { state, proposal } = current
  const now = options.now?.() ?? new Date()
  let decision = action
  if (action === 'tick') {
    if (!current.ticket) return tickWorld(options)
    if (!state.lastSuccessfulRunAt) throw new Error('Missing checkpoint timestamp')
    if (policy === 'hold' || now.getTime() - Date.parse(state.lastSuccessfulRunAt) < timeoutHours * 3600000) return
    const index = proposal?.candidates.findIndex(item => item.note.type === 'resident_interest') ?? -1
    decision = policy === 'interest' && index >= 0 ? String(index + 1) : 'skip'
  } else if (!current.ticket || ticket !== current.ticket) {
    throw new Error('Missing or stale review ticket')
  }
  if (decision === 'retry') return reviewNote(paths, 'retry')
  if (decision === 'skip') await reviewNote(paths, 'skip')
  else if (/^[123]$/.test(decision)) await reviewNote(paths, 'approve', Number(decision), { refImagePath })
  else throw new Error('Invalid review decision')
  await writeFile(path.join(paths.runs, 'review-' + current.ticket + '.json'),
    JSON.stringify({ day: state.lastCompletedDay, at: now.toISOString(), source: action === 'tick' ? policy : 'human', decision }))
  // Persist this decision before risking another model call on the next heartbeat.
}
