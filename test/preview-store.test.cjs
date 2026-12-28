'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createPreviewStore } = require('../src/preview-store.cjs')

function manualTasks() {
  let nextId = 0
  const tasks = new Map()
  return {
    schedule(fn) {
      const id = ++nextId
      tasks.set(id, fn)
      return id
    },
    cancel(id) {
      tasks.delete(id)
    },
    run(id) {
      const task = tasks.get(id)
      tasks.delete(id)
      task?.()
    },
    count() {
      return tasks.size
    },
  }
}

test('does not convert when created and converts only after an explicit open', () => {
  const tasks = manualTasks()
  let conversions = 0
  const store = createPreviewStore(block => {
    conversions += 1
    return { input: { text: `input:${block}` }, output: { text: 'output' } }
  }, tasks)
  assert.equal(store.getSnapshot(), null)
  assert.equal(conversions, 0)
  store.open({ callId: 'one', toolName: 'tool', block: 'payload' })
  assert.equal(store.getSnapshot().status, 'loading')
  assert.equal(conversions, 0)
  tasks.run(1)
  assert.equal(store.getSnapshot().status, 'ready')
  assert.equal(store.getSnapshot().result.input.text, 'input:payload')
  assert.equal(conversions, 1)
})

test('switching replaces the previous pending conversion and close discards it', () => {
  const tasks = manualTasks()
  const converted = []
  const store = createPreviewStore(block => {
    converted.push(block)
    return { block }
  }, tasks)
  let notifications = 0
  const unsubscribe = store.subscribe(() => { notifications += 1 })

  store.open({ callId: 'one', toolName: 'tool', block: 'first' })
  store.open({ callId: 'two', toolName: 'tool', block: 'second' })
  assert.equal(tasks.count(), 1)
  tasks.run(1)
  tasks.run(2)
  assert.deepEqual(converted, ['second'])
  assert.equal(store.getSnapshot().callId, 'two')

  store.open({ callId: 'three', toolName: 'tool', block: 'third' })
  store.close()
  assert.equal(store.getSnapshot(), null)
  assert.equal(tasks.count(), 0)
  assert.deepEqual(converted, ['second'])
  assert.equal(notifications >= 4, true)
  unsubscribe()
})

test('reports conversion failure without leaving stale content', () => {
  const tasks = manualTasks()
  const store = createPreviewStore(() => { throw new Error('failed') }, tasks)
  store.open({ callId: 'one', toolName: 'tool', block: {} })
  tasks.run(1)
  assert.deepEqual(store.getSnapshot(), {
    status: 'error',
    id: 1,
    callId: 'one',
    toolName: 'tool',
  })
})
