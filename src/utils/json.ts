export function parseJsonFromText<T>(text: string): T {
  const trimmed = text.trim()

  try {
    return JSON.parse(trimmed) as T
  } catch {
    const fencedBlock = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
    if (!fencedBlock?.[1]) {
      throw new Error('LLM output is not valid JSON and contains no JSON code block')
    }

    try {
      return JSON.parse(fencedBlock[1].trim()) as T
    } catch (error) {
      throw new Error('Unable to parse JSON from LLM output', { cause: error })
    }
  }
}
