import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { projectRoot } from '../utils/path.ts'
import { deployWorld } from './deployWorld.ts'

const execFileAsync = promisify(execFile)

test('deploy packages an isolated World with executable scripts and private copied key', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'pinecone-deploy-'))
  try {
    const secret = path.join(directory, 'source.env')
    const target = path.join(directory, 'sample-town')
    await writeFile(secret, 'DEEPSEEK_API_KEY=test-key\n')
    const deployed = await deployWorld({
      sourceRoot: projectRoot, seedId: 'pinecone-starter-v1', secretsFile: secret, target,
    })
    assert.equal(deployed.worldId, 'sample-town')
    assert.equal(deployed.seedStatus, 'provisional')
    assert.equal((await stat(path.join(target, 'private', 'deepseek.env'))).mode & 0o777, 0o600)
    assert.equal(await readFile(path.join(target, 'private', 'deepseek.env'), 'utf8'), 'DEEPSEEK_API_KEY=test-key\n')
    assert.match(await readFile(path.join(deployed.worldRoot, 'run.sh'), 'utf8'), /RUN_EVERY_HOURS=1/)
    assert.match(await readFile(path.join(deployed.worldRoot, 'run.sh'), 'utf8'), /NOTE_AFTER_WORLD_DAYS=10/)
    assert.match(await readFile(path.join(deployed.worldRoot, 'run.sh'), 'utf8'), /MAX_WORLD_DAYS=40/)
    assert.equal((await stat(path.join(deployed.worldRoot, 'note.sh'))).mode & 0o111, 0o111)
    assert.equal((await stat(path.join(deployed.worldRoot, 'doctor.sh'))).mode & 0o111, 0o111)
    assert.equal((await stat(path.join(deployed.worldRoot, 'note-agent.sh'))).mode & 0o111, 0o111)
    const noteAgentScript = await readFile(path.join(deployed.worldRoot, 'note-agent.sh'), 'utf8')
    assert.match(noteAgentScript, /exec --ephemeral --sandbox workspace-write --cd/)
    assert.doesNotMatch(noteAgentScript, /--approve-for-me/)
    assert.equal((await execFileAsync('git', ['-C', deployed.worldRoot, 'status', '--porcelain'])).stdout, '')
    assert.equal((await execFileAsync('git', ['-C', deployed.worldRoot, 'ls-files', 'run.sh', 'note.sh', 'doctor.sh', 'note-agent.sh', 'runs/automation.json'])).stdout.trim().split('\n').length, 5)
    const childEnv = { ...process.env }
    delete childEnv.NODE_TEST_CONTEXT
    await execFileAsync(path.join(deployed.worldRoot, 'note.sh'), ['status'], { env: childEnv })
    await execFileAsync(path.join(deployed.worldRoot, 'doctor.sh'), [], { env: childEnv })
    await execFileAsync(path.join(deployed.worldRoot, 'note-agent.sh'), [], { env: childEnv })

    const automationPath = path.join(deployed.worldRoot, 'runs', 'automation.json')
    const automation = JSON.parse(await readFile(automationPath, 'utf8')) as Record<string, unknown>
    await writeFile(automationPath, `${JSON.stringify({ ...automation, status: 'waiting_note' })}\n`)
    const candidates = [1, 2, 3].map((index) => ({
      name: `候选 ${index}`,
      reason: '部署脚本联调',
      note: {
        type: 'resident_interest', status: 'pending', createdDay: 0, targetDay: 3,
        title: `兴趣 ${index}`, content: '从日常小事开始。',
        payload: { residentId: 'momo', interest: `新兴趣 ${index}` },
      },
    }))
    await writeFile(path.join(deployed.worldRoot, 'proposals', 'day-000.json'), `${JSON.stringify({
      worldId: deployed.worldId, baseDay: 0, candidates,
    })}\n`)
    await execFileAsync(path.join(deployed.worldRoot, 'note.sh'), ['approve', '2'], { env: childEnv })
    const approval = JSON.parse(await readFile(path.join(deployed.worldRoot, 'proposals', 'approved-day-000.json'), 'utf8')) as { index: number }
    assert.equal(approval.index, 1)
    const resolved = JSON.parse(await readFile(automationPath, 'utf8')) as { status: string }
    assert.equal(resolved.status, 'running')
    await assert.rejects(deployWorld({
      sourceRoot: projectRoot, seedId: 'pinecone-starter-v1', secretsFile: secret, target,
    }), /already exists/)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
