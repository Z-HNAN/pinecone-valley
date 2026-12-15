import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { saveDailyIllustrationBrief } from '../art/saveDailyIllustrationBrief.ts'
import { projectRoot } from '../utils/path.ts'
import { initializeWorld } from '../world/initWorld.ts'
import { runDay } from './runDay.ts'

test('a mock day saves a fixed report header and a reusable illustration brief, but no image', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-illustration-day-'))
  const previousMode = process.env.LLM_MODE
  process.env.LLM_MODE = 'mock'
  try {
    const { paths } = await initializeWorld({
      dataRoot,
      seedsRoot: path.join(projectRoot, 'seeds'),
      seedId: 'pinecone-starter-v1',
      worldId: 'illustration-test',
    })
    const result = await runDay({ paths, random: () => 0.5 })
    const report = await readFile(path.join(paths.reports, 'day-001.md'), 'utf8')
    const briefPath = path.join(paths.dailyIllustrations, 'day-001.md')
    const brief = await readFile(briefPath, 'utf8')

    assert.match(report, /^# 松果谷日报\n\n第 1 年，春季第 1 日 · 天气：[^\n]+\n\n## /)
    assert.equal(result.saved.illustrationBriefPath, 'daily-illustrations/day-001.md')
    assert.match(brief, /^# 第 1 天插画/)
    assert.match(brief, /daily-illustrations\/day-001\.png/)
    assert.ok(brief.includes(report.trim()))
    assert.match(brief, /assets\/illustration\/characters\/[a-z]+\/ref\.png/)
    assert.match(brief, /## 全局画风/)
    await assert.rejects(access(path.join(paths.dailyIllustrations, 'day-001.png')), /ENOENT/)

    const again = await saveDailyIllustrationBrief(paths, 1)
    assert.deepEqual(again, { path: 'daily-illustrations/day-001.md', created: false })
    assert.equal(await readFile(briefPath, 'utf8'), brief)

    await writeFile(path.join(paths.reports, 'day-001.md'), '## 另一个故事\n\n重新生成的正文。\n')
    await assert.rejects(saveDailyIllustrationBrief(paths, 1), /no longer matches/)
    assert.equal(await readFile(briefPath, 'utf8'), brief)
  } finally {
    if (previousMode === undefined) delete process.env.LLM_MODE
    else process.env.LLM_MODE = previousMode
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('missing visual assets do not stop the text day', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-illustration-missing-'))
  const previousMode = process.env.LLM_MODE
  process.env.LLM_MODE = 'mock'
  try {
    const { paths } = await initializeWorld({
      dataRoot,
      seedsRoot: path.join(projectRoot, 'seeds'),
      seedId: 'pinecone-starter-v1',
      worldId: 'missing-visual-test',
    })
    for (const id of ['momo', 'lina', 'otto']) {
      await rm(path.join(paths.assets, 'characters', id, 'ref.png'))
    }

    const result = await runDay({ paths, random: () => 0.5 })
    assert.equal(result.world.day, 1)
    assert.equal(result.saved.illustrationBriefPath, null)
    await access(path.join(paths.reports, 'day-001.md'))
    await assert.rejects(access(path.join(paths.dailyIllustrations, 'day-001.md')), /ENOENT/)
  } finally {
    if (previousMode === undefined) delete process.env.LLM_MODE
    else process.env.LLM_MODE = previousMode
    await rm(dataRoot, { recursive: true, force: true })
  }
})
