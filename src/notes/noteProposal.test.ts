import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { loadWorld } from '../data/loadWorld.ts'
import { runDay } from '../runner/runDay.ts'
import type { WorldNote } from '../types/world.ts'
import { projectRoot } from '../utils/path.ts'
import { initializeWorld } from '../world/initWorld.ts'
import { approveNote, loadApprovedNote, validateNoteCandidates } from './noteProposal.ts'

test('approved note enters the next day without rewriting the reviewed checkpoint', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-note-approval-'))
  const priorMode = process.env.LLM_MODE
  process.env.LLM_MODE = 'mock'
  try {
    const { paths } = await initializeWorld({
      dataRoot,
      seedsRoot: path.join(projectRoot, 'seeds'),
      seedId: 'pinecone-starter-v1',
      worldId: 'approval-test',
    })
    const base = await loadWorld(paths.state)
    const note: WorldNote = {
      type: 'resident_interest',
      status: 'pending',
      createdDay: 0,
      targetDay: 3,
      title: '小狐想试着听鸟鸣',
      content: '先作为一件小小的好奇心酝酿。',
      payload: { residentId: 'momo', interest: '辨认鸟鸣' },
    }
    const candidates = [0, 1, 2].map((index) => ({ name: `候选 ${index}`, reason: '测试原因', note }))
    assert.equal(validateNoteCandidates(candidates, base).length, 3)
    await writeFile(path.join(paths.root, 'proposals', 'day-000.json'), `${JSON.stringify({
      worldId: paths.worldId,
      baseDay: 0,
      candidates,
    })}\n`)

    const approval = await approveNote(paths, 1)
    assert.equal(approval.index, 1)
    assert.deepEqual(await loadWorld(paths.state), base)
    assert.deepEqual(await loadApprovedNote(paths, base), note)
    await assert.rejects(approveNote(paths, 2), /already approved/)

    const result = await runDay({ paths, random: () => 0.5 })
    assert.equal(result.world.day, 1)
    assert.deepEqual(result.world.note, note)
    assert.deepEqual(await loadWorld(paths.state), result.world)
    assert.deepEqual(JSON.parse(await readFile(path.join(paths.snapshots, 'day-001.json'), 'utf8')), result.world)
    assert.equal(await loadApprovedNote(paths, result.world), null)
  } finally {
    if (priorMode === undefined) delete process.env.LLM_MODE
    else process.env.LLM_MODE = priorMode
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('approving a new place creates its visual profile without changing the current World day', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-note-assets-'))
  try {
    const { paths } = await initializeWorld({
      dataRoot, seedsRoot: path.join(projectRoot, 'seeds'), seedId: 'pinecone-starter-v1', worldId: 'place-assets',
    })
    const note: WorldNote = {
      type: 'new_place', status: 'pending', createdDay: 0, targetDay: 3,
      title: '树荫小径', content: '从熟悉的小路慢慢进入生活。',
      payload: { place: { id: 'shady-path', name: '树荫小径', description: '两排矮树间的泥土小路，午后有斑驳树影。' } },
    }
    await writeFile(path.join(paths.root, 'proposals', 'day-000.json'), `${JSON.stringify({
      worldId: paths.worldId, baseDay: 0,
      candidates: [1, 2, 3].map((index) => ({ name: `地点 ${index}`, reason: '测试', note })),
    })}\n`)
    await approveNote(paths, 0)
    assert.match(await readFile(path.join(paths.assets, 'locations', 'shady-path', 'profile.md'), 'utf8'), /斑驳树影/)
    assert.equal((await loadWorld(paths.state)).day, 0)
  } finally {
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('new resident approval requires and copies a PNG reference, leaving the Note undecided if missing', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-note-assets-'))
  try {
    const { paths } = await initializeWorld({
      dataRoot, seedsRoot: path.join(projectRoot, 'seeds'), seedId: 'pinecone-starter-v1', worldId: 'resident-assets',
    })
    const note: WorldNote = {
      type: 'new_resident', status: 'pending', createdDay: 0, targetDay: 3,
      title: '新邻居', content: '一位新邻居慢慢来到镇上。',
      payload: { resident: { id: 'poppy', name: '波比', species: '兔子', personality: '安静', job: '园丁', description: '一只浅棕色兔子，戴亚麻围巾。' } },
    }
    await writeFile(path.join(paths.root, 'proposals', 'day-000.json'), `${JSON.stringify({
      worldId: paths.worldId, baseDay: 0,
      candidates: [1, 2, 3].map((index) => ({ name: `居民 ${index}`, reason: '测试', note })),
    })}\n`)
    await assert.rejects(approveNote(paths, 0), /requires a valid PNG reference image/)
    await assert.rejects(readFile(path.join(paths.root, 'proposals', 'approved-day-000.json')), /ENOENT/)
    const source = path.join(projectRoot, 'seeds', 'pinecone-starter-v1', 'assets', 'illustration', 'characters', 'momo', 'ref.png')
    await approveNote(paths, 0, { refImagePath: source })
    assert.match(await readFile(path.join(paths.assets, 'characters', 'poppy', 'profile.md'), 'utf8'), /浅棕色兔子/)
    assert.deepEqual(await readFile(path.join(paths.assets, 'characters', 'poppy', 'ref.png')), await readFile(source))
  } finally {
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('note candidates reject unknown residents and duplicate interest', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-note-validation-'))
  try {
    const { paths } = await initializeWorld({
      dataRoot,
      seedsRoot: path.join(projectRoot, 'seeds'),
      seedId: 'pinecone-starter-v1',
      worldId: 'validation-test',
    })
    const world = await loadWorld(paths.state)
    const bad = {
      name: '无效候选',
      reason: '测试',
      note: {
        type: 'resident_interest', status: 'pending', createdDay: 0, targetDay: 3,
        title: '无效兴趣', content: '测试', payload: { residentId: 'missing', interest: '观鸟' },
      },
    }
    assert.throws(() => validateNoteCandidates([bad, bad, bad], world), /unknown resident/)
  } finally {
    await rm(dataRoot, { recursive: true, force: true })
  }
})
