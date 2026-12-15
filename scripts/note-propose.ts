import { parseOptions, worldPathsFromOptions } from '../src/cli/options.ts'
import { proposeNotes } from '../src/notes/noteProposal.ts'

const paths = worldPathsFromOptions(parseOptions(process.argv.slice(2)))
const proposal = await proposeNotes(paths)
console.log(JSON.stringify(proposal, null, 2))
console.log('候选已写入 World；请人工审阅后再用 note:approve --index 0|1|2 批准。')
