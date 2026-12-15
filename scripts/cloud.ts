import { appendFile } from 'node:fs/promises'
import path from 'node:path'
import { cloudStep, inbox } from '../src/automation/cloud.ts'
import { initializeAutomation } from '../src/automation/worldAutomation.ts'
import { parseOptions, stringOption, worldPathsFromOptions } from '../src/cli/options.ts'
import { proposeNotes } from '../src/notes/noteProposal.ts'
import { initializeWorld } from '../src/world/initWorld.ts'
import { projectRoot } from '../src/utils/path.ts'

const args = parseOptions(process.argv.slice(2))
const paths = worldPathsFromOptions(args)
const action = stringOption(args, 'action', true)!
const env = process.env
if (action === 'init') {
  await initializeWorld({ ...paths, seedsRoot: path.join(projectRoot, 'seeds'), seedId: stringOption(args, 'seed', true)! })
  await initializeAutomation(paths)
} else if (action !== 'status') {
  const scheduled = env.PINECONE_SCHEDULED === 'true'
  await cloudStep({
    force: scheduled && action === 'tick',
    propose: async selected => {
      try {
        await proposeNotes(selected)
      } catch (error) {
        if ((await inbox(selected)).proposal) throw error
        console.error('候选生成失败，已暂停。可选择 retry 或 skip。')
      }
    },
    paths, everyHours: Number(env.RUN_EVERY_HOURS ?? 24),
    noteAfterDays: Number(env.NOTE_AFTER_WORLD_DAYS ?? 10),
    stopAfterDays: scheduled ? undefined : Number(env.MAX_WORLD_DAYS ?? 40),
  }, action, env.REVIEW_TICKET ?? '', Number(env.REVIEW_HOURS ?? 48), env.REVIEW_POLICY ?? 'skip', env.REF_IMAGE)
}
const current = await inbox(paths)
const summary = JSON.stringify(current, null, 2)
if (env.GITHUB_STEP_SUMMARY) {
  const escaped = summary.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  await appendFile(env.GITHUB_STEP_SUMMARY, '<pre>' + escaped + '</pre>\n')
} else console.log(summary)
