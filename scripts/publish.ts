import { copyFile, cp, lstat, mkdir, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { parseOptions, stringOption, worldPathsFromOptions } from '../src/cli/options.ts'
import { dayFileName } from '../src/utils/format.ts'
import { loadWorldBundle } from '../src/world/loadWorldBundle.ts'
import { validateWorldCheckpoint } from '../src/world/worldGit.ts'

import { observances } from '../src/story/calendar.ts'

const args = parseOptions(process.argv.slice(2))
const paths = worldPathsFromOptions(args)
const dest = path.resolve(stringOption(args, 'output', true)!)
await mkdir(path.dirname(dest), { recursive: true })
await mkdir(dest)
await cp(path.join(import.meta.dirname, '../site'), dest, { recursive: true })
await copyFile(path.join(import.meta.dirname, '../logo.png'), path.join(dest, 'logo.png'))
const art: string[] = []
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
  const png = dayFileName(event.day, 'png')
  const image = path.join(paths.dailyIllustrations, png)
  if (existsSync(image)) {
    if (!(await lstat(image)).isFile()) throw Error('Invalid illustration: ' + png)
    await copyFile(image, path.join(dest, 'art', png))
    art.push(png)
  }
  const target = path.join(dest, 'reports', file)
  await writeFile(target, raw, { flag: 'wx' })
  stories.push({ day: event.day, title: event.title, weather: event.weather, residentIds: event.residentIds, placeIds: event.placeIds, file })
}
const festivals = Object.values(observances).map(({ day, name, custom }) => ({ day, name, custom }))
const town = { festivals, day, year, season, dayOfSeason, weather, residents, places, relationships, stories }
await writeFile(path.join(dest, 'town.json'), JSON.stringify(town, null, 2) + '\n')

await writeFile(path.join(dest, 'art.txt'), art.join('\n'))
