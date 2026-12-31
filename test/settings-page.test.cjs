'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const messages = require('../messages/en.json')
const { createSettingsPage } = require('../src/settings-page.cjs')
const { createSettingsController } = require('../src/settings-controller.cjs')

const React = {
  createElement(type, props, ...children) {
    const flat = children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false)
    if (typeof type === 'function') return type({ ...(props ?? {}), children: flat.length === 0 ? undefined : flat.length === 1 ? flat[0] : flat })
    return { type, props: props ?? {}, children: flat }
  },
  useSyncExternalStore(_subscribe, getSnapshot) {
    return getSnapshot()
  },
}

const SettingsPage = createSettingsPage(React)
const t = (key, params = {}) => messages[key].replace(/\{(\w+)\}/g, (match, name) => name in params ? String(params[name]) : match)

function findAll(node, predicate, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, found)
    return found
  }
  if (node === null || node === undefined || typeof node !== 'object') return found
  if (predicate(node)) found.push(node)
  for (const child of node.children) findAll(child, predicate, found)
  return found
}

function textOf(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(textOf).join('')
  if (node === null || node === undefined) return ''
  return textOf(node.children)
}

function createForm(order = ['yaml', 'json', 'raw'], autoConvertYaml = true) {
  const listeners = new Set()
  let result = null
  const form = {
    calls: [],
    state: {
      status: 'ready',
      writable: true,
      value: { formatOrder: order, autoConvertYaml },
    },
    setResult(value) { result = value },
    replace(patch) {
      form.state = { ...form.state, ...patch }
      for (const listener of [...listeners]) listener()
    },
    getSnapshot() { return form.state },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    set(field, value) {
      form.calls.push({ field, value })
      if (result !== null) return result
      form.replace({ value: { ...form.state.value, [field]: value } })
      return Promise.resolve(true)
    },
  }
  return form
}

function render(controller) {
  return SettingsPage({ t, controller })
}

function deferred() {
  let resolve
  const promise = new Promise(done => { resolve = done })
  return { promise, resolve }
}

test('renders the accepted order as an accessible ordered list', () => {
  const controller = createSettingsController(createForm())
  const tree = render(controller)
  assert.equal(findAll(tree, node => node.type === 'ol').length, 1)
  assert.equal(findAll(tree, node => node.props['aria-labelledby'] === 'dsh-toolview-fmt-settings-title').length, 1)
  const rows = findAll(tree, node => node.type === 'li')
  assert.deepEqual(rows.map(row => row.props['data-format']), ['yaml', 'json', 'raw'])
  assert.deepEqual(rows.map(row => textOf(row.children[0])), ['1', '2', '3'])
  assert.equal(rows.some(row => row.props['data-unreachable']), false)
  assert.equal(findAll(tree, node => node.props.className === 'dsh-toolview-fmt-settings-warning').length, 0)
  const buttons = findAll(tree, node => node.type === 'button')
  assert.equal(buttons.length, 7)
  const moves = buttons.filter(button => button.props.className === 'dsh-toolview-fmt-settings-move')
  assert.equal(moves[0].props.disabled, true)
  assert.equal(moves[0].props['aria-label'], 'Move YAML up')
  assert.equal(moves[1].props['aria-label'], 'Move YAML down')
  assert.equal(moves[5].props.disabled, true)
  const toggle = findAll(tree, node => node.props.role === 'switch')[0]
  assert.equal(toggle.props['aria-checked'], true)
  assert.equal(toggle.props.disabled, false)
  assert.equal(toggle.props['aria-labelledby'], 'dsh-toolview-fmt-settings-auto-yaml-label')
  assert.equal(toggle.props['aria-describedby'], 'dsh-toolview-fmt-settings-auto-yaml-description')
  const status = findAll(tree, node => node.props.role === 'status')[0]
  assert.equal(status.props['aria-live'], 'polite')
  assert.equal(status.children[0], '')
  controller.dispose()
})

test('dims formats after raw and still leaves their move buttons available', () => {
  const controller = createSettingsController(createForm(['yaml', 'raw', 'json']))
  const tree = render(controller)
  const rows = findAll(tree, node => node.type === 'li')
  assert.deepEqual(rows.map(row => row.props['data-unreachable']), [undefined, undefined, true])
  const jsonRow = rows[2]
  assert.equal(textOf(jsonRow).includes('Placed after raw text, so this format never runs.'), true)
  const buttons = findAll(jsonRow, node => node.type === 'button')
  assert.equal(buttons[0].props['aria-label'], 'Move Formatted JSON up')
  assert.equal(buttons[0].props.disabled, false)
  assert.equal(buttons[1].props.disabled, true)

  controller.dispose()
})

test('raw first dims both later formats while preserving their reorder controls', () => {
  const controller = createSettingsController(createForm(['raw', 'yaml', 'json']))
  const rows = findAll(render(controller), node => node.type === 'li')
  assert.deepEqual(rows.map(row => row.props['data-unreachable']), [undefined, true, true])
  for (const row of rows.slice(1)) {
    const buttons = findAll(row, node => node.type === 'button')
    assert.equal(buttons[0].props.disabled, false)
  }
  controller.dispose()
})

test('shows loading and read-only states without usable move buttons', () => {
  const loadingForm = createForm()
  loadingForm.state = { status: 'loading', writable: false, value: undefined }
  const loading = createSettingsController(loadingForm)
  const loadingTree = render(loading)
  assert.equal(findAll(loadingTree, node => node.type === 'ol').length, 0)
  assert.equal(textOf(findAll(loadingTree, node => node.props.role === 'status')[0]), 'Loading settings…')
  loading.dispose()

  const readOnlyForm = createForm()
  readOnlyForm.state.writable = false
  const readOnly = createSettingsController(readOnlyForm)
  const readOnlyTree = render(readOnly)
  assert.equal(textOf(findAll(readOnlyTree, node => node.props.role === 'status')[0]), 'This configuration is read-only and cannot be changed here.')
  assert.equal(findAll(readOnlyTree, node => node.type === 'button').every(button => button.props.disabled), true)
  readOnly.dispose()
})

test('clicking move writes once, shows progress, and confirms the accepted order', async () => {
  const form = createForm()
  const controller = createSettingsController(form)
  const pending = deferred()
  form.setResult(pending.promise)
  const downYaml = findAll(render(controller), node =>
    node.type === 'button' && node.props['aria-label'] === 'Move YAML down')[0]
  downYaml.props.onClick()
  assert.deepEqual(form.calls, [{ field: 'formatOrder', value: ['json', 'yaml', 'raw'] }])

  const pendingTree = render(controller)
  assert.equal(textOf(findAll(pendingTree, node => node.props.role === 'status')[0]), 'Saving settings…')
  assert.equal(findAll(pendingTree, node => node.type === 'button').every(button => button.props.disabled), true)
  assert.deepEqual(findAll(pendingTree, node => node.type === 'li').map(row => row.props['data-format']), ['yaml', 'json', 'raw'])

  form.replace({ value: { formatOrder: ['json', 'yaml', 'raw'] } })
  pending.resolve(true)
  await Promise.resolve()
  await Promise.resolve()
  const savedTree = render(controller)
  assert.equal(textOf(findAll(savedTree, node => node.props.role === 'status')[0]), 'Settings saved.')
  assert.deepEqual(findAll(savedTree, node => node.type === 'li').map(row => row.props['data-format']), ['json', 'yaml', 'raw'])
  controller.dispose()
})

test('refusal and transport errors are announced as errors without changing rows', async () => {
  for (const [result, message] of [
    [Promise.resolve(false), 'Could not save this setting. The last accepted setting is shown.'],
    [Promise.reject(new Error('offline')), 'Could not reach DSH. The last accepted setting is shown.'],
  ]) {
    const form = createForm()
    const controller = createSettingsController(form)
    form.setResult(result)
    await controller.move('yaml', 1)
    const tree = render(controller)
    const status = findAll(tree, node => node.props.role === 'status')[0]
    assert.equal(status.props['data-kind'], 'error')
    assert.equal(textOf(status), message)
    assert.deepEqual(findAll(tree, node => node.type === 'li').map(row => row.props['data-format']), ['yaml', 'json', 'raw'])
    controller.dispose()
  }
})

test('clicking the switch writes a boolean without optimistic UI and saves the accepted value', async () => {
  const form = createForm()
  const controller = createSettingsController(form)
  const pending = deferred()
  form.setResult(pending.promise)
  const toggle = findAll(render(controller), node => node.props.role === 'switch')[0]
  toggle.props.onClick()
  assert.deepEqual(form.calls, [{ field: 'autoConvertYaml', value: false }])

  const pendingTree = render(controller)
  assert.equal(findAll(pendingTree, node => node.props.role === 'switch')[0].props['aria-checked'], true)
  assert.equal(findAll(pendingTree, node => node.props.role === 'switch')[0].props.disabled, true)
  assert.equal(findAll(pendingTree, node => node.type === 'button').every(button => button.props.disabled), true)
  assert.equal(textOf(findAll(pendingTree, node => node.props.role === 'status')[0]), 'Saving settings…')

  form.replace({ value: { ...form.state.value, autoConvertYaml: false } })
  pending.resolve(true)
  await Promise.resolve()
  await Promise.resolve()
  const savedTree = render(controller)
  assert.equal(findAll(savedTree, node => node.props.role === 'switch')[0].props['aria-checked'], false)
  assert.equal(textOf(findAll(savedTree, node => node.props.role === 'status')[0]), 'Settings saved.')
  const rows = findAll(savedTree, node => node.type === 'li')
  assert.deepEqual(rows.map(row => row.props['data-skipped']), [true, undefined, undefined])
  assert.match(textOf(rows[0]), /YAML conversion is off, so this format is skipped\./)
  const yamlMoves = findAll(rows[0], node => node.props.className === 'dsh-toolview-fmt-settings-move')
  assert.equal(yamlMoves[1].props.disabled, false)
  controller.dispose()
})

test('YAML being off dims only its row and preserves the remaining reachability warnings', async () => {
  const form = createForm(['yaml', 'raw', 'json'], false)
  const controller = createSettingsController(form)
  const tree = render(controller)
  assert.equal(findAll(tree, node => node.props.role === 'switch')[0].props['aria-checked'], false)
  const rows = findAll(tree, node => node.type === 'li')
  assert.deepEqual(rows.map(row => row.props['data-skipped']), [true, undefined, undefined])
  assert.deepEqual(rows.map(row => row.props['data-unreachable']), [undefined, undefined, true])
  assert.match(textOf(rows[0]), /YAML conversion is off, so this format is skipped\./)
  assert.match(textOf(rows[2]), /Placed after raw text, so this format never runs\./)
  const yamlMoves = findAll(rows[0], node => node.props.className === 'dsh-toolview-fmt-settings-move')
  assert.equal(yamlMoves[0].props.disabled, true)
  assert.equal(yamlMoves[1].props.disabled, false)

  findAll(tree, node => node.props.role === 'switch')[0].props.onClick()
  await Promise.resolve()
  await Promise.resolve()
  const enabled = render(controller)
  const enabledRows = findAll(enabled, node => node.type === 'li')
  assert.deepEqual(enabledRows.map(row => row.props['data-skipped']), [undefined, undefined, undefined])
  assert.equal(enabledRows[0].props['data-unreachable'], undefined)
  assert.equal(textOf(enabledRows[0]).includes('YAML conversion is off'), false)
  assert.equal(findAll(enabled, node => node.props.role === 'switch')[0].props['aria-checked'], true)
  controller.dispose()
})
