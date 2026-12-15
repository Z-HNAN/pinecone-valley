import assert from 'node:assert/strict'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  buildDailyArtPrompt,
  type DailyArtInput,
} from './buildDailyArtPrompt.ts'
import { projectRoot } from '../utils/path.ts'

type Fixture = {
  root: string
  writeProfile: (type: 'characters' | 'locations', id: string, profile: string) => Promise<void>
  writeCharacterRef: (id: string) => Promise<void>
  writeStyle: (profile: string) => Promise<void>
}

async function createFixture(): Promise<Fixture> {
  const root = await mkdtemp(path.join(tmpdir(), 'pinecone-art-prompt-'))
  return {
    root,
    async writeProfile(type, id, profile) {
      const directory = path.join(root, 'assets', 'illustration', type, id)
      await mkdir(directory, { recursive: true })
      await writeFile(path.join(directory, 'profile.md'), profile, 'utf8')
    },
    async writeCharacterRef(id) {
      const directory = path.join(root, 'assets', 'illustration', 'characters', id)
      await mkdir(directory, { recursive: true })
      await writeFile(path.join(directory, 'ref.png'), 'fixture', 'utf8')
    },
    async writeStyle(profile) {
      await mkdir(path.join(root, 'assets', 'illustration'), { recursive: true })
      await writeFile(path.join(root, 'assets', 'illustration', 'style.md'), profile, 'utf8')
    },
  }
}

async function withFixture(run: (fixture: Fixture) => Promise<void>): Promise<void> {
  const fixture = await createFixture()
  try {
    await run(fixture)
  } finally {
    await rm(fixture.root, { recursive: true, force: true })
  }
}

const baseInput: DailyArtInput = {
  date: '2026-06-12',
  dailyReport: '# 日报\n\n今天发生了一件温暖的小事。',
  characters: [{ id: 'momo', name: '小狐' }],
}

test('buildDailyArtPrompt preserves upload order and uses names supplied by the snapshot input', async () => {
  await withFixture(async (fixture) => {
    await fixture.writeProfile('characters', 'momo', '小狐自由资料。\n\n新增内容原样保留。')
    await fixture.writeProfile('characters', 'lina', '莉娜自由资料。')
    await fixture.writeCharacterRef('momo')
    await fixture.writeCharacterRef('lina')
    await fixture.writeStyle('# 测试画风\n\n柔和手绘风。')

    const result = await buildDailyArtPrompt({
      ...baseInput,
      characters: [
        { id: 'lina', name: '莉娜' },
        { id: 'momo', name: '小狐' },
      ],
    }, { worldRoot: fixture.root })

    assert.deepEqual(result.uploadImages, [
      {
        order: 1,
        type: 'character',
        id: 'lina',
        name: '莉娜',
        imagePath: 'assets/illustration/characters/lina/ref.png',
      },
      {
        order: 2,
        type: 'character',
        id: 'momo',
        name: '小狐',
        imagePath: 'assets/illustration/characters/momo/ref.png',
      },
    ])
    assert.match(result.prompt, /1\. 莉娜（lina）：assets\/illustration\/characters\/lina\/ref\.png\n2\. 小狐（momo）：assets\/illustration\/characters\/momo\/ref\.png/)
    assert.match(result.prompt, /### 小狐（momo）\n小狐自由资料。\n\n新增内容原样保留。/)
    assert.match(result.prompt, /## 全局画风\n\n# 测试画风\n\n柔和手绘风。/)
  })
})

test('prompt prioritizes the report before background profiles and asks for one unexpanded moment', async () => {
  await withFixture(async (fixture) => {
    await fixture.writeProfile('characters', 'momo', '角色背景资料。')
    await fixture.writeCharacterRef('momo')
    await fixture.writeProfile('locations', 'bakery', '地点自由资料。')

    const result = await buildDailyArtPrompt({
      ...baseInput,
      locations: [{ id: 'bakery', name: '面包店' }],
    }, { worldRoot: fixture.root })

    assert.match(result.prompt, /选择一个最能承载当日人物关系或情绪变化、同时适合视觉表达的瞬间/)
    assert.match(result.prompt, /背景知识和视觉一致性，不得扩写日报中没有发生的事件/)
    assert.match(result.prompt, /只生成一幅无文字插画/)
    assert.ok(result.prompt.indexOf('## 小镇日报（主要依据）') < result.prompt.indexOf('## 角色背景资料'))
    assert.ok(result.prompt.indexOf('# 日报') < result.prompt.indexOf('角色背景资料。'))
    assert.match(result.prompt, /## 地点背景资料\n\n### 面包店（bakery）\n地点自由资料。/)
  })
})

test('no locations omits location profiles and missing style uses the fallback', async () => {
  await withFixture(async (fixture) => {
    await fixture.writeProfile('characters', 'momo', '角色资料。')
    await fixture.writeCharacterRef('momo')

    const result = await buildDailyArtPrompt(baseInput, { worldRoot: fixture.root })

    assert.doesNotMatch(result.prompt, /## 地点背景资料/)
    assert.match(result.prompt, /温暖童话绘本风，柔和手绘感，治愈、小镇日常、生活化。/)
  })
})

test('missing and empty asset profiles report their project-relative paths', async () => {
  await withFixture(async (fixture) => {
    await assert.rejects(
      buildDailyArtPrompt(baseInput, { worldRoot: fixture.root }),
      /Missing character profile: assets\/illustration\/characters\/momo\/profile\.md/,
    )

    await fixture.writeProfile('characters', 'momo', ' \n')
    await fixture.writeCharacterRef('momo')
    await assert.rejects(
      buildDailyArtPrompt(baseInput, { worldRoot: fixture.root }),
      /Empty character profile: assets\/illustration\/characters\/momo\/profile\.md/,
    )
  })
})

test('missing character reference and missing location profile are explicit errors', async () => {
  await withFixture(async (fixture) => {
    await fixture.writeProfile('characters', 'momo', '角色资料。')
    await assert.rejects(
      buildDailyArtPrompt(baseInput, { worldRoot: fixture.root }),
      /Missing character reference image: assets\/illustration\/characters\/momo\/ref\.png/,
    )

    await fixture.writeCharacterRef('momo')
    await assert.rejects(
      buildDailyArtPrompt(
        { ...baseInput, locations: [{ id: 'bakery', name: '面包店' }] },
        { worldRoot: fixture.root },
      ),
      /Missing location profile: assets\/illustration\/locations\/bakery\/profile\.md/,
    )
  })
})

test('an existing empty style profile is rejected', async () => {
  await withFixture(async (fixture) => {
    await fixture.writeProfile('characters', 'momo', '角色资料。')
    await fixture.writeCharacterRef('momo')
    await fixture.writeStyle(' \n')

    await assert.rejects(
      buildDailyArtPrompt(baseInput, { worldRoot: fixture.root }),
      /Empty style profile: assets\/illustration\/style\.md/,
    )
  })
})

test('input validation rejects malformed subjects, unsafe IDs, and duplicate IDs', async () => {
  await withFixture(async (fixture) => {
    const options = { worldRoot: fixture.root }
    await assert.rejects(
      buildDailyArtPrompt({ ...baseInput, date: '2026/06/12' }, options),
      /date must use YYYY-MM-DD format/,
    )
    await assert.rejects(
      buildDailyArtPrompt({ ...baseInput, dailyReport: ' ' }, options),
      /dailyReport must be a non-empty string/,
    )
    await assert.rejects(
      buildDailyArtPrompt({ ...baseInput, characters: [{ id: '../momo', name: '小狐' }] }, options),
      /Invalid characters asset ID/,
    )
    await assert.rejects(
      buildDailyArtPrompt({ ...baseInput, characters: [{ id: 'momo', name: ' ' }] }, options),
      /Invalid characters asset name for ID: momo/,
    )
    await assert.rejects(
      buildDailyArtPrompt({
        ...baseInput,
        characters: [{ id: 'momo', name: '小狐' }, { id: 'momo', name: '小狐' }],
      }, options),
      /Duplicate characters asset ID: momo/,
    )
  })
})

test('assetsDir cannot escape worldRoot', async () => {
  await withFixture(async (fixture) => {
    await assert.rejects(
      buildDailyArtPrompt(baseInput, { worldRoot: fixture.root, assetsDir: '../art' }),
      /assetsDir must stay within worldRoot/,
    )
  })
})

test('repository character and location profiles are free text without required headings', async () => {
  for (const type of ['characters', 'locations']) {
    const directory = path.join(
      projectRoot,
      'seeds',
      'pinecone-starter-v1',
      'assets',
      'illustration',
      type,
    )
    const entries = await readdir(directory, { withFileTypes: true })
    for (const entry of entries.filter((item) => item.isDirectory())) {
      const profile = await readFile(path.join(directory, entry.name, 'profile.md'), 'utf8')
      assert.doesNotMatch(profile, /^#/m)
      assert.notEqual(profile.trim(), '')
    }
  }
})
