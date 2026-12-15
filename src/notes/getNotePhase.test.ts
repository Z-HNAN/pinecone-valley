import assert from 'node:assert/strict'
import test from 'node:test'
import type { WorldNote } from '../types/world.ts'
import { getNotePhase } from './getNotePhase.ts'

const note: WorldNote = {
  type: 'new_place',
  status: 'pending',
  createdDay: 5,
  targetDay: 10,
  title: '新地点',
  content: '正在酝酿。',
  payload: {},
}

test('getNotePhase derives every phase boundary without persisted state', () => {
  assert.equal(getNotePhase(7, null), null)
  assert.equal(getNotePhase(7, note), 'foreshadow')
  assert.equal(getNotePhase(9, note), 'pre_arrival')
  assert.equal(getNotePhase(10, note), 'arrival')
  assert.equal(getNotePhase(11, note), 'overdue')
})
