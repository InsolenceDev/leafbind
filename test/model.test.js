import test from 'node:test'
import assert from 'node:assert/strict'
import { History, slots, shift, insert, rotate, duplicate, filename, pageRange } from '../src/model.js'

const pages = slots(1, 7)
const selection = (...indices) => new Set(indices.map(i => pages[i].id))
const indices = pages => pages.map(p => p.index)

test('shift each selected run, including a run at the edge', () => {
  const chosen = selection(0, 2, 3, 6)
  assert.deepEqual(indices(shift(pages, chosen, -1)), [0, 2, 3, 1, 4, 6, 5])
  assert.deepEqual(indices(shift(pages, chosen, 1)), [1, 0, 4, 2, 3, 5, 6])
})

test('drag a group across a boundary inside the original selection', () => {
  assert.deepEqual(indices(insert(pages, selection(1, 4, 5), 5)), [0, 2, 3, 1, 4, 5, 6])
  assert.deepEqual(indices(insert(pages, selection(1, 4, 5), 7)), [0, 2, 3, 6, 1, 4, 5])
})

test('copies have independent ids and rotate without changing the original', () => {
  const frame = duplicate(pages, selection(2, 4))
  assert.deepEqual(indices(frame.pages), [0, 1, 2, 3, 4, 2, 4, 5, 6])
  assert.equal(new Set(frame.pages.map(p => p.id)).size, 9)
  let turned = rotate(frame.pages, frame.selected)
  assert.deepEqual(turned.map(p => p.angle), [0, 0, 0, 0, 0, 90, 90, 0, 0])
  for (let i = 0; i < 3; i++) turned = rotate(turned, frame.selected)
  assert.deepEqual(turned, frame.pages)
})

test('merge overlapping page ranges, keeping output order', () => {
  assert.deepEqual(indices(pageRange(pages, '7, 2-4, 3 – 5, 4')), [1, 2, 3, 4, 6])
  for (const input of ['', '0', '4-3', '3,', '1.2', '2-8', '1, -2']) {
    assert.throws(() => pageRange(pages, input))
  }
})

test('normalize output names', () => {
  assert.equal(filename('...'), 'Leafbind.pdf')
  assert.equal(filename('Travel/Guide.pdf.PDF '), 'Travel-Guide.pdf')
})

test('retain references while undo or redo is possible, release discarded branches', () => {
  const h = new History()
  const frame = source => ({ pages: slots(source, 1), selected: new Set() })
  h.replace(frame(1))
  h.commit(frame(2))
  h.undo()
  assert.deepEqual(h.usedSources(), new Set([1, 2]))
  h.redo()
  assert.equal(h.current.pages[0].source, 2)
  h.undo()
  h.commit(frame(3))
  assert.deepEqual(h.usedSources(), new Set([1, 3]))
  assert.equal(h.future.length, 0)
  for (let i = 4; i <= 53; i++) h.commit(frame(i))
  assert.equal(h.past.length, 50)
  assert.equal(h.usedSources().has(1), false)
  h.replace(frame(54))
  assert.deepEqual(h.usedSources(), new Set([54]))
})
