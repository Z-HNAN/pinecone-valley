import { buildNoteGeneratorPrompt } from '../src/notes/buildNoteGeneratorPrompt.ts'
import { parseOptions, worldPathsFromOptions } from '../src/cli/options.ts'
import { loadWorldBundle } from '../src/world/loadWorldBundle.ts'

const paths = worldPathsFromOptions(parseOptions(process.argv.slice(2)))
const { world, lore } = await loadWorldBundle(paths)
console.log(buildNoteGeneratorPrompt(world, lore))
