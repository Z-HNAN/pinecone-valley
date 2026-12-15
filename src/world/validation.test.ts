import assert from 'node:assert/strict'
import test from 'node:test'
import { validateWorldState } from './validation.ts'

function validWorld(): Record<string, unknown> {
  return {
    schemaVersion: 1,
    day: 0,
    year: 1,
    season: 'spring',
    dayOfSeason: 0,
    weather: '晴',
    residents: [{
      id: 'momo', name: '小狐', species: '狐狸', personality: '好奇', job: '收集者', description: '带着笔记本。',
    }],
    places: [{ id: 'riverside', name: '河边', description: '浅浅的河流。' }],
    relationships: [],
    history: [],
    note: null,
  }
}

test('validateWorldState rejects duplicate IDs, broken references, and invalid notes', () => {
  const duplicateResidents = validWorld()
  duplicateResidents.residents = [
    ...(duplicateResidents.residents as object[]),
    { id: 'momo', name: '另一个', species: '狐狸', personality: '安静', job: '无', description: '重复。' },
  ]
  assert.throws(() => validateWorldState(duplicateResidents), /duplicate resident/)

  const invalidNote = validWorld()
  invalidNote.note = {
    type: 'resident_interest',
    status: 'pending',
    createdDay: 0,
    targetDay: 2,
    title: '兴趣',
    content: '正在酝酿。',
    payload: { residentId: 'missing', interest: '声音' },
  }
  assert.throws(() => validateWorldState(invalidNote), /unknown resident/)
})
