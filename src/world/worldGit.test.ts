import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { runDay } from '../runner/runDay.ts'
import { projectRoot } from '../utils/path.ts'
import { initializeWorld } from './initWorld.ts'
import { adoptExistingWorldGit } from './worldGit.ts'

process.env.LLM_MODE = 'mock'

const execFileAsync = promisify(execFile)

async function git(root: string, ...args: string[]): Promise<string> {
  return (await execFileAsync('git', ['-C', root, ...args])).stdout.trim()
}

test('a day is committed before the next generation, never after its own generation', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-world-git-'))
  try {
    const { paths } = await initializeWorld({
      dataRoot,
      seedsRoot: path.join(projectRoot, 'seeds'),
      seedId: 'pinecone-starter-v1',
      worldId: 'git-test',
    })
    assert.equal(await git(paths.root, 'rev-list', '--count', 'HEAD'), '1')
    assert.equal(await git(paths.root, 'status', '--porcelain'), '')

    await runDay({ paths, random: () => 0.5 })
    assert.equal(await git(paths.root, 'rev-list', '--count', 'HEAD'), '1')
    assert.match(await git(paths.root, 'status', '--porcelain', '--untracked-files=all'), /day-001/)

    await runDay({ paths, random: () => 0.5 })
    assert.equal(await git(paths.root, 'rev-list', '--count', 'HEAD'), '2')
    assert.equal(JSON.parse(await git(paths.root, 'show', 'HEAD:state/world.json')).day, 1)
    assert.match(await git(paths.root, 'status', '--porcelain', '--untracked-files=all'), /day-002/)
    assert.equal(JSON.parse(await readFile(paths.state, 'utf8')).day, 2)
  } finally {
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('an existing world requires explicit Git adoption', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-world-adopt-'))
  try {
    const { paths } = await initializeWorld({
      dataRoot,
      seedsRoot: path.join(projectRoot, 'seeds'),
      seedId: 'pinecone-starter-v1',
      worldId: 'adopt-test',
    })
    await rm(path.join(paths.root, '.git'), { recursive: true })
    await assert.rejects(runDay({ paths, random: () => 0.5 }), /no independent Git repository/)
    await adoptExistingWorldGit(paths)
    assert.equal(await git(paths.root, 'rev-list', '--count', 'HEAD'), '1')
    await assert.rejects(adoptExistingWorldGit(paths), /already has its own Git repository/)
  } finally {
    await rm(dataRoot, { recursive: true, force: true })
  }
})

test('a partial next-day output is not silently committed', async () => {
  const dataRoot = await mkdtemp(path.join(tmpdir(), 'pinecone-world-stray-'))
  try {
    const { paths } = await initializeWorld({
      dataRoot,
      seedsRoot: path.join(projectRoot, 'seeds'),
      seedId: 'pinecone-starter-v1',
      worldId: 'stray-test',
    })
    await writeFile(path.join(paths.reports, 'day-001.md'), '未完成日报\n')
    await assert.rejects(runDay({ paths, random: () => 0.5 }), /output for day 1/)
    assert.equal(await git(paths.root, 'rev-list', '--count', 'HEAD'), '1')
  } finally {
    await rm(dataRoot, { recursive: true, force: true })
  }
})
