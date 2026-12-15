import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { parseOptions, stringOption, worldPathsFromOptions } from '../src/cli/options.ts'
import { dayFileName } from '../src/utils/format.ts'
import { loadWorldBundle } from '../src/world/loadWorldBundle.ts'
import { validateWorldCheckpoint } from '../src/world/worldGit.ts'

const args = parseOptions(process.argv.slice(2))
const paths = worldPathsFromOptions(args)
const dest = path.resolve(stringOption(args, 'output', true)!)
const { world } = await loadWorldBundle(paths)
await validateWorldCheckpoint(paths, world)
const { day, year, season, dayOfSeason, weather, residents, places, relationships, history } = world
for (const dir of ['reports', 'portraits', 'art']) await mkdir(path.join(dest, dir), { recursive: true })
for (const resident of residents) {
  if (!/^[a-z0-9_-]+$/.test(resident.id)) throw Error('Invalid portrait ID')
  const ref = path.join(paths.assets, 'characters', resident.id, 'ref.png')
  if (existsSync(ref)) await copyFile(ref, path.join(dest, 'portraits', resident.id + '.png'))
}
const stories = []
for (const event of history) {
  const file = dayFileName(event.day, 'md')
  const raw = await readFile(path.join(paths.reports, file))
  const target = path.join(dest, 'reports', file)
  if (existsSync(target) && !(await readFile(target)).equals(raw)) throw Error('Published story changed: ' + file)
  if (!existsSync(target)) await writeFile(target, raw, { flag: 'wx' })
  stories.push({ day: event.day, title: event.title, weather: event.weather, file })
}
const town = { day, year, season, dayOfSeason, weather, residents, places, relationships, stories }
await writeFile(path.join(dest, 'town.json'), JSON.stringify(town, null, 2) + '\n')
