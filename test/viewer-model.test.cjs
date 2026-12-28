'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { collectToolCalls, convertSelectedCall } = require('../src/viewer-model.cjs')

function snapshotOf(entries) {
  return {
    order: entries.map(([key]) => key),
    nodes: { get(key) { return entries.find(([candidate]) => candidate === key)?.[1] } },
  }
}

function callNode(root) {
  return { kind: 'tool-call', data: { root } }
}

test('collects only lightweight metadata without converting any invocation', () => {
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
  assert.deepEqual(root, before)
})

test('converts only the selected call input and output independently', () => {
  const root = {
    kind: 'tool-result',
    callId: 'root-1',
    name: 'some_custom_tool',
    call: { name: 'some_custom_tool', argsRaw: '{"symbol":"A.B","flags":["x","y"]}' },
    content: [{ type: 'text', text: 'plain output' }],
    isError: false,
    subCalls: [{
      phase: 'start',
      callId: 'child-1',
      name: 'child_tool',
      argsRaw: '{"x":1}',
      subCalls: [],
    }],
  }
  const calls = collectToolCalls(snapshotOf([['one', callNode(root)]]))
  const converted = convertSelectedCall(calls[0].source)
  assert.equal(converted.input.text, 'symbol: A.B\nflags:\n  - x\n  - "y"')
  assert.equal(converted.output.text, 'plain output')

  const running = convertSelectedCall(calls[1].source)
  assert.equal(running.input.text, 'x: 1')
  assert.equal(running.output.availability, 'pending')
  assert.equal(running.output.text, null)
})

test('separates valid JSON output blocks from plain text and non-text blocks', () => {
  const block = {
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
  }
  const result = convertSelectedCall(block)
  assert.equal(result.input.text, '{"unterminated":')
  assert.equal(result.output.text, 'valid:\n  - 1\n  - 2\n\nplain note')
  assert.deepEqual(result.output.otherTypes, ['image'])
  assert.equal(JSON.stringify(result).includes('ignored'), false)
})

test('maps lifecycle states without parsing content', () => {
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
})
