import { eventQuotes } from '../story/references.ts'
import { storyConflict } from '../story/quality.ts'
import { checkStory } from '../story/continuity.ts'
import { callLLM, isMockMode } from '../llm/callLLM.ts'
import { dailyEventPrompt } from '../llm/prompts/dailyEventPrompt.ts'
import { eventSelectionPrompt } from '../llm/prompts/eventSelectionPrompt.ts'
import type { NotePhase } from '../notes/getNotePhase.ts'
import type { DailyEvent, EventType, ResidentPlan, WorldState } from '../types/world.ts'
import { parseJsonFromText } from '../utils/json.ts'
import { logger } from '../utils/logger.ts'

type DailyEventSkillInput = {
  world: WorldState
  lore: string
  residentPlans: ResidentPlan[]
  notePhase: NotePhase | null
}

const eventTypes = new Set<EventType>(['solo', 'pair', 'group'])

function mockDailyEvent(world: WorldState, plans: ResidentPlan[]): DailyEvent {
  const plan = plans[world.day % plans.length]
  if (!plan) {
    throw new Error('Cannot create an event without resident plans')
  }
  const resident = world.residents.find((candidate) => candidate.id === plan.residentId)!
  const place = world.places.find((candidate) => candidate.id === plan.placeId)!
  return {
    type: 'solo',
    title: `${place.name}的一件小事`,
    summary: `${resident.name}${plan.plan.replace(new RegExp(`^${resident.name}`), '')}`,
    residentIds: [resident.id],
    placeIds: [place.id],
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function arrivalNoteIds(
  world: WorldState,
  notePhase: NotePhase | null,
): { residentId?: string; placeId?: string } {
  if (notePhase !== 'arrival' && notePhase !== 'overdue') {
    return {}
  }
  const payload = world.note?.payload
  if (!isRecord(payload)) {
    return {}
  }
  if (
    world.note?.type === 'new_resident'
    && isRecord(payload.resident)
    && typeof payload.resident.id === 'string'
    && payload.resident.id.trim().length > 0
  ) {
    return { residentId: payload.resident.id }
  }
  if (
    world.note?.type === 'new_place'
    && isRecord(payload.place)
    && typeof payload.place.id === 'string'
    && payload.place.id.trim().length > 0
  ) {
    return { placeId: payload.place.id }
  }
  return {}
}

export function validateDailyEvent(
  value: unknown,
  world: WorldState,
  notePhase: NotePhase | null,
): DailyEvent {
  if (typeof value !== 'object' || value === null) {
    throw new Error('Daily event must be an object')
  }

  const event = value as Partial<DailyEvent>
  if (
    !eventTypes.has(event.type as EventType)
    || typeof event.title !== 'string'
    || event.title.trim().length === 0
    || typeof event.summary !== 'string'
    || event.summary.trim().length === 0
    || !Array.isArray(event.residentIds)
    || !Array.isArray(event.placeIds)
    || event.residentIds.length === 0
    || event.placeIds.length === 0
    || !event.residentIds.every((id) => typeof id === 'string')
    || !event.placeIds.every((id) => typeof id === 'string')
  ) {
    throw new Error('Daily event has an invalid shape')
  }

  const residentIds = new Set(world.residents.map((resident) => resident.id))
  const placeIds = new Set(world.places.map((place) => place.id))
  const arrivalIds = arrivalNoteIds(world, notePhase)
  if (arrivalIds.residentId) residentIds.add(arrivalIds.residentId)
  if (arrivalIds.placeId) placeIds.add(arrivalIds.placeId)
  if (!event.residentIds.every((id) => residentIds.has(id)) || !event.placeIds.every((id) => placeIds.has(id))) {
    throw new Error('Daily event contains an unknown resident or place')
  }
  const eventText = `${event.title}\n${event.summary}`
  // The report must reproduce titles and quotes verbatim, but cannot introduce extra speakers.
  const mandatoryText = [event.title, ...eventQuotes(event.summary)].join('\n')
  const absent = world.residents.find(r => !event.residentIds!.includes(r.id) && mandatoryText.includes(r.name))
  if (absent) throw new Error(`Title or quote mentions an unlisted resident: ${absent.id}`)
  const unlistedMention = world.places.find(
    (place) => !event.placeIds!.includes(place.id) && eventText.includes(place.name),
  )
  if (unlistedMention) {
    throw new Error(`Daily event mentions an unlisted place: ${unlistedMention.id}`)
  }
  if (new Set(event.residentIds).size !== event.residentIds.length || new Set(event.placeIds).size !== event.placeIds.length) {
    throw new Error('Daily event contains duplicate resident or place IDs')
  }
  if (event.type === 'solo' && event.residentIds.length !== 1) {
    throw new Error('A solo event must contain exactly one resident')
  }
  if (event.type === 'pair' && event.residentIds.length !== 2) {
    throw new Error('A pair event must contain exactly two residents')
  }
  if (event.type === 'group' && event.residentIds.length < 3) {
    throw new Error('A group event must contain at least three residents')
  }

  checkStory(world, event as DailyEvent)
  return event as DailyEvent
}

export function validateDailyEventCandidates(
  value: unknown,
  world: WorldState,
  notePhase: NotePhase | null,
): DailyEvent[] {
  if (
    typeof value !== 'object' || value === null || Array.isArray(value)
    || !('candidates' in value) || !Array.isArray(value.candidates)
    || value.candidates.length !== 3
  ) {
    throw new Error('Daily event response must contain exactly three candidates')
  }
  const candidates = value.candidates.map((candidate) => validateDailyEvent(candidate, world, notePhase))
  const titles = candidates.map((candidate) => candidate.title.trim())
  if (new Set(titles).size !== titles.length) {
    throw new Error('Daily event candidates must have distinct titles')
  }
  return candidates
}

export function validateEventSelection(value: unknown, candidates: DailyEvent[]): { index: number | null; reason: string } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Event selection must be a JSON object')
  }
  const selection = value as { index?: unknown; reason?: unknown }
  if (
    !(selection.index === null || (Number.isInteger(selection.index) && Number(selection.index) >= 0 && Number(selection.index) < candidates.length))
    || typeof selection.reason !== 'string'
    || !selection.reason.trim()
  ) {
    throw new Error('Event selection must contain a valid index or null and a non-empty reason')
  }
  return selection as { index: number | null; reason: string }
}

export async function dailyEventSkill(input: DailyEventSkillInput): Promise<DailyEvent> {
  if (isMockMode()) return validateDailyEvent(mockDailyEvent(input.world, input.residentPlans), input.world, input.notePhase)

  const prompt = dailyEventPrompt(input.world, input.lore, input.residentPlans, input.notePhase)
  let correction = ''
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const raw = await callLLM(`${prompt}${correction}`, { name: 'daily-event', outputFormat: 'json' })
    try {
      const candidates = validateDailyEventCandidates(parseJsonFromText<unknown>(raw), input.world, input.notePhase)
      const selection = validateEventSelection(parseJsonFromText<unknown>(await callLLM(
        eventSelectionPrompt(input.world, input.lore, input.residentPlans, candidates, input.notePhase),
        { name: 'daily-event-selection', outputFormat: 'json' },
      )), candidates)
      if (selection.index === null) {
        logger.warn('daily-event', `All candidates rejected: ${selection.reason}`)
        throw new Error(`All candidates rejected: ${selection.reason}`)
      }
      logger.debug('daily-event', `Selected candidate ${selection.index}: ${selection.reason}`)
      const selected = candidates[selection.index]!
      const conflict = storyConflict(input.world, selected)
      if (conflict) throw new Error(conflict)
      return selected
    } catch (error) {
      if (attempt === 2) throw error
      correction = `\n\n上一批候选未通过结构或选题校验：${String(error)}。请完整重写三个不同的候选，具体修正该问题，严格遵守所有规则。`
    }
  }
  throw new Error('Daily event generation failed')
}
