'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { DEFAULT_FORMAT_ORDER } = require('../src/format-order.cjs')

const JSON_FIRST = ['json', 'yaml', 'raw']
const YAML_ONLY = ['yaml', 'raw', 'json']
const input = { type: 'text', text: '{"a":1,"items":[2,3]}' }
const result = { isError: false, value: { raw: true }, content: [input] }
const exec = { name: 'fixture', parent: undefined, definition: {} }

function harness() {
  const warnings = []
  let listener
  const settingsRegistrations = []
  const effects = []
  const ctx = {
    fiber: { id: 'plugin-fiber' },
    logger: { warn(message) { warnings.push(message) } },
    on(name, handler) {
      assert.equal(name, 'tools/post-execute')
      listener = handler
      return () => { listener = undefined }
    },
    inject(services, callback) {
      if (!services.includes('settings')) return
      callback({
        effect(fn) {
          const cleanup = fn()
          effects.push(cleanup)
          return cleanup
        },
        settings: {
          configure(presentation, owner) {
            settingsRegistrations.push({ presentation, owner })
            return () => {}
          },
        },
      })
    },
  }
  return {
    ctx,
    warnings,
    settingsRegistrations,
    listener: () => listener,
    disposeSettings: () => { for (const cleanup of effects) cleanup?.() },
  }
}

async function loadPlugin() {
  return import('../index.js')
}

function configFor(state, initial = DEFAULT_FORMAT_ORDER, autoConvertYaml = true) {
  state.order = [...initial]
  state.autoConvertYaml = autoConvertYaml
  return {
    formatOrder: { get: () => state.order },
    autoConvertYaml: { get: () => state.autoConvertYaml },
  }
}

async function applyOrder(order = DEFAULT_FORMAT_ORDER, autoConvertYaml = true) {
  const plugin = await loadPlugin()
  const state = harness()
  plugin.apply(state.ctx, configFor(state, order, autoConvertYaml))
  assert.notEqual(state.listener(), undefined)
  const invoke = (execution = exec, outcome = result, next = async () => ({ kind: 'accept' })) =>
    state.listener()(execution, outcome, next)
  return { invoke, warnings: state.warnings, state, plugin }
}

test('config defaults to YAML conversion on, YAML, formatted JSON, then raw, and rejects invalid shapes', async () => {
  const { Config } = await loadPlugin()
  const config = Config({})
  assert.equal(config.autoConvertYaml.get(), true)
  assert.deepEqual(config.formatOrder.get(), ['yaml', 'json', 'raw'])
  assert.equal('modelOutput' in config, false)
  assert.equal(Config({ autoConvertYaml: false }).autoConvertYaml.get(), false)
  assert.equal(Config({ autoConvertYaml: true }).autoConvertYaml.get(), true)
  assert.deepEqual(Config({ formatOrder: ['raw', 'yaml', 'json'] }).formatOrder.get(), ['raw', 'yaml', 'json'])
  for (const value of [
    ['json', 'raw'],
    ['json', 'raw', 'yaml', 'raw'],
    ['json', 'pretty', 'raw'],
  ]) {
    assert.throws(() => Config({ formatOrder: value }))
  }
  for (const value of ['false', 0, 1, {}]) {
    assert.throws(() => Config({ autoConvertYaml: value }))
  }
})

test('invalid duplicate orders fail activation', async () => {
  const plugin = await loadPlugin()
  const state = harness()
  assert.throws(() => plugin.apply(state.ctx, configFor(state, ['yaml', 'yaml', 'raw'])))
  assert.equal(state.listener(), undefined)
})

test('declares its own settings page and keeps the listener installed in every order', async () => {
  const { invoke, state, warnings } = await applyOrder(['raw', 'json', 'yaml'])
  assert.deepEqual(state.settingsRegistrations, [{
    presentation: { auto: false },
    owner: { id: 'plugin-fiber' },
  }])
  assert.deepEqual(await invoke(), { kind: 'accept' })
  assert.equal(warnings.length, 0)
  state.disposeSettings()
})

test('reads the current order for every result without registering again', async () => {
  const { invoke, state } = await applyOrder()
  assert.equal((await invoke()).content[0].text, 'a: 1\nitems:\n  - 2\n  - 3')
  state.order = JSON_FIRST
  assert.equal((await invoke()).content[0].text, '{\n  "a": 1,\n  "items": [\n    2,\n    3\n  ]\n}')
  state.order = ['raw', 'yaml', 'json']
  assert.deepEqual(await invoke(), { kind: 'accept' })
})

test('reads the current YAML switch for every result and keeps the saved order', async () => {
  const { invoke, state } = await applyOrder(['yaml', 'json', 'raw'], false)
  assert.deepEqual(await invoke(), {
    kind: 'accept',
    content: [{ type: 'text', text: '{\n  "a": 1,\n  "items": [\n    2,\n    3\n  ]\n}' }],
  })
  assert.deepEqual(state.order, ['yaml', 'json', 'raw'])

  state.autoConvertYaml = true
  assert.equal((await invoke()).content[0].text, 'a: 1\nitems:\n  - 2\n  - 3')
  assert.deepEqual(state.order, ['yaml', 'json', 'raw'])

  state.order = ['yaml', 'raw', 'json']
  state.autoConvertYaml = false
  assert.deepEqual(await invoke(), { kind: 'accept' })
})

test('disabling YAML still leaves formatted JSON available when it precedes raw', async () => {
  const { invoke } = await applyOrder(['json', 'yaml', 'raw'], false)
  assert.equal((await invoke()).content[0].text, '{\n  "a": 1,\n  "items": [\n    2,\n    3\n  ]\n}')

  const rawFirst = await applyOrder(['raw', 'yaml', 'json'], false)
  assert.deepEqual(await rawFirst.invoke(), { kind: 'accept' })
})

test('formats a successful direct result without mutating it', async () => {
  const { invoke } = await applyOrder(JSON_FIRST)
  const downstream = { kind: 'accept', content: [{ ...input, text: '{"b":2}' }], additionalContexts: [{ id: 1 }] }
  const decision = await invoke(exec, result, async () => downstream)
  assert.deepEqual(decision, {
    kind: 'accept',
    content: [{ type: 'text', text: '{\n  "b": 2\n}' }],
    additionalContexts: [{ id: 1 }],
  })
  assert.equal(result.content[0], input)
  assert.equal(input.text, '{"a":1,"items":[2,3]}')
  assert.equal(downstream.content[0].text, '{"b":2}')
  assert.equal('value' in decision, false)
})

test('uses the original result content when downstream accepts it unchanged', async () => {
  const { invoke } = await applyOrder()
  const decision = await invoke()
  assert.equal(decision.content[0].text, 'a: 1\nitems:\n  - 2\n  - 3')
})

test('does not rewrite blocks, replaced values, errors, or ineligible content', async () => {
  const { invoke } = await applyOrder(JSON_FIRST)
  const block = { kind: 'block', feedback: [{ type: 'text', text: 'denied' }] }
  assert.equal(await invoke(exec, result, async () => block), block)

  const valueDecision = { kind: 'accept', value: { replaced: true } }
  assert.equal(await invoke(exec, result, async () => valueDecision), valueDecision)

  const failed = { ...result, isError: true }
  assert.deepEqual(await invoke(exec, failed), { kind: 'accept' })

  const nested = { ...exec, parent: { token: Symbol('parent') } }
  assert.deepEqual(await invoke(nested), { kind: 'accept' })

  const finalized = { ...exec, definition: { finalizeContent() {} } }
  assert.deepEqual(await invoke(finalized), { kind: 'accept' })

  for (const content of [
    [],
    [input, { type: 'text', text: 'other' }],
    [{ type: 'image', attachment: { attachmentId: 'image' } }],
    [{ type: 'text', text: 42 }],
    [{ type: 'text', text: 'not json' }],
  ]) {
    const outcome = { ...result, content }
    assert.deepEqual(await invoke(exec, outcome), { kind: 'accept' })
  }
})

test('a non-JSON result is left unchanged under every order', async () => {
  for (const order of [['yaml', 'json', 'raw'], JSON_FIRST, YAML_ONLY]) {
    const { invoke } = await applyOrder(order)
    const plain = [{ type: 'text', text: 'Build succeeded' }]
    const outcome = { ...result, content: plain }
    assert.deepEqual(await invoke(exec, outcome), { kind: 'accept' })
  }
})

test('conversion failures keep the decision and log no result content', async () => {
  const { invoke, warnings } = await applyOrder(JSON_FIRST)
  const secret = 'secret tool output'
  const broken = {
    get type() { return 'text' },
    get text() { throw new RangeError(secret) },
  }
  const outcome = { ...result, content: [broken] }
  const decision = await invoke(exec, outcome)
  assert.deepEqual(decision, { kind: 'accept' })
  assert.equal(warnings.length, 1)
  assert.match(warnings[0], /fixture/)
  assert.match(warnings[0], /RangeError/)
  assert.equal(warnings[0].includes(secret), false)
})
