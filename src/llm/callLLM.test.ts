import assert from 'node:assert/strict'
import test from 'node:test'
import { callLLM } from './callLLM.ts'

test('DeepSeek adapter retries a successful response with no message content', async () => {
  const originalFetch = globalThis.fetch
  const originalMode = process.env.LLM_MODE
  const originalKey = process.env.DEEPSEEK_API_KEY
  let calls = 0
  process.env.LLM_MODE = 'real'
  process.env.DEEPSEEK_API_KEY = 'test-key'
  globalThis.fetch = async () => {
    calls += 1
    return new Response(JSON.stringify(calls === 1
      ? { choices: [{ message: { content: '' } }] }
      : { choices: [{ message: { content: 'ok' } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }
  try {
    assert.equal(await callLLM('test prompt', { name: 'retry-test' }), 'ok')
    assert.equal(calls, 2)
  } finally {
    globalThis.fetch = originalFetch
    if (originalMode === undefined) delete process.env.LLM_MODE
    else process.env.LLM_MODE = originalMode
    if (originalKey === undefined) delete process.env.DEEPSEEK_API_KEY
    else process.env.DEEPSEEK_API_KEY = originalKey
  }
})
