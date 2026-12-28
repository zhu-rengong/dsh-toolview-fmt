'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { collectToolCalls } = require('../src/viewer-model.cjs')

function snapshotOf(entries) {
  return {
    order: entries.map(([key]) => key),
    nodes: { get(key) { return entries.find(([candidate]) => candidate === key)?.[1] } },
  }
}

function callNode(root) {
  return { kind: 'tool-call', data: { root } }
}

test('collects every tool call recursively without filtering by tool name', () => {
  const root = {
    kind: 'tool-result',
    callId: 'root-1',
    name: 'some_custom_tool',
    call: { name: 'some_custom_tool', argsRaw: '{"symbol":"A.B"}' },
    content: [{ type: 'text', text: '{"items":[{"file":"A.cs","line":12}],"total":1}' }],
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
    ['second', callNode({
      kind: 'tool-result',
      callId: 'root-2',
      name: 'another_tool',
      call: { name: 'another_tool', argsRaw: 'not json' },
      content: [{ type: 'text', text: 'plain output' }],
      isError: false,
      subCalls: [],
    })],
  ])
  const before = structuredClone(root)
  const calls = collectToolCalls(snapshot)
  assert.deepEqual(calls.map(call => [call.callId, call.depth]), [
    ['root-1', 0],
    ['child-1', 1],
    ['root-2', 0],
  ])
  assert.equal(calls[0].name, 'some_custom_tool')
  assert.match(calls[0].input.text, /\n  "symbol": "A\.B"\n/)
  assert.match(calls[0].output.text, /\n      "file": "A\.cs"/)
  assert.equal(calls[1].state, 'running')
  assert.equal(calls[1].input.text, '{\n  "x": 1\n}')
  assert.equal(calls[1].output.availability, 'pending')
  assert.equal(calls[2].input.text, 'not json')
  assert.equal(calls[2].output.text, 'plain output')
  assert.deepEqual(root, before)
})

test('preserves invalid JSON and separates output text from non-text blocks', () => {
  const snapshot = snapshotOf([['one', callNode({
    kind: 'tool-result',
    callId: 'one',
    name: 'tool',
    call: { name: 'tool', argsRaw: '{"unterminated":' },
    content: [
      { type: 'text', text: '{"valid":[1,2]}' },
      { type: 'text', text: 'plain note' },
      { type: 'image', data: 'ignored' },
    ],
    isError: false,
    subCalls: [],
  })]])
  const [call] = collectToolCalls(snapshot)
  assert.equal(call.input.text, '{"unterminated":')
  assert.equal(call.output.text, '{\n  "valid": [\n    1,\n    2\n  ]\n}\n\nplain note')
  assert.deepEqual(call.output.otherTypes, ['image'])
  assert.equal(JSON.stringify(call).includes('ignored'), false)
})

test('deduplicates repeated ids and ignores non-tool nodes and missing roots', () => {
  const block = {
    phase: 'preparing',
    callId: 'same',
    name: 'preparing_tool',
    subCalls: [],
  }
  const snapshot = snapshotOf([
    ['one', callNode(block)],
    ['duplicate', callNode({ ...block })],
    ['empty', { kind: 'tool-call', data: {} }],
    ['assistant', { kind: 'assistant-step' }],
  ])
  const calls = collectToolCalls(snapshot)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].state, 'preparing')
  assert.equal(calls[0].input.availability, 'pending')
  assert.equal(calls[0].output.availability, 'pending')
  assert.deepEqual(collectToolCalls(null), [])
})
