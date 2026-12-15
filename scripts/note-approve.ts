import { parseOptions, stringOption, worldPathsFromOptions } from '../src/cli/options.ts'
import { approveNote } from '../src/notes/noteProposal.ts'

const options = parseOptions(process.argv.slice(2))
const paths = worldPathsFromOptions(options)
const index = Number(stringOption(options, 'index', true))
const approval = await approveNote(paths, index, { refImagePath: stringOption(options, 'ref-image') })
console.log(`已批准候选 ${approval.index}：${approval.note.title}。下一次 day 将载入它；当前日状态与快照不变。`)
