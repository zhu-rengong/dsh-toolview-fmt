'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { analyzeCall, callSummary, variantFor } = require('../src/card-model.cjs')

function resultBlock(args, content) {
  return {
    kind: 'tool-result',
    callId: 'call',
    name: 'tool',
    call: { name: 'tool', argsRaw: args },
    content,
    isError: false,
    subCalls: [],
  }
}

test('derives native-style summaries from argument values', () => {
  assert.equal(
    callSummary('mcp__example__find', resultBlock('{"symbol":"A.B","other":"x"}', [])),
    'mcp__example__find · A.B')
  assert.equal(
    callSummary('pwsh', resultBlock('{"command":"Get-ChildItem\\nSecond line"}', [])),
    'pwsh · Get-ChildItem')
  assert.equal(
    callSummary('mcp__example__find', {
      phase: 'start',
      callId: 'call',
      name: 'mcp__example__find',
      argsRaw: '{"symbol":"partial',
      subCalls: [],
    }),
    'mcp__example__find · {"symbol":"partial')
  assert.equal(variantFor('pwsh'), 'bash')
  assert.equal(variantFor('read'), 'read')
  assert.equal(variantFor('unknown'), 'others')
})

test('analyzes input and output panes independently without formatting YAML', () => {
  const both = analyzeCall(resultBlock(
    '{"symbol":"A.B","flags":["x","y"]}',
    [{ type: 'text', text: '{"items":[{"file":"A.cs"}]}' }]))
  assert.equal(both.input.canYaml, true)
  assert.equal(both.output.canYaml, true)
  assert.equal(both.input.rawText, '{"symbol":"A.B","flags":["x","y"]}')
  assert.equal(both.output.rawText, '{"items":[{"file":"A.cs"}]}')
  assert.equal(both.input.yamlText, '{"symbol":"A.B","flags":["x","y"]}')
  assert.equal(both.output.yamlText, '{"items":[{"file":"A.cs"}]}')
  assert.equal(both.input.tree.type, 'object')
  assert.equal(both.output.tree.type, 'object')

  const inputOnly = analyzeCall(resultBlock('{"symbol":"A.B"}', [{ type: 'text', text: 'plain note' }]))
  assert.equal(inputOnly.input.canYaml, true)
  assert.equal(inputOnly.output.canYaml, false)
  assert.equal(inputOnly.output.rawText, 'plain note')
  assert.equal(inputOnly.output.tree, null)

  const outputOnly = analyzeCall(resultBlock('not json', [{ type: 'text', text: '{"ok":true}' }]))
  assert.equal(outputOnly.input.canYaml, false)
  assert.equal(outputOnly.input.rawText, 'not json')
  assert.equal(outputOnly.output.canYaml, true)

  const neither = analyzeCall(resultBlock('{"bad":', [{ type: 'text', text: 'plain' }]))
  assert.equal(neither.input.canYaml, false)
  assert.equal(neither.output.canYaml, false)
})

test('requires the whole output pane to be one JSON document', () => {
  const multiple = analyzeCall(resultBlock('{}', [
    { type: 'text', text: '{"first":1}' },
    { type: 'text', text: '{"second":2}' },
  ]))
  assert.equal(multiple.output.canYaml, false)
  assert.equal(multiple.output.rawText, '{"first":1}\n{"second":2}')

  const mixed = analyzeCall(resultBlock('{}', [
    { type: 'text', text: '{"first":1}' },
    { type: 'text', text: 'plain note' },
  ]))
  assert.equal(mixed.output.canYaml, false)
})

test('supports large JSON without using the parser defaults', () => {
  const big = JSON.stringify({ value: 'x'.repeat(1_100_000) })
  const result = analyzeCall(resultBlock(big, [{ type: 'text', text: big }]))
  assert.equal(result.input.canYaml, true)
  assert.equal(result.output.canYaml, true)
  assert.equal(result.input.yamlText.length, big.length)
})
