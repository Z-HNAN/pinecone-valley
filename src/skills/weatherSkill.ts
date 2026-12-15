import type { Season } from '../types/world.ts'
import { weightedRandom, type WeightedItem } from '../utils/random.ts'

const weatherTable: Record<Season, WeightedItem<string>[]> = {
  spring: [
    { value: '晴', weight: 30 },
    { value: '多云', weight: 30 },
    { value: '小雨', weight: 25 },
    { value: '薄雾', weight: 15 },
  ],
  summer: [
    { value: '晴', weight: 35 },
    { value: '炎热', weight: 25 },
    { value: '雷阵雨', weight: 20 },
    { value: '多云', weight: 20 },
  ],
  autumn: [
    { value: '晴', weight: 35 },
    { value: '凉风', weight: 25 },
    { value: '细雨', weight: 20 },
    { value: '多云', weight: 20 },
  ],
  winter: [
    { value: '阴', weight: 30 },
    { value: '小雪', weight: 25 },
    { value: '霜', weight: 25 },
    { value: '晴冷', weight: 20 },
  ],
}

export function weatherSkill(season: Season, random: () => number = Math.random): string {
  return weightedRandom(weatherTable[season], random)
}
