'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')

const input = { type: 'text', text: '{"a":1,"items":[2,3]}' }
const result = { isError: false, value: { raw: true }, content: [input] }
const exec = { name: 'fixture', parent: undefined, definition: {} }

function harness() {
  const warnings = []
  let listener
  const ctx = {
    logger: { warn(message) { warnings.push(message) } },
    on(name, handler) {
      assert.equal(name, 'tools/post-execute')
      listener = handler
      return () => { listener = undefined }
    },
  }
  return {
    ctx,
    warnings,
    listener: () => listener,
  }
}

async function loadPlugin() {
  return import('../index.js')
}

async function applyMode(mode, options = {}) {
  const plugin = await loadPlugin()
  const state = harness()
  plugin.apply(state.ctx, { modelOutput: mode })
  assert.notEqual(state.listener(), undefined)
  const invoke = (execution = exec, outcome = result, next = async () => ({ kind: 'accept' })) =>
    state.listener()(execution, outcome, next)
  return { invoke, warnings: state.warnings, plugin }
}

test('config defaults to off and validates the three modes', async () => {
  const { Config } = await loadPlugin()
  assert.equal(Config({}).modelOutput, 'off')
  assert.equal(Config({ modelOutput: 'json' }).modelOutput, 'json')
  assert.equal(Config({ modelOutput: 'yaml' }).modelOutput, 'yaml')
  assert.throws(() => Config({ modelOutput: 'pretty' }))
})

test('off and invalid direct configurations register no listener', async () => {
  const plugin = await loadPlugin()
  const state = harness()
  plugin.apply(state.ctx, {})
  plugin.apply(state.ctx, { modelOutput: 'off' })
  assert.equal(state.listener(), undefined)
})

test('formats a successful direct result without mutating it', async () => {
  const { invoke } = await applyMode('json')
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
  const { invoke } = await applyMode('yaml')
  const decision = await invoke()
  assert.equal(decision.content[0].text, 'a: 1\nitems:\n  - 2\n  - 3')
})

test('does not rewrite blocks, replaced values, errors, or ineligible content', async () => {
  const { invoke } = await applyMode('json')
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

test('a non-JSON result is left unchanged even under YAML mode', async () => {
  const { invoke } = await applyMode('yaml')
  const plain = [{ type: 'text', text: 'Build succeeded' }]
  const outcome = { ...result, content: plain }
  assert.deepEqual(await invoke(exec, outcome), { kind: 'accept' })
})

test('conversion failures keep the decision and log no result content', async () => {
  const { invoke, warnings } = await applyMode('json')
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
