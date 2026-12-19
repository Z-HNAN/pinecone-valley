import { eventQuotes, privateThought } from '../story/references.ts'
import { callLLM, isMockMode } from '../llm/callLLM.ts'
import { reportPrompt } from '../llm/prompts/reportPrompt.ts'
import { reportReviewPrompt } from '../llm/prompts/reportReviewPrompt.ts'
import type { DailyEvent, WorldState } from '../types/world.ts'
import { formatDateLabel } from '../utils/format.ts'
import { parseJsonFromText } from '../utils/json.ts'
import { logger } from '../utils/logger.ts'

type ReportSkillInput = {
  world: WorldState
  lore: string
  event: DailyEvent
}

function mockReport(world: WorldState, event: DailyEvent): string {
  return `## ${event.title}

今天是${world.weather}。${event.summary}

这件小事被安静地记进了松果谷的日历里。`
}

export function formatDailyReport(body: string, world: WorldState): string {
  return `# 松果谷日报

${formatDateLabel(world.year, world.season, world.dayOfSeason)} · 天气：${world.weather}

${body.trim()}`
}

export function validateReportReferences(report: string, world: WorldState, event: DailyEvent): void {
  if (report.trim().split(/\r?\n/)[0]?.trim() !== `## ${event.title}`) {
    throw new Error('Report must start with the exact daily event title as a second-level heading')
  }
  for (const quote of eventQuotes(event.summary)) {
    if (!report.includes(quote)) throw new Error(`Report omitted an event quote: ${quote}`)
  }
  const thought = privateThought(world, event)
  const scene = thought ? report.replace(thought, '') : report
  const extraResident = world.residents.find(
    (resident) => !event.residentIds.includes(resident.id) && scene.includes(resident.name),
  )
  if (extraResident) throw new Error(`Report mentions an unlisted resident: ${extraResident.id}`)
  const extraPlace = world.places.find(
    (place) => !event.placeIds.includes(place.id) && report.includes(place.name),
  )
  if (extraPlace) throw new Error(`Report mentions an unlisted place: ${extraPlace.id}`)
}

export async function reportSkill(input: ReportSkillInput): Promise<string> {
  if (isMockMode()) return formatDailyReport(mockReport(input.world, input.event), input.world)
  const prompt = reportPrompt(input.world, input.lore, input.event)
  let correction = ''
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const report = await callLLM(
      `${prompt}${correction}`,
      { name: 'daily-report' },
    )
    try {
      validateReportReferences(report, input.world, input.event)
    } catch (error) {
      if (attempt === 2) throw error
      correction = `\n\n上一版日报没通过结构与引用校验：${String(error)}。请重新输出完整日报，修正这个问题。`
      continue
    }

    let review: { accept: boolean; reason: string }
    try {
      const parsed = parseJsonFromText<unknown>(await callLLM(
        reportReviewPrompt(input.world, input.event, report),
        { name: 'daily-report-review', outputFormat: 'json' },
      ))
      if (
        typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)
        || !('accept' in parsed) || typeof parsed.accept !== 'boolean'
        || !('reason' in parsed) || typeof parsed.reason !== 'string' || !parsed.reason.trim()
      ) {
        throw new Error('Daily report review must contain boolean accept and non-empty reason')
      }
      review = parsed as { accept: boolean; reason: string }
    } catch (error) {
      if (attempt === 2) throw error
      logger.warn('daily-report', `Review response invalid; retrying report: ${String(error)}`)
      continue
    }
    if (review.accept) return formatDailyReport(report, input.world)
    logger.warn('daily-report', `Rejected report: ${review.reason}`)
    correction = `\n\n上一版日报因以下明确事实问题被拒绝：${review.reason}。请重新输出完整日报，保留正式事件并修正该问题。`
  }
  throw new Error('Report did not pass title and fact review after three attempts')
}
