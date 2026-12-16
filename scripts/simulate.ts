import { execFileSync } from 'node:child_process'
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { parseOptions, stringOption } from '../src/cli/options.ts'
import { loadWorld } from '../src/data/loadWorld.ts'
import { runDay } from '../src/runner/runDay.ts'
import { initializeWorld } from '../src/world/initWorld.ts'
import { resolveWorldPaths } from '../src/world/paths.ts'
import { validateWorldCheckpoint } from '../src/world/worldGit.ts'

const args = parseOptions(process.argv.slice(2))
const seed = stringOption(args, 'seed')
const source = stringOption(args, 'from-world')
const ref = stringOption(args, 'ref') ?? 'HEAD'
const days = Number(stringOption(args, 'days') ?? 1)
if (!!seed === !!source || (seed && args.ref) || !Number.isSafeInteger(days) || days < 1 ||
  (stringOption(args, 'mode') ?? 'mock') !== 'mock') {
  throw Error('Choose --seed ID or --from-world PATH [--ref COMMIT], --days N, mock only')
}
process.env.LLM_MODE = 'mock'
const root = await mkdtemp(path.join(tmpdir(), 'valley-'))
try {
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  let paths
  let commit
  if (source) {
    const repo = path.resolve(source)
    commit = git(repo, 'rev-parse', '--verify', '--end-of-options', ref + '^{commit}')
    const id = JSON.parse(git(repo, 'show', commit + ':manifest.json')).worldId
    paths = resolveWorldPaths(root, id)
    await mkdir(path.dirname(paths.root))
    // A fresh repo has neither the original push URL nor its checkout credentials.
    git(root, 'init', '-q', 'copy')
    const copy = path.join(root, 'copy')
    git(copy, 'fetch', '-q', '--depth=1', '--no-tags', repo, commit)
    git(copy, 'checkout', '-q', '--detach', 'FETCH_HEAD')
    await rename(copy, paths.root)
  } else {
    paths = (await initializeWorld({ dataRoot: root, worldId: 'simulation', seedId: seed!,
      seedsRoot: path.join(import.meta.dirname, '../seeds') })).paths
  }
  const initial = await loadWorld(paths.state)
  const events: Record<string, number> = {}
  for (let i = 1; i <= days; i++) {
    const { world, event } = await runDay({ paths, random: () => 0.5 })
    if (world.day !== initial.day + i || world.history.length !== initial.history.length + i)
      throw Error('Unexpected progression')
    await validateWorldCheckpoint(paths, await loadWorld(paths.state))
    events[event.type] = (events[event.type] ?? 0) + 1
  }
  console.log(JSON.stringify({ seed, commit, start: initial.day, end: initial.day + days, events }))
} finally {
  await rm(root, { recursive: true, force: true })
}
