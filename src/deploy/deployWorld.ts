import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { chmod, cp, lstat, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { initializeAutomation } from '../automation/worldAutomation.ts'
import { loadWorld } from '../data/loadWorld.ts'
import { initializeWorld } from '../world/initWorld.ts'
import { validateContentId } from '../world/paths.ts'
import { checkpointBeforeAdvance } from '../world/worldGit.ts'

const execFileAsync = promisify(execFile)

export type Deployment = {
  target: string
  worldId: string
  worldRoot: string
  seedStatus: string
}

function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`
}

function runScript(nodeBinary: string): string {
  return `#!/usr/bin/env bash
set -euo pipefail

# Edit only these two values to change this World's cadence.
RUN_EVERY_HOURS=1
NOTE_AFTER_WORLD_DAYS=10
MAX_WORLD_DAYS=40
NODE_BINARY=${shellQuote(nodeBinary)}

if [ "$#" -gt 1 ] || { [ "$#" -eq 1 ] && [ "$1" != "--force" ]; }; then
  printf '%s\n' 'Usage: ./run.sh [--force]' >&2
  exit 2
fi

WORLD_DIR="$(CDPATH= cd -- "$(dirname -- "\${BASH_SOURCE[0]}")" && pwd -P)"
DEPLOY_DIR="$(CDPATH= cd -- "$WORLD_DIR/../../.." && pwd -P)"
export PINECONE_DATA_ROOT="$DEPLOY_DIR/data"
export PINECONE_WORLD_ID="$(basename -- "$WORLD_DIR")"
export PINECONE_SECRETS_FILE="$DEPLOY_DIR/private/deepseek.env"
export LLM_MODE=real
exec "$NODE_BINARY" --experimental-strip-types "$DEPLOY_DIR/app/scripts/world-tick.ts" \\
  --data-root "$PINECONE_DATA_ROOT" --world "$PINECONE_WORLD_ID" \\
  --every-hours "$RUN_EVERY_HOURS" --note-after-days "$NOTE_AFTER_WORLD_DAYS" \\
  --max-days "$MAX_WORLD_DAYS" "${'$'}@"
`
}

function noteScript(nodeBinary: string): string {
  return `#!/usr/bin/env bash
set -euo pipefail
NODE_BINARY=${shellQuote(nodeBinary)}
WORLD_DIR="$(CDPATH= cd -- "$(dirname -- "\${BASH_SOURCE[0]}")" && pwd -P)"
DEPLOY_DIR="$(CDPATH= cd -- "$WORLD_DIR/../../.." && pwd -P)"
export PINECONE_DATA_ROOT="$DEPLOY_DIR/data"
export PINECONE_WORLD_ID="$(basename -- "$WORLD_DIR")"
export PINECONE_SECRETS_FILE="$DEPLOY_DIR/private/deepseek.env"
export LLM_MODE=real
exec "$NODE_BINARY" --experimental-strip-types "$DEPLOY_DIR/app/scripts/world-note.ts" "${'$'}@"
`
}

function doctorScript(nodeBinary: string): string {
  return `#!/usr/bin/env bash
set -euo pipefail
NODE_BINARY=${shellQuote(nodeBinary)}
WORLD_DIR="$(CDPATH= cd -- "$(dirname -- "\${BASH_SOURCE[0]}")" && pwd -P)"
DEPLOY_DIR="$(CDPATH= cd -- "$WORLD_DIR/../../.." && pwd -P)"
exec "$NODE_BINARY" --experimental-strip-types "$DEPLOY_DIR/app/scripts/world-doctor.ts" \\
  --data-root "$DEPLOY_DIR/data" --world "$(basename -- "$WORLD_DIR")"
`
}

function noteAgentScript(nodeBinary: string, codexBinary: string): string {
  return `#!/usr/bin/env bash
set -euo pipefail
NODE_BINARY=${shellQuote(nodeBinary)}
CODEX_BINARY=${shellQuote(codexBinary)}
WORLD_DIR="$(CDPATH= cd -- "$(dirname -- "\${BASH_SOURCE[0]}")" && pwd -P)"
DEPLOY_DIR="$(CDPATH= cd -- "$WORLD_DIR/../../.." && pwd -P)"
AUTOMATION_FILE="$WORLD_DIR/runs/automation.json"
if [ -d "$WORLD_DIR/runs/.automation-lock" ]; then exit 0; fi
STATUS="$("$NODE_BINARY" -p "JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).status" "$AUTOMATION_FILE")"
if [ "$STATUS" != "waiting_note" ]; then exit 0; fi
exec 9>"$DEPLOY_DIR/.note-agent.lock"
flock -n 9 || exit 0
if [ -d "$WORLD_DIR/runs/.automation-lock" ]; then exit 0; fi
STATUS="$("$NODE_BINARY" -p "JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).status" "$AUTOMATION_FILE")"
if [ "$STATUS" != "waiting_note" ]; then exit 0; fi
"$CODEX_BINARY" exec --ephemeral --sandbox workspace-write --cd "$WORLD_DIR" \\
  "You are the Note reviewer for this one Pinecone Valley World. Read OPERATIONS.md, run ./note.sh status and ./doctor.sh, then choose one of the three candidates that best supports a gentle, varied daily world. If all are unsuitable, use ./note.sh skip. For a new place, review the generated location profile after approval; for a new resident, first generate a genuine PNG reference image with an image-capable tool, save it inside this World, and approve with --ref-image. If image generation is unavailable, choose another suitable candidate or skip; never fake a PNG. Use ./note.sh approve exactly once. Run ./doctor.sh after the decision and report the choice, assets, and any warnings. Do not run run.sh, npm run day, or DeepSeek directly; do not read private/deepseek.env, change scheduler settings, edit app code, or leave this World directory. Do not overwrite existing assets or alter prior reports."
`
}

function operationsText(worldId: string): string {
  return `# ${worldId} 运行说明

此目录是独立 World Git 仓库。上级部署目录另有 app/（固定代码版本）和 private/deepseek.env（密钥，不在 Git 中）。

## 定时运行

让系统定时器每 5 分钟调用本目录的 \`run.sh\` 检查一次。脚本开头的 \`RUN_EVERY_HOURS=1\` 表示距上次成功推进至少一小时才运行；\`NOTE_AFTER_WORLD_DAYS=10\` 表示每十个世界日进入 Note 审阅；\`MAX_WORLD_DAYS=40\` 表示第 40 天完成后停止推进且不再生成 Note。这样不会因整点的几秒误差少运行一次；实际推进可能晚约 5 分钟。每次调用最多推进一天；不会补跑错过的小时。第一次调用会立即推进第一天。

\`run.sh\` 返回非零表示失败，需要检查输出；失败不算成功世界日。不要在多台机器上同时运行同一世界。

## Note 审阅

到关卡后 \`run.sh\` 暂停推进并生成三条候选。人在本目录运行 \`./note.sh\` 交互查看；Agent 可使用：

\`\`\`bash
./note.sh status
./note.sh approve 1   # 接受第 1 条；还可选 2、3
./note.sh skip        # 本轮不加入 Note，按 run.sh 的间隔再审阅
./note.sh retry       # 保持暂停，重生成候选；旧候选留档
./doctor.sh            # 只读检查世界状态、素材与缺失的插画说明
\`\`\`

接受后不会立即推进；下一次到点时恢复，Note 随后逐渐融入。Note 候选生成失败时世界保持暂停，可查看错误并用 \`./note.sh retry\` 重试。

可由外部定时器每 10 分钟调用 \`note-agent.sh\`。它只在等待 Note 时启动一次 Codex CLI，让 Codex 读取候选、择一采纳或跳过，并由可生图工具准备新居民参考图；独立锁防止重叠执行。需事先确认 Codex CLI 已登录、允许在此 World 写入，并查看首次运行日志。它不负责推进世界日。

采纳新地点时自动补齐地点 \`profile.md\`；采纳新居民前，先由可生图 Agent 生成角色参考图，再执行 \`./note.sh approve N --ref-image <png>\`。采纳命令会补齐人物 \`profile.md\` 并把参考图复制到 World 的 \`ref.png\`，不会调用 DeepSeek 生图。已有资料不会被覆盖。\`doctor.sh\` 只检查、不修改；若提示缺少插画说明，可在补齐素材后使用 \`art-brief --day N\` 补生成。

关闭外部定时器后，如需人工连续推进，可每次运行 \`./run.sh --force\`：它只跳过真实时间间隔，每次仍最多推进一天并更新自动化状态；不能越过 Note 审阅关卡。不要直接调用底层 \`npm run day\` 绕过调度状态。

## 数据与维护

\`state/world.json\` 保存世界日，\`runs/automation.json\` 保存上次成功运行时间和 Note 关卡。运行脚本不靠进程内存计数。\`reports/\`、\`snapshots/\` 是每日产物。世界数据、脚本和调度状态由此目录的 Git 管理；密钥和 app 代码不在此 Git 中。

更换密钥须单独更新上级 \`private/deepseek.env\`，权限保持 600。移动部署目录后须更新外部定时器中的脚本路径。不要手动修改调度状态来强行补跑；需要回退世界时先停定时器，并同时检查日报、快照、Git 和调度状态。
`
}

async function sourceRevision(sourceRoot: string): Promise<{ commit: string | null; dirty: boolean | null }> {
  try {
    const [head, status] = await Promise.all([
      execFileAsync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD']),
      execFileAsync('git', ['-C', sourceRoot, 'status', '--porcelain=v1', '--untracked-files=all']),
    ])
    return { commit: head.stdout.trim(), dirty: Boolean(status.stdout.trim()) }
  } catch {
    return { commit: null, dirty: null }
  }
}

async function copyRuntime(sourceRoot: string, destination: string, seedId: string): Promise<void> {
  await mkdir(destination, { recursive: true })
  await Promise.all([
    cp(path.join(sourceRoot, 'src'), path.join(destination, 'src'), { recursive: true }),
    cp(path.join(sourceRoot, 'scripts'), path.join(destination, 'scripts'), { recursive: true }),
    cp(path.join(sourceRoot, 'seeds', seedId), path.join(destination, 'seeds', seedId), { recursive: true }),
    cp(path.join(sourceRoot, 'package.json'), path.join(destination, 'package.json')),
    cp(path.join(sourceRoot, 'README.md'), path.join(destination, 'README.md')),
  ])
}

export async function deployWorld(options: {
  sourceRoot: string
  seedId: string
  secretsFile: string
  target: string
}): Promise<Deployment> {
  const sourceRoot = path.resolve(options.sourceRoot)
  const target = path.resolve(options.target)
  const worldId = validateContentId(path.basename(target), 'deployment directory / world ID')
  const seedId = validateContentId(options.seedId, 'seed ID')
  if (target === sourceRoot || sourceRoot.startsWith(`${target}${path.sep}`)) {
    throw new Error('Deployment target cannot contain the source project')
  }
  try {
    await lstat(target)
    throw new Error(`Deployment target already exists: ${target}`)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  const secretSource = path.resolve(options.secretsFile)
  if (!(await stat(secretSource)).isFile()) throw new Error('Secrets source must be a regular file')
  const secretText = await readFile(secretSource, 'utf8')
  if (!/^DEEPSEEK_API_KEY=\S+/m.test(secretText)) {
    throw new Error('Secrets file must contain a non-empty DEEPSEEK_API_KEY')
  }

  const staging = path.join(path.dirname(target), `.${worldId}.deploy-${randomUUID()}`)
  await mkdir(path.dirname(target), { recursive: true })
  try {
    await mkdir(staging, { mode: 0o700 })
    await copyRuntime(sourceRoot, path.join(staging, 'app'), seedId)
    const privateDir = path.join(staging, 'private')
    await mkdir(privateDir, { mode: 0o700 })
    await cp(secretSource, path.join(privateDir, 'deepseek.env'))
    await chmod(path.join(privateDir, 'deepseek.env'), 0o600)
    const { paths, manifest } = await initializeWorld({
      dataRoot: path.join(staging, 'data'),
      seedsRoot: path.join(staging, 'app', 'seeds'),
      seedId,
      worldId,
    })
    await initializeAutomation(paths)
    const runPath = path.join(paths.root, 'run.sh')
    const notePath = path.join(paths.root, 'note.sh')
    const doctorPath = path.join(paths.root, 'doctor.sh')
    const noteAgentPath = path.join(paths.root, 'note-agent.sh')
    let codexBinary = 'codex'
    try {
      codexBinary = (await execFileAsync('which', ['codex'])).stdout.trim() || 'codex'
    } catch { /* The script reports a missing Codex CLI when invoked. */ }
    await writeFile(runPath, runScript(process.execPath), { mode: 0o755, flag: 'wx' })
    await writeFile(notePath, noteScript(process.execPath), { mode: 0o755, flag: 'wx' })
    await writeFile(doctorPath, doctorScript(process.execPath), { mode: 0o755, flag: 'wx' })
    await writeFile(noteAgentPath, noteAgentScript(process.execPath, codexBinary), { mode: 0o755, flag: 'wx' })
    await Promise.all([chmod(runPath, 0o755), chmod(notePath, 0o755), chmod(doctorPath, 0o755), chmod(noteAgentPath, 0o755)])
    await writeFile(path.join(paths.root, 'OPERATIONS.md'), operationsText(worldId), { flag: 'wx' })
    await checkpointBeforeAdvance(paths, await loadWorld(paths.state))
    await writeFile(path.join(staging, 'deployment.json'), `${JSON.stringify({
      formatVersion: 1,
      worldId,
      seedId,
      seedDigest: manifest.seedDigest,
      source: await sourceRevision(sourceRoot),
      createdAt: new Date().toISOString(),
    }, null, 2)}\n`, { flag: 'wx' })
    try {
      await lstat(target)
      throw new Error(`Deployment target appeared while preparing: ${target}`)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
    await rename(staging, target)
    return { target, worldId, worldRoot: path.join(target, 'data', 'worlds', worldId), seedStatus: manifest.seedStatus }
  } catch (error) {
    await rm(staging, { recursive: true, force: true })
    throw error
  }
}
