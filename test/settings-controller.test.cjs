'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createSettingsController } = require('../src/settings-controller.cjs')

function deferred() {
  let resolve
  let reject
  const promise = new Promise((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

function createForm(options = {}) {
  const listeners = new Set()
  const calls = []
  let nextResult
  const form = {
    state: {
      status: options.status ?? 'ready',
      value: options.value === undefined ? { formatOrder: ['yaml', 'json', 'raw'] } : options.value,
      writable: options.writable ?? true,
    },
    calls,
    setResult(result) { nextResult = result },
    emit() { for (const listener of [...listeners]) listener() },
    replace(patch) {
      form.state = { ...form.state, ...patch }
      form.emit()
    },
    getSnapshot() { return form.state },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    set(field, value) {
      calls.push({ field, value })
      if (nextResult === 'throw') throw new RangeError('sync')
      if (nextResult === 'reject') return Promise.reject(new Error('offline'))
      if (nextResult === 'false') return Promise.resolve(false)
      if (nextResult && typeof nextResult.then === 'function') return nextResult
      form.replace({ value: { ...form.state.value, [field]: value } })
      return Promise.resolve(true)
    },
  }
  return form
}

test('reports loading and read-only snapshots without allowing writes', async () => {
  const loading = createForm({ status: 'loading', writable: false })
  const loadingController = createSettingsController(loading)
  assert.equal(loadingController.getSnapshot().canWrite, false)
  assert.equal(loadingController.getSnapshot().rows.length, 3)
  assert.equal(loadingController.getSnapshot().autoConvertYaml, true)
  assert.equal(await loadingController.move('yaml', 1), false)
  assert.equal(await loadingController.setAutoConvertYaml(false), false)
  assert.equal(loading.calls.length, 0)
  loadingController.dispose()

  const readOnly = createForm({ writable: false })
  const readOnlyController = createSettingsController(readOnly)
  assert.equal(readOnlyController.getSnapshot().writable, false)
  assert.equal(await readOnlyController.move('yaml', 1), false)
  assert.equal(await readOnlyController.setAutoConvertYaml(false), false)
  assert.equal(readOnly.calls.length, 0)
  readOnlyController.dispose()
})

test('moves a format with one complete-array write and disables overlapping writes', async () => {
  const form = createForm()
  const controller = createSettingsController(form)
  const changes = []
  controller.subscribe(() => changes.push(controller.getSnapshot()))
  const pending = deferred()
  form.setResult(pending.promise)

  const first = controller.move('yaml', 1)
  assert.equal(form.calls.length, 1)
  assert.deepEqual(form.calls[0], { field: 'formatOrder', value: ['json', 'yaml', 'raw'] })
  assert.equal(controller.getSnapshot().writing, true)
  assert.equal(controller.getSnapshot().canWrite, false)
  assert.equal(await controller.move('json', 1), false)
  assert.equal(form.calls.length, 1)

  form.replace({ value: { formatOrder: ['json', 'yaml', 'raw'] } })
  assert.deepEqual(controller.getSnapshot().order, ['json', 'yaml', 'raw'])
  assert.equal(controller.getSnapshot().writing, true)
  pending.resolve(true)
  assert.equal(await first, true)
  assert.equal(controller.getSnapshot().writing, false)
  assert.equal(controller.getSnapshot().notice, 'saved')
  assert.ok(changes.length >= 3)
  assert.deepEqual(controller.getSnapshot().rows.map(row => row.unreachable), [false, false, false])
  controller.dispose()
})

test('moving raw above a format marks everything after raw unreachable but stays movable', async () => {
  const form = createForm({ value: { formatOrder: ['yaml', 'json', 'raw'] } })
  const controller = createSettingsController(form)
  assert.equal(await controller.move('raw', -1), true)
  assert.deepEqual(form.calls.at(-1).value, ['yaml', 'raw', 'json'])
  assert.deepEqual(controller.getSnapshot().rows.map(row => row.unreachable), [false, false, true])
  assert.equal(await controller.move('json', -1), true)
  assert.deepEqual(form.calls.at(-1).value, ['yaml', 'json', 'raw'])
  assert.deepEqual(controller.getSnapshot().rows.map(row => row.unreachable), [false, false, false])
  controller.dispose()
})

test('boundary and unknown moves do not write', async () => {
  const form = createForm()
  const controller = createSettingsController(form)
  assert.equal(await controller.move('yaml', -1), false)
  assert.equal(await controller.move('raw', 1), false)
  assert.equal(await controller.move('missing', 1), false)
  assert.equal(form.calls.length, 0)
  controller.dispose()
})

test('toggles YAML conversion with one boolean write and blocks overlapping edits', async () => {
  const form = createForm()
  const controller = createSettingsController(form)
  const pending = deferred()
  form.setResult(pending.promise)

  const first = controller.setAutoConvertYaml(false)
  assert.deepEqual(form.calls, [{ field: 'autoConvertYaml', value: false }])
  assert.equal(controller.getSnapshot().autoConvertYaml, true)
  assert.equal(controller.getSnapshot().writing, true)
  assert.equal(controller.getSnapshot().canWrite, false)
  assert.equal(await controller.setAutoConvertYaml(true), false)
  assert.equal(await controller.move('yaml', 1), false)
  assert.equal(form.calls.length, 1)

  form.replace({ value: { ...form.state.value, autoConvertYaml: false } })
  assert.equal(controller.getSnapshot().autoConvertYaml, false)
  assert.deepEqual(controller.getSnapshot().order, ['yaml', 'json', 'raw'])
  pending.resolve(true)
  assert.equal(await first, true)
  assert.equal(controller.getSnapshot().writing, false)
  assert.equal(controller.getSnapshot().notice, 'saved')
  controller.dispose()
})

test('the YAML switch ignores unchanged, invalid, and unsupported values', async () => {
  const form = createForm({ value: { formatOrder: ['yaml', 'json', 'raw'], autoConvertYaml: false } })
  const controller = createSettingsController(form)
  assert.equal(controller.getSnapshot().autoConvertYaml, false)
  assert.equal(await controller.setAutoConvertYaml(false), false)
  assert.equal(await controller.setAutoConvertYaml('true'), false)
  assert.equal(await controller.setAutoConvertYaml(1), false)
  assert.equal(form.calls.length, 0)

  form.replace({ value: { formatOrder: ['yaml', 'json', 'raw'], autoConvertYaml: 'invalid' } })
  assert.equal(controller.getSnapshot().autoConvertYaml, true)
  controller.dispose()
})

test('a failed YAML switch keeps the accepted value and reports the failure', async () => {
  for (const [result, notice] of [
    ['false', 'rejected'],
    ['reject', 'failed'],
    ['throw', 'failed'],
  ]) {
    const form = createForm()
    const controller = createSettingsController(form)
    form.setResult(result)
    assert.equal(await controller.setAutoConvertYaml(false), false)
    assert.equal(controller.getSnapshot().autoConvertYaml, true)
    assert.equal(controller.getSnapshot().writing, false)
    assert.equal(controller.getSnapshot().notice, notice)
    assert.deepEqual(controller.getSnapshot().order, ['yaml', 'json', 'raw'])
    controller.dispose()
  }
})

test('refused and rejected writes keep the accepted order and report their cause', async () => {
  const refused = createForm()
  const refusedController = createSettingsController(refused)
  refused.setResult('false')
  assert.equal(await refusedController.move('yaml', 1), false)
  assert.equal(refusedController.getSnapshot().notice, 'rejected')
  assert.deepEqual(refusedController.getSnapshot().order, ['yaml', 'json', 'raw'])

  const offline = createForm()
  const offlineController = createSettingsController(offline)
  offline.setResult('reject')
  assert.equal(await offlineController.move('yaml', 1), false)
  assert.equal(offlineController.getSnapshot().notice, 'failed')
  assert.deepEqual(offlineController.getSnapshot().order, ['yaml', 'json', 'raw'])

  const syncFailure = createForm()
  const syncController = createSettingsController(syncFailure)
  syncFailure.setResult('throw')
  assert.equal(await syncController.move('yaml', 1), false)
  assert.equal(syncController.getSnapshot().notice, 'failed')
  refusedController.dispose()
  offlineController.dispose()
  syncController.dispose()
})

test('external updates change rows and clear stale notices once idle', async () => {
  const form = createForm()
  const controller = createSettingsController(form)
  const pending = deferred()
  form.setResult(pending.promise)
  const result = controller.move('yaml', 1)
  form.replace({ value: { formatOrder: ['yaml', 'json', 'raw'] } })
  pending.resolve(false)
  await result
  assert.equal(controller.getSnapshot().notice, 'rejected')

  form.replace({
    value: { formatOrder: ['raw', 'yaml', 'json'], autoConvertYaml: false },
    writable: false,
  })
  assert.equal(controller.getSnapshot().notice, null)
  assert.equal(controller.getSnapshot().writable, false)
  assert.equal(controller.getSnapshot().autoConvertYaml, false)
  assert.deepEqual(controller.getSnapshot().rows.map(row => row.unreachable), [false, true, true])
  assert.equal(controller.getSnapshot().canWrite, false)
  controller.dispose()
})

test('a completed write after disposal notifies nobody and updates nothing', async () => {
  const form = createForm()
  const controller = createSettingsController(form)
  let notified = 0
  controller.subscribe(() => { notified += 1 })
  const pending = deferred()
  form.setResult(pending.promise)
  const result = controller.move('yaml', 1)
  const before = notified
  controller.dispose()
  form.replace({ value: { formatOrder: ['json', 'yaml', 'raw'] } })
  pending.resolve(true)
  assert.equal(await result, false)
  assert.equal(notified, before)
  assert.deepEqual(controller.getSnapshot().order, ['yaml', 'json', 'raw'])
})
