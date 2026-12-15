import { parseOptions, worldPathsFromOptions } from '../src/cli/options.ts'
import { checkWorld } from '../src/doctor/checkWorld.ts'

try {
  const paths = worldPathsFromOptions(parseOptions(process.argv.slice(2)))
  const findings = await checkWorld(paths)
  for (const finding of findings) {
    const label = finding.level === 'error' ? '错误' : finding.level === 'warning' ? '提醒' : '信息'
    console.log(`[${label}] ${finding.message}`)
    if (finding.remedy) console.log(`  建议：${finding.remedy}`)
  }
  if (!findings.some((finding) => finding.level !== 'info')) console.log('基础检查通过。')
  if (findings.some((finding) => finding.level === 'error')) process.exitCode = 1
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
