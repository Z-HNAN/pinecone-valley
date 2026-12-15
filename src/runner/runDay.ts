import path from 'node:path'
import { saveDailyIllustrationBrief } from '../art/saveDailyIllustrationBrief.ts'
import { loadApprovedNote } from '../notes/noteProposal.ts'
import { getNotePhase } from '../notes/getNotePhase.ts'
import { applyEventSkill } from '../skills/applyEventSkill.ts'
import { applyNoteSkill } from '../skills/applyNoteSkill.ts'
import { dailyEventSkill } from '../skills/dailyEventSkill.ts'
import { reportSkill } from '../skills/reportSkill.ts'
import { residentPlanSkill } from '../skills/residentPlanSkill.ts'
import { timeSkill } from '../skills/timeSkill.ts'
import { weatherSkill } from '../skills/weatherSkill.ts'
import { logger } from '../utils/logger.ts'
import type { WorldPaths } from '../world/paths.ts'
import { validateWorldState } from '../world/validation.ts'
import { loadWorldBundle } from '../world/loadWorldBundle.ts'
import { checkpointBeforeAdvance } from '../world/worldGit.ts'
import { commitDay, recoverPendingDay, withWorldDayLock } from './dayCommit.ts'

export async function runDay(options: { paths: WorldPaths; random?: () => number }) {
  return withWorldDayLock(options.paths, () => runDayLocked(options))
}

async function runDayLocked(options: { paths: WorldPaths; random?: () => number }) {
  logger.debug('run-day', 'Starting daily workflow')

  const recoveredDay = await recoverPendingDay(options.paths)
  if (recoveredDay !== null) {
    throw new Error(`Recovered interrupted day ${recoveredDay}; no additional day was generated. Inspect the recovered output before running again.`)
  }

  const { world, lore } = await loadWorldBundle(options.paths)
  if (await checkpointBeforeAdvance(options.paths, world)) {
    logger.info('run-day', `Committed World day ${world.day} checkpoint before advancing`)
  }
  logger.debug('run-day', 'Loaded world and lore', {
    currentDay: world.day,
    residents: world.residents.length,
    places: world.places.length,
    historyEvents: world.history.length,
    loreCharacters: lore.length,
  })

  const today = timeSkill(world)
  const weather = weatherSkill(today.season, options.random)
  const approvedNote = await loadApprovedNote(options.paths, world)
  const worldWithToday = {
    ...world,
    day: today.day,
    year: today.year,
    season: today.season,
    dayOfSeason: today.dayOfSeason,
    weather,
    note: approvedNote ?? world.note,
  }
  logger.debug('run-day', 'Calculated date and weather', { ...today, weather })
  const notePhase = getNotePhase(worldWithToday.day, worldWithToday.note)

  const residentPlans = await residentPlanSkill({ world: worldWithToday, lore, notePhase })
  logger.debug('run-day', 'Generated resident plans', { count: residentPlans.length })

  const event = await dailyEventSkill({ world: worldWithToday, lore, residentPlans, notePhase })
  logger.debug('run-day', 'Generated daily event', {
    type: event.type,
    title: event.title,
    residents: event.residentIds.length,
    places: event.placeIds.length,
    notePhase,
  })

  const worldWithEvent = applyEventSkill({ world: worldWithToday, event })
  const newWorld = applyNoteSkill(worldWithEvent)
  logger.debug('run-day', 'Applied event to world', {
    day: newWorld.day,
    relationships: newWorld.relationships.length,
    historyEvents: newWorld.history.length,
    notePending: newWorld.note !== null,
  })

  const report = await reportSkill({ world: newWorld, lore, event })
  logger.debug('run-day', 'Generated daily report', { characters: report.length })

  validateWorldState(newWorld)
  const { reportPath, snapshotPath } = await commitDay(options.paths, world, newWorld, report)
  let illustrationBriefPath: string | null = null
  try {
    const brief = await saveDailyIllustrationBrief(options.paths, newWorld.day)
    illustrationBriefPath = brief.path
  } catch (error) {
    // The written day remains valid even when visual assets are not ready.
    // A missing brief can be created later with the art-brief command.
    logger.warn('run-day', 'Daily illustration brief was not saved; the text day completed', error)
  }
  logger.debug('run-day', 'Saved daily workflow output', {
    reportPath,
    snapshotPath,
    illustrationBriefPath,
    worldPath: pathForLog(options.paths.state, options.paths.root),
  })

  return {
    world: newWorld,
    today: { ...today, weather },
    residentPlans,
    event,
    report,
    saved: {
      reportPath,
      snapshotPath,
      illustrationBriefPath,
      worldPath: pathForLog(options.paths.state, options.paths.root),
    },
  }
}

function pathForLog(filePath: string, worldRoot: string): string {
  const relative = path.relative(worldRoot, filePath)
  return relative.startsWith('..') || path.isAbsolute(relative) ? filePath : relative
}
