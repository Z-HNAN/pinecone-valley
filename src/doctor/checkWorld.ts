import { access, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { loadWorldBundle } from '../world/loadWorldBundle.ts'
import type { WorldPaths } from '../world/paths.ts'
import { getWorldGitStatus, validateWorldCheckpoint } from '../world/worldGit.ts'
import { loadAutomationState } from '../automation/worldAutomation.ts'
import { dayFileName } from '../utils/format.ts'

export type DoctorFinding = {
  level: 'error' | 'warning' | 'info'
  message: string
  remedy?: string
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

async function nonempty(filePath: string): Promise<boolean> {
  try {
    return Boolean((await readFile(filePath, 'utf8')).trim())
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

async function validPng(filePath: string): Promise<boolean> {
  try {
    const file = await readFile(filePath)
    return file.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

export async function checkWorld(paths: WorldPaths): Promise<DoctorFinding[]> {
  const findings: DoctorFinding[] = []
  let bundle
  try {
    bundle = await loadWorldBundle(paths)
  } catch (error) {
    return [{ level: 'error', message: `世界基础文件无效：${String(error)}`, remedy: '检查 manifest.json、lore/world.md 与 state/world.json。' }]
  }
  const { world } = bundle
  findings.push({ level: 'info', message: `世界第 ${world.day} 天；${world.residents.length} 位居民、${world.places.length} 个地点。` })

  try {
    const git = await getWorldGitStatus(paths.root)
    if (!git.initialized) findings.push({ level: 'error', message: '缺少 World 独立 Git 仓库。', remedy: '先运行 world:git-init，再推进世界。' })
    else if (git.dirty) findings.push({ level: 'info', message: 'World Git 有未提交内容；这是生成当天后的正常状态，下次推进前会提交检查点。' })
  } catch (error) {
    findings.push({ level: 'error', message: `World Git 检查失败：${String(error)}` })
  }

  try {
    const automation = await loadAutomationState(paths)
    if (automation.lastCompletedDay !== world.day) {
      findings.push({ level: 'error', message: `自动化记录为第 ${automation.lastCompletedDay} 天，但世界是第 ${world.day} 天。`, remedy: '停止推进，核对 runs/automation.json 与最近的快照；不要直接运行底层 npm run day。' })
    }
    if (automation.status === 'waiting_note') {
      findings.push({ level: 'info', message: '世界正等待 Note 决策。', remedy: '执行 ./note.sh status，随后由人或 Agent 采纳、跳过或重生成。' })
    } else if (automation.status === 'completed') {
      findings.push({ level: 'info', message: '世界已达到配置的世界日上限，不会继续自动推进。' })
    }
  } catch (error) {
    findings.push({ level: 'warning', message: `自动化记录不可用：${String(error)}`, remedy: '若这是非部署 World 可忽略；部署 World 应检查 runs/automation.json。' })
  }

  for (const lock of ['.automation-lock', '.day-lock']) {
    if (await exists(path.join(paths.runs, lock))) {
      findings.push({ level: 'warning', message: `检测到 runs/${lock}。`, remedy: '先确认没有运行中的进程；不要直接删除仍在使用的锁。' })
    }
  }
  if (await exists(path.join(paths.runs, 'pending-day.json'))) {
    findings.push({ level: 'warning', message: '检测到中断写入日志。', remedy: '先确认没有运行中的进程；下次 run.sh 会尝试恢复，不要手工覆盖世界状态。' })
  }

  for (const resident of world.residents) {
    const root = path.join(paths.assets, 'characters', resident.id)
    if (!await nonempty(path.join(root, 'profile.md'))) {
      findings.push({ level: 'error', message: `居民 ${resident.id} 缺少非空的 assets/illustration/characters/${resident.id}/profile.md。`, remedy: '由 Agent 根据居民设定补写视觉资料。' })
    }
    if (!await validPng(path.join(root, 'ref.png'))) {
      findings.push({ level: 'error', message: `居民 ${resident.id} 缺少有效的 assets/illustration/characters/${resident.id}/ref.png。`, remedy: '由可生图 Agent 生成参考图并放入该路径。' })
    }
  }
  for (const place of world.places) {
    const file = path.join(paths.assets, 'locations', place.id, 'profile.md')
    if (!await nonempty(file)) {
      findings.push({ level: 'error', message: `地点 ${place.id} 缺少非空的 assets/illustration/locations/${place.id}/profile.md。`, remedy: '根据地点描述补写；再补生成缺失的插画说明。' })
    }
  }

  if (world.note?.type === 'new_place') {
    const place = (world.note.payload as { place: { id: string } }).place
    if (!await nonempty(path.join(paths.assets, 'locations', place.id, 'profile.md'))) {
      findings.push({ level: 'error', message: `待加入地点 ${place.id} 缺少视觉资料。`, remedy: `补齐 assets/illustration/locations/${place.id}/profile.md，再推进到 Note 生效日。` })
    }
  }
  if (world.note?.type === 'new_resident') {
    const resident = (world.note.payload as { resident: { id: string } }).resident
    const root = path.join(paths.assets, 'characters', resident.id)
    if (!await nonempty(path.join(root, 'profile.md')) || !await validPng(path.join(root, 'ref.png'))) {
      findings.push({ level: 'error', message: `待加入居民 ${resident.id} 的视觉资料不完整。`, remedy: `补齐 assets/illustration/characters/${resident.id}/profile.md 和 ref.png，再推进到 Note 生效日。` })
    }
  }

  try {
    await validateWorldCheckpoint(paths, world)
  } catch (error) {
    findings.push({ level: 'error', message: `最新世界检查点不一致：${String(error)}`, remedy: '检查 state/world.json、对应日报与快照；暂停推进。' })
  }

  for (let day = 1; day <= world.day; day += 1) {
    const name = dayFileName(day, 'md')
    if (!await nonempty(path.join(paths.reports, name))) {
      findings.push({ level: 'error', message: `缺少或空白日报：reports/${name}。`, remedy: '核对对应快照和 World Git，避免继续推进。' })
    }
    if (!await exists(path.join(paths.snapshots, dayFileName(day, 'json')))) {
      findings.push({ level: 'error', message: `缺少快照：snapshots/${dayFileName(day, 'json')}。`, remedy: '核对 World Git，避免继续推进。' })
    }
    if (!await nonempty(path.join(paths.dailyIllustrations, name))) {
      findings.push({ level: 'warning', message: `缺少插画说明：daily-illustrations/${name}。`, remedy: `补齐素材后运行 art-brief --day ${day}；不需要重跑世界日。` })
    }
  }

  try {
    if (!(await stat(paths.lore)).isFile()) findings.push({ level: 'error', message: '世界 lore 不是文件。' })
  } catch (error) {
    findings.push({ level: 'error', message: `世界 lore 检查失败：${String(error)}` })
  }
  return findings
}
