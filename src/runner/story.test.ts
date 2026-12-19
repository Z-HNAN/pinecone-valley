import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { loadWorld } from '../data/loadWorld.ts'
import { activeStory, storyOptions } from '../story/continuity.ts'
import type { DailyEvent, StoryAction } from '../types/world.ts'
import { projectRoot } from '../utils/path.ts'
import { initializeWorld } from '../world/initWorld.ts'
import { validateWorldState } from '../world/validation.ts'
import { runDay } from './runDay.ts'

test('a selected goal survives reload, closes in three days, and adds no model call', async t => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-story-'))
  const env = { ...process.env }
  t.after(async () => {
    for (const key of ['LLM_MODE', 'DEEPSEEK_API_KEY']) {
      if (env[key] === undefined) delete process.env[key]
      else process.env[key] = env[key]
    }
    await rm(dataRoot, { recursive: true, force: true })
  })
  const { paths } = await initializeWorld({
    dataRoot, seedsRoot: path.join(projectRoot, 'seeds'), seedId: 'pinecone-starter-v2', worldId: 'story-test',
  })
  process.env.LLM_MODE = 'mock'
  for (let day = 1; day < 5; day++) await runDay({ paths, random: () => 0 })
  const initial = await loadWorld(paths.state)
  assert.ok(initial.history.every(e => !('story' in e)))
  const plans = initial.residents.map(({ id }) => ({
    residentId: id, placeId: 'bakery', plan: '在窗边试试折纸。', possibleConnection: null,
  }))
  const prompts: string[] = []
  const responses: unknown[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    prompts.push(JSON.parse(String(options.body)).messages[0].content)
    const next = responses.shift()
    assert.notEqual(next, undefined)
    const content = typeof next === 'string' ? next : JSON.stringify(next)
    return Response.json({ choices: [{ message: { content } }] })
  })
  process.env.LLM_MODE = 'real'
  process.env.DEEPSEEK_API_KEY = 'offline-fixture'
  const stages: [StoryAction, string][] = [
    ['goal', '莉娜打算让纸鸟站稳，先折好两只脚。'],
    ['progress', '莉娜请小狐试飞，小狐把左翅向里折了一点。'],
    ['close', '小狐轻轻松开手，纸鸟在桌上站住了。'],
  ]
  for (const [story, summary] of stages) {
    const event: DailyEvent = {
      story, title: summary.slice(0, 6), summary, placeIds: ['bakery'],
      type: story === 'progress' ? 'pair' : 'solo',
      residentIds: story === 'progress' ? ['lina', 'momo'] : [story === 'goal' ? 'lina' : 'momo'],
    }
    const ordinary = { type: 'solo', title: '喝茶', summary: '莉娜喝茶。', residentIds: ['lina'], placeIds: ['bakery'] }
    responses.push({ plans }, { candidates: [ordinary, event, { ...ordinary, title: '歇脚' }] },
      { index: 1, reason: '尝试有结果' }, `## ${event.title}\n\n${summary}`, { accept: true, reason: '符合' })
    const result = await runDay({ paths, random: () => 0 })
    const saved = await loadWorld(paths.state)
    assert.deepEqual(saved, result.world)
    assert.equal(saved.history.at(-1)?.story, story)
    assert.deepEqual(JSON.parse(await readFile(path.join(paths.snapshots, `day-00${saved.day}.json`), 'utf8')), saved)
    assert.equal(activeStory({ ...saved, day: saved.day + 1 }).length, story === 'close' ? 0 : saved.day - 4)
  }
  assert.equal(prompts.length, 15)
  for (const i of [10, 11, 12]) assert.match(prompts[i]!, /今天收尾/)
  const final = await loadWorld(paths.state)
  assert.deepEqual(storyOptions({ ...final, day: 8, dayOfSeason: 8 }), [])
  assert.equal(final.relationships.find(r => [r.residentAId, r.residentBId].includes('lina')
    && [r.residentAId, r.residentBId].includes('momo'))?.score, 1)
  delete final.history[4]!.story
  assert.throws(() => validateWorldState(final), /invalid story transition/)
})
