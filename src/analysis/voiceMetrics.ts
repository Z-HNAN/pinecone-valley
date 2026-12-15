import type { HistoryEvent } from '../types/world.ts'

export type VoiceDay = {
  day: number
  type: HistoryEvent['type']
  eventQuotes: number
  reportQuotes: number
}

// A quoted span is a useful screening signal, not proof that the text is spoken dialogue.
export function countChineseQuotedSpans(value: string): number {
  return (value.match(/“[^”]+”|「[^」]+」/g) ?? []).length
}

export function voiceMetrics(
  history: HistoryEvent[],
  reports: ReadonlyMap<number, string>,
): VoiceDay[] {
  return history.map((event) => {
    const report = reports.get(event.day)
    if (report === undefined) throw new Error(`Missing report for day ${event.day}`)
    return {
      day: event.day,
      type: event.type,
      eventQuotes: countChineseQuotedSpans(event.summary),
      reportQuotes: countChineseQuotedSpans(report),
    }
  })
}
