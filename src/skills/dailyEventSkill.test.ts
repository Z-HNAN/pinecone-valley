import assert from 'node:assert/strict'
import test from 'node:test'
import type { DailyEvent, WorldNote, WorldState } from '../types/world.ts'
import { validateDailyEvent, validateDailyEventCandidates, validateEventSelection } from './dailyEventSkill.ts'

function note(type: WorldNote['type'], payload: unknown): WorldNote {
  return {
    type,
    status: 'pending',
    createdDay: 6,
    targetDay: 10,
    title: '登场',
    content: '正在酝酿。',
    payload,
  }
}

function world(worldNote: WorldNote): WorldState {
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
    note: worldNote,
  }
}

function event(residentIds: string[], placeIds: string[]): DailyEvent {
  return {
    type: residentIds.length === 1 ? 'solo' : 'pair',
    title: '登场事件',
    summary: '新内容第一次被注意到。',
    residentIds,
    placeIds,
  }
}

test('daily event validation permits a new resident ID only at arrival or overdue', () => {
  const input = world(note('new_resident', {
    resident: { id: 'nana', name: '娜娜', species: '松鼠', personality: '爽朗', job: '邮差', description: '背着邮包。' },
  }))
  const arrivalEvent = event(['momo', 'nana'], ['riverside'])

  assert.deepEqual(validateDailyEvent(arrivalEvent, input, 'arrival'), arrivalEvent)
  assert.deepEqual(validateDailyEvent(arrivalEvent, input, 'overdue'), arrivalEvent)
  assert.throws(() => validateDailyEvent(arrivalEvent, input, 'pre_arrival'), /unknown resident or place/)
})

test('daily event validation permits a new place ID only at arrival or overdue', () => {
  const input = world(note('new_place', {
    place: { id: 'garden', name: '花园', description: '小花园。' },
  }))
  const arrivalEvent = event(['momo'], ['garden'])

  assert.deepEqual(validateDailyEvent(arrivalEvent, input, 'arrival'), arrivalEvent)
  assert.throws(() => validateDailyEvent(arrivalEvent, input, 'foreshadow'), /unknown resident or place/)
  assert.throws(() => validateDailyEvent(event(['missing'], ['garden']), input, 'arrival'), /unknown resident or place/)
})

test('daily event validation rejects mentions of known places missing from placeIds', () => {
  const input = world(note('resident_interest', { residentId: 'momo', interest: '声音记录' }))
  input.places.push({ id: 'bakery', name: '面包店', description: '温暖的小店。' })
  const invalid = {
    ...event(['momo'], ['riverside']),
    summary: '小狐从河边走到面包店整理笔记。',
  }

  assert.throws(() => validateDailyEvent(invalid, input, null), /unlisted place: bakery/)
})

test('candidate batch requires three valid, distinct events', () => {
  const input = world(note('resident_interest', { residentId: 'momo', interest: '声音记录' }))
  const candidates = [
    { ...event(['momo'], ['riverside']), title: '第一件小事' },
    { ...event(['momo'], ['riverside']), title: '第二件小事' },
    { ...event(['momo'], ['riverside']), title: '第三件小事' },
  ]
  assert.deepEqual(validateDailyEventCandidates({ candidates }, input, null), candidates)
  assert.throws(() => validateDailyEventCandidates({ candidates: candidates.slice(0, 2) }, input, null), /exactly three/)
  assert.throws(() => validateDailyEventCandidates({ candidates: [candidates[0], candidates[0], candidates[2]] }, input, null), /distinct titles/)
})

test('event selection validates index and explicit rejection', () => {
  const candidates = [event(['momo'], ['riverside'])]
  assert.deepEqual(validateEventSelection({ index: 0, reason: '自然' }, candidates), { index: 0, reason: '自然' })
  assert.deepEqual(validateEventSelection({ index: null, reason: '都重复' }, candidates), { index: null, reason: '都重复' })
  assert.throws(() => validateEventSelection({ index: 1, reason: '越界' }, candidates), /valid index/)
})

test('required report text does not force an absent name into the scene', () => {
  const input = world(note('resident_interest', {}))
  input.residents.push({ ...input.residents[0]!, id: 'lina', name: '莉娜' })
  const solo = { ...event(['momo'], ['riverside']), summary: '小狐想着回头告诉莉娜。' }
  assert.doesNotThrow(() => validateDailyEvent(solo, input, null))
  assert.throws(() => validateDailyEvent({ ...solo, title: '莉娜的石子' }, input, null), /unlisted resident/)
  assert.throws(() => validateDailyEvent({ ...solo, summary: '小狐说：“莉娜也喜欢。”' }, input, null), /unlisted resident/)
})
