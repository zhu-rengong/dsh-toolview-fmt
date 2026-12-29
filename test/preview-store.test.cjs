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
  const store = createPreviewStore(request => {
    conversions += 1
    return `${request.format ?? 'yaml'}:${request.text}`
  }, tasks)
  assert.equal(store.getSnapshot(), null)
  assert.equal(conversions, 0)
  store.open({ kind: 'input', toolName: 'tool', text: 'payload', format: 'json' })
  assert.equal(store.getSnapshot().status, 'loading')
  assert.equal(conversions, 0)
  tasks.run(1)
  assert.equal(store.getSnapshot().status, 'ready')
  assert.equal(store.getSnapshot().result, 'json:payload')
  assert.equal(conversions, 1)

  store.open({ kind: 'output', toolName: 'tool', text: 'a: 1\n', format: 'yaml' })
  tasks.run(2)
  assert.equal(store.getSnapshot().result, 'yaml:a: 1\n')
})

test('switching replaces the previous pending conversion and close discards it', () => {
  const tasks = manualTasks()
  const converted = []
  const store = createPreviewStore(request => {
    converted.push(request.text)
    return request.text
  }, tasks)
  let notifications = 0
  const unsubscribe = store.subscribe(() => { notifications += 1 })

  store.open({ kind: 'input', toolName: 'tool', text: 'first' })
  store.open({ kind: 'output', toolName: 'tool', text: 'second' })
  assert.equal(tasks.count(), 1)
  tasks.run(1)
  tasks.run(2)
  assert.deepEqual(converted, ['second'])
  assert.equal(store.getSnapshot().kind, 'output')

  store.open({ kind: 'input', toolName: 'tool', text: 'third' })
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
  store.open({ kind: 'input', toolName: 'tool', text: 'payload' })
  tasks.run(1)
  assert.deepEqual(store.getSnapshot(), {
    status: 'error',
    id: 1,
    kind: 'input',
    toolName: 'tool',
  })
})
