import { parseOptions, stringOption } from '../src/cli/options.ts'
import { deployWorld } from '../src/deploy/deployWorld.ts'
import { projectRoot } from '../src/utils/path.ts'

try {
  const options = parseOptions(process.argv.slice(2))
  const result = await deployWorld({
    sourceRoot: projectRoot,
    seedId: stringOption(options, 'seed', true)!,
    secretsFile: stringOption(options, 'secrets-file', true)!,
    target: stringOption(options, 'world', true)!,
  })
  console.log(`独立世界部署完成：${result.worldId}`)
  console.log(`部署目录：${result.target}`)
  console.log(`运行脚本：${result.worldRoot}/run.sh`)
  console.log(`Note 审阅：${result.worldRoot}/note.sh`)
  console.log(`Codex 接管：${result.worldRoot}/note-agent.sh`)
  console.log(`健康检查：${result.worldRoot}/doctor.sh`)
  console.log('尚未安装系统定时任务；请按 World 的 OPERATIONS.md 设置每小时调用 run.sh。')
  if (result.seedStatus === 'provisional') console.log('提示：所选 Seed 仍是 provisional，不代表正式开镇设定。')
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
