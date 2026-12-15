import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import type { WorldState } from '../types/world.ts'
import {
  findLatestReportPath,
  loadDailyArtInputFromReport,
} from './loadDailyArtInputFromReport.ts'

async function createRoot(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), 'pinecone-art-report-'))
  await mkdir(path.join(root, 'reports'), { recursive: true })
  await mkdir(path.join(root, 'snapshots'), { recursive: true })
  return root
}

function snapshot(day: number): WorldState {
  return {
    schemaVersion: 1,
    day,
    year: 1,
    season: 'spring',
    dayOfSeason: day,
    weather: '晴',
    residents: [
      {
        id: 'momo',
        name: '小狐',
        species: '狐狸',
        personality: '好奇',
        job: '收集者',
        description: '带着笔记本。',
      },
      {
        id: 'lina',
        name: '莉娜',
        species: '兔子',
        personality: '认真',
        job: '面包店店主',
        description: '经营面包店。',
      },
    ],
    places: [{ id: 'bakery', name: '面包店', description: '温暖的小店。' }],
    relationships: [],
    history: [{
      day,
      year: 1,
      season: 'spring',
      dayOfSeason: day,
      weather: '晴',
      type: 'pair',
      title: '今日事件',
      summary: '今日事件摘要。',
      residentIds: ['momo', 'lina'],
      placeIds: ['bakery'],
    }],
    note: null,
  }
}

test('findLatestReportPath chooses the greatest numeric report day', async () => {
  const root = await createRoot()
  try {
    await Promise.all([
      writeFile(path.join(root, 'reports', 'day-009.md'), 'nine', 'utf8'),
      writeFile(path.join(root, 'reports', 'day-100.md'), 'hundred', 'utf8'),
      writeFile(path.join(root, 'reports', 'notes.md'), 'ignore', 'utf8'),
    ])

    assert.equal(
      await findLatestReportPath(root),
      path.join(root, 'reports', 'day-100.md'),
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('loadDailyArtInputFromReport reads report text and IDs from the matching snapshot', async () => {
  const root = await createRoot()
  try {
    const reportPath = path.join(root, 'reports', 'day-012.md')
    await writeFile(reportPath, '\n# 日报\n\n今天的小事。\n', 'utf8')
    await writeFile(
      path.join(root, 'snapshots', 'day-012.json'),
      JSON.stringify(snapshot(12)),
      'utf8',
    )

    assert.deepEqual(
      await loadDailyArtInputFromReport(reportPath, {
        worldRoot: root,
        date: '2026-06-13',
      }),
      {
        date: '2026-06-13',
        dailyReport: '# 日报\n\n今天的小事。',
        characters: [
          { id: 'momo', name: '小狐' },
          { id: 'lina', name: '莉娜' },
        ],
        locations: [{ id: 'bakery', name: '面包店' }],
      },
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('loadDailyArtInputFromReport rejects event IDs missing from the matching snapshot', async () => {
  const root = await createRoot()
  try {
    await writeFile(path.join(root, 'reports', 'day-012.md'), '日报', 'utf8')
    const invalid = snapshot(12)
    invalid.residents = invalid.residents.filter((resident) => resident.id !== 'lina')
    await writeFile(
      path.join(root, 'snapshots', 'day-012.json'),
      JSON.stringify(invalid),
      'utf8',
    )

    await assert.rejects(
      loadDailyArtInputFromReport('reports/day-012.md', { worldRoot: root }),
      /Unknown resident ID "lina" in matching snapshot/,
    )

    invalid.residents = snapshot(12).residents
    invalid.places = []
    await writeFile(
      path.join(root, 'snapshots', 'day-012.json'),
      JSON.stringify(invalid),
      'utf8',
    )
    await assert.rejects(
      loadDailyArtInputFromReport('reports/day-012.md', { worldRoot: root }),
      /Unknown place ID "bakery" in matching snapshot/,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('loadDailyArtInputFromReport reports invalid paths and mismatched snapshots', async () => {
  const root = await createRoot()
  try {
    await assert.rejects(
      loadDailyArtInputFromReport('custom.md', { worldRoot: root }),
      /Report path must end with day-NNN\.md/,
    )
    await assert.rejects(
      loadDailyArtInputFromReport('reports/day-012.md', { worldRoot: root }),
      /Report file not found/,
    )

    await writeFile(path.join(root, 'reports', 'day-012.md'), '日报', 'utf8')
    await assert.rejects(
      loadDailyArtInputFromReport('reports/day-012.md', { worldRoot: root }),
      /Matching snapshot not found/,
    )

    await writeFile(
      path.join(root, 'snapshots', 'day-012.json'),
      JSON.stringify(snapshot(11)),
      'utf8',
    )
    await assert.rejects(
      loadDailyArtInputFromReport('reports/day-012.md', { worldRoot: root }),
      /Matching snapshot does not contain the day 12 event/,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
