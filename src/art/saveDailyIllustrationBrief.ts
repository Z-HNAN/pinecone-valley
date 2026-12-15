import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { dayFileName } from '../utils/format.ts'
import type { WorldPaths } from '../world/paths.ts'
import { buildDailyArtPrompt } from './buildDailyArtPrompt.ts'
import { loadDailyArtInputFromReport } from './loadDailyArtInputFromReport.ts'

export async function saveDailyIllustrationBrief(
  paths: WorldPaths,
  day: number,
): Promise<{ path: string; created: boolean }> {
  if (!Number.isInteger(day) || day < 1) throw new Error('Illustration day must be a positive integer')
  const relativePath = path.join('daily-illustrations', dayFileName(day, 'md'))
  const filePath = path.join(paths.root, relativePath)
  const reportPath = path.join(paths.reports, dayFileName(day, 'md'))

  try {
    const [existing, report] = await Promise.all([
      readFile(filePath, 'utf8'),
      readFile(reportPath, 'utf8'),
    ])
    if (!existing.includes(report.trim())) {
      throw new Error(`Existing illustration brief no longer matches reports/${dayFileName(day, 'md')}; review it before continuing`)
    }
    return { path: relativePath, created: false }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }

  const input = await loadDailyArtInputFromReport(
    reportPath,
    { worldRoot: paths.root },
  )
  const { prompt } = await buildDailyArtPrompt(input, { worldRoot: paths.root })
  const imagePath = path.join('daily-illustrations', dayFileName(day, 'png'))
  const brief = `# 第 ${day} 天插画

请将完成的图片保存为 World 根目录下的 ${imagePath}。下面是完整的生图指令；可以让本地 Agent 读取参考图，也可以将本文件全文交给生图模型并手动上传所列图片。

${prompt}
`

  await mkdir(paths.dailyIllustrations, { recursive: true })
  try {
    await writeFile(filePath, brief, { encoding: 'utf8', flag: 'wx' })
    return { path: relativePath, created: true }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    return { path: relativePath, created: false }
  }
}
