import '../config/env.ts'
import { logger } from '../utils/logger.ts'

export type LLMOutputFormat = 'text' | 'json'

type CallLLMOptions = {
  name?: string
  outputFormat?: LLMOutputFormat
}

type DeepSeekResponse = {
  choices?: Array<{
    message?: {
      content?: string
    }
  }>
  error?: {
    message?: string
  }
  usage?: unknown
}

export function isMockMode(): boolean {
  return (process.env.LLM_MODE ?? 'mock').toLowerCase() !== 'real'
}

export function getLLMRuntimeInfo(): { mode: 'mock' | 'real'; model: string } {
  return {
    mode: isMockMode() ? 'mock' : 'real',
    model: process.env.LLM_MODEL ?? 'deepseek-flash',
  }
}

let scheduledRequests = 0

export async function callLLM(prompt: string, options: CallLLMOptions = {}): Promise<string> {
  if (isMockMode()) {
    throw new Error('callLLM should not be called directly in mock mode')
  }

  const apiKey = process.env.DEEPSEEK_API_KEY
  if (!apiKey) {
    throw new Error('DEEPSEEK_API_KEY is required when LLM_MODE=real')
  }

  const baseUrl = (process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com').replace(/\/$/, '')
  const model = process.env.LLM_MODEL ?? 'deepseek-flash'
  const name = options.name ?? 'unnamed'
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    if (process.env.PINECONE_SCHEDULED === 'true' && ++scheduledRequests > 24) {
      throw new Error('Scheduled model request limit reached')
    }
    const startedAt = performance.now()
    try {
      const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          ...(options.outputFormat === 'json'
            ? { response_format: { type: 'json_object' } }
            : {}),
        }),
        signal: AbortSignal.timeout(90_000),
      })

      const data = (await response.json()) as DeepSeekResponse
      const durationMs = Math.round(performance.now() - startedAt)
      if (!response.ok) {
        logger.warn('llm', `${name} request failed`, {
          status: response.status,
          durationMs,
          message: data.error?.message ?? 'unknown error',
        })
        if (attempt < 2 && (response.status === 429 || response.status >= 500)) continue
        throw new Error(`DeepSeek request failed (${response.status}): ${data.error?.message ?? 'unknown error'}`)
      }

      const content = data.choices?.[0]?.message?.content
      if (!content) {
        logger.warn('llm', `${name} response did not contain message content`, {
          status: response.status,
          durationMs,
          usage: data.usage,
        })
        if (attempt < 2) continue
        throw new Error('DeepSeek response did not contain message content')
      }

      logger.llm(name, prompt, content)
      return content
    } catch (error) {
      if (attempt < 2 && (
        error instanceof TypeError
        || (error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name))
      )) {
        logger.warn('llm', `${name} transport failed; retrying`, {
          durationMs: Math.round(performance.now() - startedAt),
          error: String(error),
        })
        continue
      }
      throw error
    }
  }
  throw new Error('DeepSeek request exhausted retries')
}
