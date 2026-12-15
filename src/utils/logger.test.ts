import assert from 'node:assert/strict'
import test from 'node:test'
import { logger } from './logger.ts'

test('debug LLM logs use the standard llm event header with only input and output', () => {
  const originalLogLevel = process.env.LOG_LEVEL
  const originalLogColor = process.env.LOG_COLOR
  const originalConsoleLog = console.log
  const messages: string[] = []

  process.env.LOG_LEVEL = 'debug'
  process.env.LOG_COLOR = 'false'
  console.log = (...values: unknown[]) => {
    messages.push(values.map(String).join(' '))
  }

  try {
    logger.llm('resident-plan', 'core input', '{"result":"core output"}')
  } finally {
    console.log = originalConsoleLog
    if (originalLogLevel === undefined) delete process.env.LOG_LEVEL
    else process.env.LOG_LEVEL = originalLogLevel
    if (originalLogColor === undefined) delete process.env.LOG_COLOR
    else process.env.LOG_COLOR = originalLogColor
  }

  assert.equal(messages.length, 1)
  assert.match(
    messages[0]!,
    /\n\[\d{4}-\d{2}-\d{2}T.+Z\] \[DEBUG\] \[llm\] resident-plan\n──── INPUT ────\ncore input\n──── OUTPUT ────/,
  )
  assert.match(messages[0]!, /"result": "core output"/)
})
