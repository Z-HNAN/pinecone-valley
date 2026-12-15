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

test('scheduled request budget counts retries and blocks request 25 before fetch', async t => {
  const original = { ...process.env }
  const http = t.mock.method(globalThis, 'fetch', async () =>
    new Response(JSON.stringify({ error: { message: 'offline fixture' } }), { status: 429 }))
  Object.assign(process.env, {
    LLM_MODE: 'real', DEEPSEEK_API_KEY: 'test-key', PINECONE_SCHEDULED: 'true', LOG_LEVEL: 'error',
  })
  try {
    for (let i = 0; i < 12; i++) await assert.rejects(callLLM('fixture'), /429/)
    await assert.rejects(callLLM('fixture'), /request limit/)
    assert.equal(http.mock.callCount(), 24)
  } finally {
    for (const name of ['LLM_MODE', 'DEEPSEEK_API_KEY', 'PINECONE_SCHEDULED', 'LOG_LEVEL']) {
      if (original[name] === undefined) delete process.env[name]
      else process.env[name] = original[name]
    }
  }
})
