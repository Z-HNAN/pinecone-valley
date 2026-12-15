export function dayFileName(day: number, extension: 'json' | 'md' | 'png'): string {
  return `day-${String(day).padStart(3, '0')}.${extension}`
}

import type { Season } from '../types/world.ts'

const seasonLabels: Record<Season, string> = {
  spring: '春季',
  summer: '夏季',
  autumn: '秋季',
  winter: '冬季',
}

export function formatDateLabel(year: number, season: Season, dayOfSeason: number): string {
  return `第 ${year} 年，${seasonLabels[season]}第 ${dayOfSeason} 日`
}
