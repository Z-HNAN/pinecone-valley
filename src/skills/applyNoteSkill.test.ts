import assert from 'node:assert/strict'
import test from 'node:test'
import type { WorldNote, WorldState } from '../types/world.ts'
import { applyNoteSkill } from './applyNoteSkill.ts'

function world(note: WorldNote | null): WorldState {
  return {
    schemaVersion: 1,
    day: 10,
    year: 1,
    season: 'spring',
    dayOfSeason: 10,
    weather: '晴',
    residents: [{
      id: 'momo',
      name: '小狐',
      species: '狐狸',
      personality: '好奇',
      job: '收藏家',
      description: '带着笔记本。',
    }],
    places: [{ id: 'riverside', name: '河边', description: '浅浅的河流。' }],
    relationships: [],
    history: [],
    note,
  }
}

function note(type: WorldNote['type'], payload: unknown, targetDay = 10): WorldNote {
  return {
    type,
    status: 'pending',
    createdDay: 6,
    targetDay,
    title: '变化',
    content: '变化正在酝酿。',
    payload,
  }
}

test('applyNoteSkill leaves a pending note unchanged before targetDay', () => {
  const input = world(note('new_place', {}, 11))
  assert.equal(applyNoteSkill(input), input)
})

test('applyNoteSkill applies each note type, clears note, and does not write history', () => {
  const placeResult = applyNoteSkill(world(note('new_place', {
    place: { id: 'garden', name: '花园', description: '小花园。' },
  })))
  assert.equal(placeResult.places.at(-1)?.id, 'garden')
  assert.equal(placeResult.note, null)
  assert.equal(placeResult.history.length, 0)

  const residentResult = applyNoteSkill(world(note('new_resident', {
    resident: {
      id: 'nana',
      name: '娜娜',
      species: '松鼠',
      personality: '爽朗',
      job: '邮差',
      description: '背着邮包。',
    },
  })))
  assert.equal(residentResult.residents.at(-1)?.id, 'nana')
  assert.equal(residentResult.note, null)

  const interestResult = applyNoteSkill(world(note('resident_interest', {
    residentId: 'momo',
    interest: '声音记录',
  })))
  assert.deepEqual(interestResult.residents[0]?.interests, ['声音记录'])
  assert.equal(interestResult.note, null)
})

test('applyNoteSkill throws without mutating world for conflicts and invalid payloads', () => {
  const cases = [
    world(note('new_place', { place: { id: 'riverside', name: '河边', description: '重复。' } })),
    world(note('new_resident', {
      resident: {
        id: 'momo',
        name: '重复居民',
        species: '狐狸',
        personality: '好奇',
        job: '收藏家',
        description: '重复。',
      },
    })),
    world(note('resident_interest', { residentId: 'missing', interest: '声音记录' })),
    world(note('new_place', { place: { id: 'garden' } })),
  ]

  for (const input of cases) {
    const before = structuredClone(input)
    assert.throws(() => applyNoteSkill(input))
    assert.deepEqual(input, before)
  }
})

test('applyNoteSkill rejects a duplicate resident interest', () => {
  const input = world(note('resident_interest', { residentId: 'momo', interest: '声音记录' }))
  input.residents[0]!.interests = ['声音记录']
  assert.throws(() => applyNoteSkill(input), /duplicate interest/)
  assert.notEqual(input.note, null)
})
