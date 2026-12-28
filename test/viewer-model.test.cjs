'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { callState, collectToolCalls, readCallRaw } = require('../src/viewer-model.cjs')

function snapshotOf(entries) {
  return {
    order: entries.map(([key]) => key),
    nodes: { get(key) { return entries.find(([candidate]) => candidate === key)?.[1] } },
  }
}

function callNode(root) {
  return { kind: 'tool-call', data: { root } }
}

test('collects lightweight metadata and call state without parsing payloads', () => {
  const root = {
    kind: 'tool-result',
    callId: 'root-1',
    name: 'some_custom_tool',
    call: { name: 'some_custom_tool', argsRaw: '{"symbol":"A.B"}' },
    content: [{ type: 'text', text: '{"items":[{"file":"A.cs"}],"total":1}' }],
    isError: false,
    subCalls: [{
      phase: 'start',
      callId: 'child-1',
      name: 'child_tool',
      argsRaw: '{"x":1}',
      subCalls: [],
    }],
  }
  const snapshot = snapshotOf([
    ['user', { kind: 'user' }],
    ['first', callNode(root)],
    ['duplicate', callNode({ ...root })],
    ['second', callNode({
      kind: 'tool-result',
      callId: 'root-2',
      name: 'exit_plan_mode',
      call: { name: 'exit_plan_mode', argsRaw: '{"plan":"one\\ntwo"}' },
      content: [{ type: 'text', text: 'Plan approved.' }],
      isError: false,
      subCalls: [],
    })],
  ])
  const before = structuredClone(root)
  const calls = collectToolCalls(snapshot)
  assert.deepEqual(calls.map(call => [call.callId, call.depth, call.state]), [
    ['root-1', 0, 'completed'],
    ['child-1', 1, 'running'],
    ['root-2', 0, 'completed'],
  ])
  assert.equal(calls[0].input, undefined)
  assert.equal(calls[0].output, undefined)
  assert.equal(calls[0].source, root)
  assert.equal(callState(root), 'completed')
  assert.equal(callState(root.subCalls[0]), 'running')
  assert.deepEqual(root, before)
})

test('reads raw pane text without YAML conversion', () => {
  const block = {
    kind: 'tool-result',
    callId: 'one',
    name: 'tool',
    call: { name: 'tool', argsRaw: '{"symbol":"A.B"}' },
    content: [
      { type: 'text', text: '{"valid":[1,2]}' },
      { type: 'text', text: 'plain note' },
      { type: 'image', data: 'ignored' },
    ],
    isError: false,
    subCalls: [],
  }
  const raw = readCallRaw(block)
  assert.deepEqual(raw.input, { availability: 'recorded', raw: '{"symbol":"A.B"}' })
  assert.deepEqual(raw.output, {
    availability: 'recorded',
    texts: ['{"valid":[1,2]}', 'plain note'],
    text: '{"valid":[1,2]}\nplain note',
    otherTypes: ['image'],
  })
  assert.equal(JSON.stringify(raw).includes('ignored'), false)
})

test('maps lifecycle states and empty content', () => {
  const base = { callId: 'call', name: 'tool', subCalls: [] }
  const states = [
    [{ ...base, phase: 'preparing' }, 'preparing'],
    [{ ...base, phase: 'start', argsRaw: '{}' }, 'running'],
    [{ ...base, kind: 'tool-result', content: [], isError: false, meta: { stopped: true } }, 'stopped'],
    [{ ...base, kind: 'tool-result', content: [], isError: true, error: { code: 'interrupted' } }, 'stopped'],
    [{ ...base, kind: 'tool-result', content: [], isError: true, error: { code: 'DENIED' } }, 'failed'],
    [{ ...base, kind: 'tool-result', content: [], isError: false }, 'completed'],
  ]
  for (const [block, expected] of states) {
    const calls = collectToolCalls(snapshotOf([['call', callNode(block)]]))
    assert.equal(calls[0].state, expected)
  }
  assert.deepEqual(collectToolCalls(null), [])
  assert.equal(readCallRaw(states[2][0]).output.availability, 'empty')
})
