import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { loadWorld } from '../data/loadWorld.ts'
import { runDay } from '../runner/runDay.ts'
import { projectRoot } from '../utils/path.ts'
import { initializeWorld } from '../world/initWorld.ts'
import type { WorldPaths } from '../world/paths.ts'
import { initializeAutomation, loadAutomationState, reviewNote, tickWorld } from './worldAutomation.ts'

async function writeProposal(paths: WorldPaths): Promise<void> {
  const world = await loadWorld(paths.state)
  const candidates = [1, 2, 3].map((index) => ({
    name: `候选 ${index}`,
    reason: '测试候选',
    note: {
      type: 'resident_interest',
      status: 'pending',
      createdDay: world.day,
      targetDay: world.day + 3,
      title: `小狐的新兴趣 ${index}`,
      content: '从日常好奇开始，慢慢加入小镇生活。',
      payload: { residentId: 'momo', interest: `测试兴趣 ${index}` },
    },
  }))
  await writeFile(path.join(paths.root, 'proposals', `day-${String(world.day).padStart(3, '0')}.json`),
    `${JSON.stringify({ worldId: paths.worldId, baseDay: world.day, candidates })}\n`)
}

test('hourly tick advances at most one day and pauses after seven World days until Note approval', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-automation-'))
  const priorMode = process.env.LLM_MODE
  process.env.LLM_MODE = 'mock'
  try {
    const { paths } = await initializeWorld({
      dataRoot, seedsRoot: path.join(projectRoot, 'seeds'), seedId: 'pinecone-starter-v1', worldId: 'tick-test',
    })
    await initializeAutomation(paths)
    const start = Date.parse('2026-01-01T00:00:00.000Z')
    const options = {
      paths, everyHours: 1, noteAfterDays: 7,
      advance: (selected: WorldPaths) => runDay({ paths: selected, random: () => 0.5 }),
      propose: writeProposal,
    }
    for (let index = 0; index < 7; index += 1) {
      const now = () => new Date(start + index * 60 * 60 * 1000)
      const result = await tickWorld({ ...options, now })
      assert.equal(result.day, index + 1)
      assert.equal(result.outcome, index === 6 ? 'waiting_note' : 'advanced')
      const tooSoon = await tickWorld({ ...options, now })
      assert.equal(tooSoon.day, index + 1)
    }
    assert.equal((await loadWorld(paths.state)).day, 7)
    assert.equal((await loadAutomationState(paths)).status, 'waiting_note')
    assert.equal((await tickWorld({ ...options, now: () => new Date(start + 100 * 60 * 60 * 1000) })).day, 7)
    assert.deepEqual(await tickWorld({ ...options, force: true, now: () => new Date(start + 100 * 60 * 60 * 1000) }), {
      outcome: 'waiting_note', day: 7,
    })

    await reviewNote(paths, 'approve', 2)
    assert.equal((await loadAutomationState(paths)).status, 'running')
    const approvedState = await loadAutomationState(paths)
    await writeFile(path.join(paths.runs, 'automation.json'), `${JSON.stringify({
      ...approvedState, status: 'waiting_note',
    })}\n`)
    await assert.rejects(reviewNote(paths, 'skip'), /not waiting for a Note decision/)
    assert.equal((await loadAutomationState(paths)).status, 'running')
    await assert.rejects(readFile(path.join(paths.root, 'proposals', 'skipped-day-007.json'), 'utf8'), /ENOENT/)
    const resumed = await tickWorld({ ...options, now: () => new Date(start + 101 * 60 * 60 * 1000) })
    assert.equal(resumed.day, 8)
    assert.equal((await loadWorld(paths.state)).note?.title, '小狐的新兴趣 2')
  } finally {
    if (priorMode === undefined) delete process.env.LLM_MODE
    else process.env.LLM_MODE = priorMode
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('forced tick skips only the time interval and keeps automation state in sync', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-automation-'))
  const priorMode = process.env.LLM_MODE
  process.env.LLM_MODE = 'mock'
  try {
    const { paths } = await initializeWorld({
      dataRoot, seedsRoot: path.join(projectRoot, 'seeds'), seedId: 'pinecone-starter-v1', worldId: 'force-test',
    })
    await initializeAutomation(paths)
    const now = () => new Date('2026-01-01T00:00:00.000Z')
    const options = {
      paths, everyHours: 1, noteAfterDays: 7, now,
      advance: (selected: WorldPaths) => runDay({ paths: selected, random: () => 0.5 }),
      propose: writeProposal,
    }
    assert.equal((await tickWorld(options)).day, 1)
    assert.equal((await tickWorld(options)).outcome, 'not_due')
    assert.equal((await tickWorld({ ...options, force: true })).day, 2)
    assert.equal((await loadWorld(paths.state)).day, 2)
    assert.equal((await loadAutomationState(paths)).lastCompletedDay, 2)
  } finally {
    if (priorMode === undefined) delete process.env.LLM_MODE
    else process.env.LLM_MODE = priorMode
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('World day cap stops exactly at the configured day without opening another Note gate', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-automation-'))
  const priorMode = process.env.LLM_MODE
  process.env.LLM_MODE = 'mock'
  try {
    const { paths } = await initializeWorld({
      dataRoot, seedsRoot: path.join(projectRoot, 'seeds'), seedId: 'pinecone-starter-v1', worldId: 'capped-test',
    })
    await initializeAutomation(paths)
    const options = {
      paths, everyHours: 1, noteAfterDays: 2, stopAfterDays: 2, force: true,
      advance: (selected: WorldPaths) => runDay({ paths: selected, random: () => 0.5 }),
      propose: writeProposal,
    }
    assert.deepEqual(await tickWorld(options), { outcome: 'advanced', day: 1 })
    assert.deepEqual(await tickWorld(options), { outcome: 'completed', day: 2 })
    assert.deepEqual(await tickWorld(options), { outcome: 'completed', day: 2 })
    assert.equal((await loadAutomationState(paths)).status, 'completed')
    assert.equal((await loadWorld(paths.state)).day, 2)
    await assert.rejects(readFile(path.join(paths.root, 'proposals', 'day-002.json')), /ENOENT/)
  } finally {
    if (priorMode === undefined) delete process.env.LLM_MODE
    else process.env.LLM_MODE = priorMode
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('skipping a Note starts a new World-day interval, and interrupted tick does not duplicate a day', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-automation-'))
  const priorMode = process.env.LLM_MODE
  process.env.LLM_MODE = 'mock'
  try {
    const { paths } = await initializeWorld({
      dataRoot, seedsRoot: path.join(projectRoot, 'seeds'), seedId: 'pinecone-starter-v1', worldId: 'skip-test',
    })
    await initializeAutomation(paths)
    const start = Date.parse('2026-02-01T00:00:00.000Z')
    const options = {
      paths, everyHours: 1, noteAfterDays: 2,
      advance: (selected: WorldPaths) => runDay({ paths: selected, random: () => 0.5 }),
      propose: writeProposal,
    }
    await tickWorld({ ...options, now: () => new Date(start) })
    await tickWorld({ ...options, now: () => new Date(start + 60 * 60 * 1000) })
    assert.equal((await loadAutomationState(paths)).status, 'waiting_note')
    await reviewNote(paths, 'skip')
    assert.equal((await loadAutomationState(paths)).lastNoteResolvedDay, 2)
    await tickWorld({ ...options, now: () => new Date(start + 2 * 60 * 60 * 1000) })
    assert.equal((await loadWorld(paths.state)).day, 3)
    await tickWorld({ ...options, now: () => new Date(start + 3 * 60 * 60 * 1000) })
    assert.equal((await loadAutomationState(paths)).status, 'waiting_note')
    assert.equal((await loadWorld(paths.state)).day, 4)

    const current = await loadAutomationState(paths)
    await writeFile(path.join(paths.runs, 'automation.json'), `${JSON.stringify({
      ...current,
      status: 'running',
      lastCompletedDay: 3,
      lastSuccessfulRunAt: new Date(start + 2 * 60 * 60 * 1000).toISOString(),
      inFlight: { baseDay: 3, startedAt: new Date(start + 3 * 60 * 60 * 1000).toISOString() },
    })}\n`)
    const recovered = await tickWorld({ ...options, now: () => new Date(start + 3.5 * 60 * 60 * 1000) })
    assert.equal(recovered.day, 4)
    assert.equal((await loadWorld(paths.state)).day, 4)
  } finally {
    if (priorMode === undefined) delete process.env.LLM_MODE
    else process.env.LLM_MODE = priorMode
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('failed Note generation pauses without retrying on every scheduler heartbeat', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-automation-'))
  const priorMode = process.env.LLM_MODE
  process.env.LLM_MODE = 'mock'
  try {
    const { paths } = await initializeWorld({
      dataRoot, seedsRoot: path.join(projectRoot, 'seeds'), seedId: 'pinecone-starter-v1', worldId: 'failed-proposal',
    })
    await initializeAutomation(paths)
    let attempts = 0
    const options = {
      paths, everyHours: 1, noteAfterDays: 1,
      now: () => new Date('2026-03-01T00:00:00.000Z'),
      advance: (selected: WorldPaths) => runDay({ paths: selected, random: () => 0.5 }),
      propose: async () => { attempts += 1; throw new Error('proposal service unavailable') },
    }
    await assert.rejects(tickWorld(options), /proposal service unavailable/)
    assert.equal((await loadWorld(paths.state)).day, 1)
    assert.equal((await loadAutomationState(paths)).status, 'waiting_note')
    assert.deepEqual(await tickWorld({ ...options, now: () => new Date('2026-03-01T12:00:00.000Z') }), {
      outcome: 'waiting_note', day: 1,
    })
    assert.equal(attempts, 1)
    await reviewNote(paths, 'skip')
    assert.equal((await loadAutomationState(paths)).status, 'running')
  } finally {
    if (priorMode === undefined) delete process.env.LLM_MODE
    else process.env.LLM_MODE = priorMode
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('cloud review binds decisions to candidates, waits and resumes after policy resolution', async () => {
  const { cloudStep, inbox } = await import('./cloud.ts')
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-cloud-'))
  const priorMode = process.env.LLM_MODE
  process.env.LLM_MODE = 'mock'
  try {
    const { paths } = await initializeWorld({
      dataRoot, seedsRoot: path.join(projectRoot, 'seeds'), seedId: 'pinecone-starter-v2', worldId: 'cloud-test',
    })
    await initializeAutomation(paths)
    let time = Date.parse('2026-01-01T00:00:00Z')
    const options = { paths, everyHours: 24, noteAfterDays: 1, now: () => new Date(time), propose: writeProposal }
    const tick = (policy = 'skip') => cloudStep(options, 'tick', '', 48, policy)
    await tick()
    const first = await inbox(paths)
    assert.ok(first.ticket)
    await assert.rejects(cloudStep(options, '1', 'stale', 48, 'skip'), /ticket/)
    time += 48 * 3600000 - 1
    await tick()
    assert.equal((await inbox(paths)).ticket, first.ticket)
    time++
    await tick('hold')
    assert.equal((await inbox(paths)).ticket, first.ticket)
    await tick()
    assert.equal((await inbox(paths)).state.lastNoteResolvedDay, 1)
    await tick()
    const second = await inbox(paths)
    assert.equal(second.state.lastCompletedDay, 2)
    await assert.rejects(cloudStep(options, 'skip', first.ticket, 48, 'skip'), /ticket/)
    await cloudStep(options, 'skip', second.ticket!, 48, 'skip')
    time += 48 * 3600000
    await tick()
    time += 48 * 3600000
    await tick('interest')
    await tick()
    assert.equal((await loadWorld(paths.state)).note?.type, 'resident_interest')
  } finally {
    if (priorMode === undefined) delete process.env.LLM_MODE
    else process.env.LLM_MODE = priorMode
    await rm(dataRoot, { recursive: true, force: true })
  }
})
