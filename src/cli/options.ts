import { resolveDataRoot, resolveWorldPaths, type WorldPaths } from '../world/paths.ts'

export type ParsedOptions = Record<string, string | boolean>

export function parseOptions(args: string[]): ParsedOptions {
  const result: ParsedOptions = {}
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!
    if (!argument.startsWith('--')) throw new Error(`Unexpected argument: ${argument}`)
    const key = argument.slice(2)
    if (!key) throw new Error('Invalid empty option')
    const next = args[index + 1]
    if (next === undefined || next.startsWith('--')) {
      result[key] = true
    } else {
      result[key] = next
      index += 1
    }
  }
  return result
}

export function stringOption(options: ParsedOptions, key: string, required = false): string | undefined {
  const value = options[key]
  if (typeof value === 'boolean') throw new Error(`--${key} requires a value`)
  if (required && value === undefined) throw new Error(`Missing required option: --${key}`)
  return value
}

export function worldPathsFromOptions(options: ParsedOptions): WorldPaths {
  const dataRoot = resolveDataRoot(stringOption(options, 'data-root'))
  const worldId = stringOption(options, 'world', true)!
  return resolveWorldPaths(dataRoot, worldId)
}
