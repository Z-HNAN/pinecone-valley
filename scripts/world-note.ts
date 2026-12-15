import { createInterface } from 'node:readline/promises'
import { parseOptions, worldPathsFromOptions } from '../src/cli/options.ts'
import { loadAutomationState, reviewNote } from '../src/automation/worldAutomation.ts'
import { loadNoteProposal } from '../src/notes/noteProposal.ts'
import { loadWorld } from '../src/data/loadWorld.ts'

function printCandidates(proposal: Awaited<ReturnType<typeof loadNoteProposal>>): void {
  if (proposal === null) {
    console.log('候选尚未生成；可以执行 ./note.sh retry。')
    return
  }
  for (const [index, candidate] of proposal.candidates.entries()) {
    console.log(`\n${index + 1}. ${candidate.name}（${candidate.note.type}）`)
    console.log(`   原因：${candidate.reason}`)
    console.log(`   内容：${candidate.note.content}`)
    console.log(`   目标世界日：${candidate.note.targetDay}`)
    console.log(`   变更：${JSON.stringify(candidate.note.payload)}`)
    if (candidate.note.type === 'new_place') {
      console.log('   素材：采纳时自动建立地点 profile.md；可由 Agent 审阅、润色。')
    } else if (candidate.note.type === 'new_resident') {
      console.log('   素材：先由可生图 Agent 生成角色 ref.png，再执行 ./note.sh approve N --ref-image <png>；采纳时自动建立 profile.md。')
    }
  }
}

async function main(): Promise<void> {
  const [command = 'review', ...rest] = process.argv.slice(2)
  if (!['review', 'status', 'approve', 'skip', 'retry'].includes(command)) {
    throw new Error('用法：./note.sh [status | approve 1|2|3 [--ref-image <png>] | skip | retry]')
  }
  const paths = worldPathsFromOptions(parseOptions([
    '--data-root', process.env.PINECONE_DATA_ROOT ?? '',
    '--world', process.env.PINECONE_WORLD_ID ?? '',
  ]))
  const state = await loadAutomationState(paths)
  const world = await loadWorld(paths.state)
  console.log(`世界第 ${world.day} 天；状态：${state.status === 'waiting_note' ? '等待 Note 决策' : '运行中'}`)
  if (command === 'status' || command === 'review') {
    if (state.status === 'waiting_note') printCandidates(await loadNoteProposal(paths))
    if (command === 'status' || state.status !== 'waiting_note') return
    if (!process.stdin.isTTY) throw new Error('非交互环境请使用 ./note.sh approve 1|2|3、skip 或 retry')
    const terminal = createInterface({ input: process.stdin, output: process.stdout })
    try {
      const answer = (await terminal.question('\n选择 1–3 接受，r 重生成，s 跳过（回车取消）：')).trim().toLowerCase()
      if (!answer) return
      const action = answer === 'r' ? 'retry' : answer === 's' ? 'skip' : 'approve'
      const choice = action === 'approve' ? Number(answer) : undefined
      if (action === 'approve' && ![1, 2, 3].includes(choice!)) throw new Error('只能输入 1、2、3、r 或 s')
      let refImagePath: string | undefined
      if (action === 'approve') {
        const candidate = (await loadNoteProposal(paths))?.candidates[choice! - 1]
        if (candidate?.note.type === 'new_resident') {
          refImagePath = (await terminal.question('新居民参考图 PNG 路径（先用可生图 Agent 生成）：')).trim()
          if (!refImagePath) throw new Error('新居民必须提供参考图 PNG 路径')
        }
      }
      const confirm = (await terminal.question(`确认${action === 'approve' ? `接受候选 ${choice}` : action === 'skip' ? '跳过本轮' : '重生成候选'}？输入 yes：`)).trim().toLowerCase()
      if (confirm !== 'yes') return
      await reviewNote(paths, action, choice, { refImagePath })
    } finally {
      terminal.close()
    }
  } else {
    if (command !== 'approve' && command !== 'skip' && command !== 'retry') throw new Error('Unknown Note action')
    if (command === 'approve' && (!['1', '2', '3'].includes(rest[0]!)
      || (rest.length !== 1 && (rest.length !== 3 || rest[1] !== '--ref-image' || !rest[2])))) {
      throw new Error('用法：./note.sh approve 1|2|3 [--ref-image <png>]')
    }
    if (command !== 'approve' && rest.length > 0) throw new Error(`./note.sh ${command} 不接受额外参数`)
    await reviewNote(paths, command, command === 'approve' ? Number(rest[0]) : undefined,
      { refImagePath: command === 'approve' ? rest[2] : undefined })
  }
  console.log(command === 'retry' ? '候选已重生成，世界继续等待决策。' : '决策已保存；下一次到点后世界将继续运行。')
}

try {
  await main()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
