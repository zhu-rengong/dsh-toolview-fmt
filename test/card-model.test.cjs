'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { analyzeCall, callSummary, variantFor } = require('../src/card-model.cjs')
const { formatYamlText } = require('../src/yaml-format.cjs')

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

test('analyzes input and output panes independently without formatting content', () => {
  const both = analyzeCall(resultBlock(
    '{"symbol":"A.B","flags":["x","y"]}',
    [{ type: 'text', text: '{"items":[{"file":"A.cs"}]}' }]))
  assert.equal(both.input.format, 'json')
  assert.equal(both.output.format, 'json')
  assert.equal(both.input.rawText, '{"symbol":"A.B","flags":["x","y"]}')
  assert.equal(both.output.rawText, '{"items":[{"file":"A.cs"}]}')
  assert.equal(both.input.tree.type, 'object')
  assert.equal(both.output.tree.type, 'object')

  const inputOnly = analyzeCall(resultBlock('{"symbol":"A.B"}', [{ type: 'text', text: 'plain note' }]))
  assert.equal(inputOnly.input.format, 'json')
  assert.equal(inputOnly.output.format, null)
  assert.equal(inputOnly.output.rawText, 'plain note')
  assert.equal(inputOnly.output.tree, null)

  const outputOnly = analyzeCall(resultBlock('not json', [{ type: 'text', text: '{"ok":true}' }]))
  assert.equal(outputOnly.input.format, null)
  assert.equal(outputOnly.input.rawText, 'not json')
  assert.equal(outputOnly.output.format, 'json')

  const neither = analyzeCall(resultBlock('{"bad":', [{ type: 'text', text: 'plain' }]))
  assert.equal(neither.input.format, null)
  assert.equal(neither.output.format, null)
})

test('recognizes native YAML in the output pane only', () => {
  const source = 'name: demo\nitems:\n  - file: A.cs\n  - file: B.cs\n'
  const result = analyzeCall(resultBlock('{"symbol":"A.B"}', [{ type: 'text', text: source }]))
  assert.equal(result.input.format, 'json')
  assert.equal(result.output.format, 'yaml')
  assert.equal(result.output.rawText, source)
  assert.equal(result.output.tree, null)

  const yamlInput = analyzeCall(resultBlock(source, [{ type: 'text', text: 'plain note' }]))
  assert.equal(yamlInput.input.format, null)
  assert.equal(yamlInput.output.format, null)

  const flow = analyzeCall(resultBlock('{}', [{ type: 'text', text: '{a: 1, b: [x, y]}' }]))
  assert.equal(flow.output.format, 'yaml')

  for (const text of ['Error: failed', 'plain note', 'name: demo']) {
    const ordinary = analyzeCall(resultBlock('{}', [{ type: 'text', text }]))
    assert.equal(ordinary.output.format, null, text)
  }
})

test('recognizes model-facing YAML as a native output', () => {
  const generated = formatYamlText(JSON.stringify({
    items: [{ file: 'A.cs', source: 'line one\nline two' }],
    totalCount: 1,
  }))
  const result = analyzeCall(resultBlock('{"symbol":"A.B"}', [{ type: 'text', text: generated }]))
  assert.equal(result.output.format, 'yaml')
  assert.equal(result.output.rawText, generated)
})

test('keeps JSON precedence and requires the whole output pane to match', () => {
  const json = analyzeCall(resultBlock('{}', [{ type: 'text', text: '{"ok":true}' }]))
  assert.equal(json.output.format, 'json')

  const multiple = analyzeCall(resultBlock('{}', [
    { type: 'text', text: '{"first":1}' },
    { type: 'text', text: '{"second":2}' },
  ]))
  assert.equal(multiple.output.format, null)
  assert.equal(multiple.output.rawText, '{"first":1}\n{"second":2}')

  const mixed = analyzeCall(resultBlock('{}', [
    { type: 'text', text: '{"first":1}' },
    { type: 'text', text: 'plain note' },
  ]))
  assert.equal(mixed.output.format, null)

  const yamlParts = analyzeCall(resultBlock('{}', [
    { type: 'text', text: 'first: 1' },
    { type: 'text', text: 'second: 2' },
  ]))
  assert.equal(yamlParts.output.format, 'yaml')
  assert.equal(yamlParts.output.rawText, 'first: 1\nsecond: 2')

  const scalar = analyzeCall(resultBlock('{}', [{ type: 'text', text: 'name: demo\n' }]))
  assert.equal(scalar.output.format, null)
})

test('supports large JSON and YAML without using parser defaults', () => {
  const big = JSON.stringify({ value: 'x'.repeat(1_100_000) })
  const result = analyzeCall(resultBlock(big, [{ type: 'text', text: big }]))
  assert.equal(result.input.format, 'json')
  assert.equal(result.output.format, 'json')

  const yaml = `value: ${'x'.repeat(1_100_000)}\nnext: ok\n`
  const largeYaml = analyzeCall(resultBlock('{}', [{ type: 'text', text: yaml }]))
  assert.equal(largeYaml.output.format, 'yaml')
  assert.equal(largeYaml.output.rawText, yaml)
})
