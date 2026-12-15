import path from 'node:path'
import { buildDailyArtPrompt } from '../src/art/buildDailyArtPrompt.ts'
import {
  findLatestReportPath,
  loadDailyArtInputFromReport,
} from '../src/art/loadDailyArtInputFromReport.ts'
import { parseOptions, stringOption, worldPathsFromOptions } from '../src/cli/options.ts'
import { loadWorldBundle } from '../src/world/loadWorldBundle.ts'

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2))
  const paths = worldPathsFromOptions(options)
  await loadWorldBundle(paths)
  const reportArgument = stringOption(options, 'report')
  const reportPath = reportArgument
    ? path.resolve(paths.root, reportArgument)
    : await findLatestReportPath(paths.root)
  const reportDisplayPath = path.relative(paths.root, reportPath).split(path.sep).join('/')
  const input = await loadDailyArtInputFromReport(reportPath, { worldRoot: paths.root })
  console.log(`日报：${reportDisplayPath}\n`)
  const result = await buildDailyArtPrompt(input, { worldRoot: paths.root })

  console.log('请按以下顺序上传角色参考图：\n')
  for (const image of result.uploadImages) {
    console.log(`${image.order}. ${image.name}`)
    console.log(`   ${image.imagePath}\n`)
  }
  console.log('---\n')
  console.log('复制以下 Prompt 到 ChatGPT：\n')
  console.log(result.prompt)
}

try {
  await main()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
