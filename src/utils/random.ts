export type WeightedItem<T> = {
  value: T
  weight: number
}

export function weightedRandom<T>(items: WeightedItem<T>[], random: () => number = Math.random): T {
  if (items.length === 0) {
    throw new Error('weightedRandom requires at least one item')
  }

  const totalWeight = items.reduce((sum, item) => sum + item.weight, 0)
  if (totalWeight <= 0 || items.some((item) => item.weight < 0)) {
    throw new Error('weightedRandom requires non-negative weights with a positive total')
  }

  let cursor = random() * totalWeight
  for (const item of items) {
    cursor -= item.weight
    if (cursor < 0) {
      return item.value
    }
  }

  return items[items.length - 1]!.value
}
