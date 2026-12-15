import { callLLM, isMockMode } from '../llm/callLLM.ts'
import { residentPlanPrompt } from '../llm/prompts/residentPlanPrompt.ts'
import type { NotePhase } from '../notes/getNotePhase.ts'
import type { ResidentPlan, WorldState } from '../types/world.ts'
import { parseJsonFromText } from '../utils/json.ts'

type ResidentPlanSkillInput = {
  world: WorldState
  lore: string
  notePhase: NotePhase | null
}

function mockResidentPlans(world: WorldState): ResidentPlan[] {
  return world.residents.map((resident, index) => {
    const place = world.places[index % world.places.length]
    if (!place) {
      throw new Error('Cannot create resident plans without places')
    }
    return {
      residentId: resident.id,
      placeId: place.id,
      plan: `${resident.name}准备在${place.name}完成一件适合${world.weather}天气的小事。`,
      possibleConnection: null,
    }
  })
}

function validateResidentPlans(value: unknown, world: WorldState): ResidentPlan[] {
  if (!Array.isArray(value) || value.length !== world.residents.length) {
    throw new Error(`Resident plans must contain exactly ${world.residents.length} entries`)
  }

  const residentIds = new Set(world.residents.map((resident) => resident.id))
  const placeIds = new Set(world.places.map((place) => place.id))
  const seenResidents = new Set<string>()

  for (const item of value) {
    const plan = item as Partial<ResidentPlan>
    if (
      typeof item !== 'object'
      || item === null
      || typeof plan.residentId !== 'string'
      || typeof plan.placeId !== 'string'
      || typeof plan.plan !== 'string'
      || plan.plan.trim().length === 0
      || (
        plan.possibleConnection !== null
        && (
          typeof plan.possibleConnection !== 'string'
          || plan.possibleConnection.trim().length === 0
        )
      )
    ) {
      throw new Error(
        'Each resident plan must contain string residentId, placeId, non-empty plan, and nullable possibleConnection',
      )
    }
    if (!residentIds.has(plan.residentId) || !placeIds.has(plan.placeId)) {
      throw new Error(`Resident plan contains unknown resident or place: ${plan.residentId}/${plan.placeId}`)
    }
    if (seenResidents.has(plan.residentId)) {
      throw new Error(`Resident plan contains duplicate resident: ${plan.residentId}`)
    }
    seenResidents.add(plan.residentId)
  }

  return value as ResidentPlan[]
}

export async function residentPlanSkill(input: ResidentPlanSkillInput): Promise<ResidentPlan[]> {
  if (isMockMode()) return validateResidentPlans(mockResidentPlans(input.world), input.world)

  const response = parseJsonFromText<unknown>(await callLLM(
    residentPlanPrompt(input.world, input.lore, input.notePhase),
    { name: 'resident-plan', outputFormat: 'json' },
  ))
  if (typeof response !== 'object' || response === null || Array.isArray(response) || !('plans' in response)) {
    throw new Error('Resident plan response must be a JSON object with a plans array')
  }

  return validateResidentPlans(response.plans, input.world)
}
