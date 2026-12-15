import '../config/env.ts'
import { inspect } from 'node:util'

export type LogLevel = 'error' | 'warn' | 'info' | 'debug' | 'trace'

const logLevelWeight: Record<LogLevel, number> = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
  trace: 4,
}

const ansi = {
  reset: '\u001b[0m',
  dim: '\u001b[2m',
  red: '\u001b[31m',
  green: '\u001b[32m',
  yellow: '\u001b[33m',
  blue: '\u001b[34m',
  magenta: '\u001b[35m',
  cyan: '\u001b[36m',
  brightBlue: '\u001b[94m',
}

export function getLogLevel(): LogLevel {
  const configuredLevel = (process.env.LOG_LEVEL ?? process.env.log_level ?? 'info').toLowerCase()
  return configuredLevel in logLevelWeight ? configuredLevel as LogLevel : 'info'
}

function isEnabled(level: LogLevel): boolean {
  return logLevelWeight[level] <= logLevelWeight[getLogLevel()]
}

function useColor(): boolean {
  const configured = process.env.LOG_COLOR?.toLowerCase()
  return configured === 'true' || (configured !== 'false' && Boolean(process.stdout.isTTY))
}

function color(text: string, code: string): string {
  return useColor() ? `${code}${text}${ansi.reset}` : text
}

function normalizeError(data: unknown): unknown {
  if (data instanceof Error) {
    return {
      name: data.name,
      message: data.message,
      stack: data.stack,
      cause: data.cause,
    }
  }

  return data
}

function formatData(data: unknown): string {
  if (typeof data === 'string') {
    return data
  }

  return inspect(normalizeError(data), {
    colors: useColor(),
    depth: null,
    compact: false,
    breakLength: 100,
    maxArrayLength: null,
    maxStringLength: null,
  })
}

function levelColor(level: LogLevel): string {
  if (level === 'error') return ansi.red
  if (level === 'warn') return ansi.yellow
  if (level === 'info') return ansi.green
  if (level === 'debug') return ansi.blue
  return ansi.magenta
}

function scopeColor(scope: string): string {
  if (scope === 'llm') return ansi.magenta
  if (scope === 'run-day') return ansi.cyan
  return ansi.brightBlue
}

function formatHeader(level: LogLevel, scope: string, tag?: string): string {
  const timestamp = color(`[${new Date().toISOString()}]`, ansi.dim)
  const levelTag = color(`[${level.toUpperCase()}]`, levelColor(level))
  const scopeTag = color(`[${scope}]`, scopeColor(scope))
  const detailTag = tag ? ` ${color(`[${tag}]`, ansi.yellow)}` : ''
  return `${timestamp} ${levelTag} ${scopeTag}${detailTag}`
}

function write(level: LogLevel, scope: string, message: string, data?: unknown): void {
  const header = formatHeader(level, scope)
  const body = data === undefined ? '' : `\n${formatData(data)}`
  const text = `${header} ${message}${body}`

  if (level === 'error') {
    console.error(text)
  } else if (level === 'warn') {
    console.warn(text)
  } else {
    console.log(text)
  }
}

function log(level: LogLevel, scope: string, message: string, data?: unknown): void {
  if (!isEnabled(level)) {
    return
  }

  write(level, scope, message, data)
}

function formatLlmContent(content: string): string {
  const trimmed = content.trim()
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2)
  } catch {
    return trimmed
  }
}

function logLlm(name: string, input: string, output: string): void {
  const level = getLogLevel() === 'trace' ? 'trace' : 'debug'
  if (!isEnabled(level)) {
    return
  }

  const header = formatHeader(level, 'llm')
  const inputBlock = `${color('──── INPUT ────', ansi.cyan)}\n${input.trim()}`
  const outputBlock = `${color('──── OUTPUT ────', ansi.green)}\n${formatLlmContent(output)}`
  console.log(`\n${header} ${name}\n${inputBlock}\n${outputBlock}\n`)
}

export const logger = {
  error: (scope: string, message: string, data?: unknown) => log('error', scope, message, data),
  warn: (scope: string, message: string, data?: unknown) => log('warn', scope, message, data),
  info: (scope: string, message: string, data?: unknown) => log('info', scope, message, data),
  debug: (scope: string, message: string, data?: unknown) => log('debug', scope, message, data),
  trace: (scope: string, message: string, data?: unknown) => log('trace', scope, message, data),
  llm: logLlm,
}
