import type { TodayState, WorldState } from '../types/world.ts'
import { formatDateLabel } from '../utils/format.ts'

export function timeSkill(world: WorldState): Omit<TodayState, 'weather'> {
  const nextDay = world.day + 1
  const dayIndex = (nextDay - 1) % 120
  const year = Math.floor((nextDay - 1) / 120) + 1
  const seasonIndex = Math.floor(dayIndex / 30)
  const dayOfSeason = (dayIndex % 30) + 1
  const seasons = ['spring', 'summer', 'autumn', 'winter'] as const
  const season = seasons[seasonIndex]!

  return {
    day: nextDay,
    year,
    season,
    dayOfSeason,
    dateLabel: formatDateLabel(year, season, dayOfSeason),
  }
}
