'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {
  AUTO_CONVERT_YAML_FIELD,
  DEFAULT_AUTO_CONVERT_YAML,
  DEFAULT_FORMAT_ORDER,
  assertFormatOrder,
  isAutoConvertYaml,
  isFormatOrder,
  moveFormat,
  rowsForOrder,
} = require('../src/format-order.cjs')
const { formatJsonForOrder } = require('../src/model-output.cjs')

const ALL_ORDERS = [
  ['yaml', 'json', 'raw'],
  ['yaml', 'raw', 'json'],
  ['json', 'yaml', 'raw'],
  ['json', 'raw', 'yaml'],
  ['raw', 'yaml', 'json'],
  ['raw', 'json', 'yaml'],
]

test('YAML conversion is controlled by a boolean that defaults on', () => {
  assert.equal(AUTO_CONVERT_YAML_FIELD, 'autoConvertYaml')
  assert.equal(DEFAULT_AUTO_CONVERT_YAML, true)
  assert.equal(isAutoConvertYaml(true), true)
  assert.equal(isAutoConvertYaml(false), true)
  for (const value of [undefined, null, 'false', 0, 1, {}]) {
    assert.equal(isAutoConvertYaml(value), false, String(value))
  }
})

test('the default order tries YAML, formatted JSON, then raw text', () => {
  assert.deepEqual(DEFAULT_FORMAT_ORDER, ['yaml', 'json', 'raw'])
  assert.deepEqual(rowsForOrder(DEFAULT_FORMAT_ORDER), [
    { format: 'yaml', index: 0, unreachable: false },
    { format: 'json', index: 1, unreachable: false },
    { format: 'raw', index: 2, unreachable: false },
  ])
})

test('only complete permutations are valid orders', () => {
  for (const order of ALL_ORDERS) assert.equal(isFormatOrder(order), true, order)
  for (const order of [
    null,
    'yaml,json,raw',
    [],
    ['yaml', 'json'],
    ['yaml', 'json', 'raw', 'raw'],
    ['yaml', 'yaml', 'raw'],
    ['yaml', 'json', 'text'],
    ['yaml', 'json', 'raw', 'other'],
  ]) {
    assert.equal(isFormatOrder(order), false, order)
    assert.throws(() => assertFormatOrder(order), TypeError)
  }
  assert.equal(assertFormatOrder(ALL_ORDERS[0]), ALL_ORDERS[0])
})

test('formats after raw are marked unreachable while raw itself stays reachable', () => {
  const cases = [
    ['yaml', 'json', 'raw', [false, false, false]],
    ['yaml', 'raw', 'json', [false, false, true]],
    ['json', 'raw', 'yaml', [false, false, true]],
    ['raw', 'yaml', 'json', [false, true, true]],
    ['raw', 'json', 'yaml', [false, true, true]],
  ]
  for (const [first, second, third, expected] of cases) {
    const rows = rowsForOrder([first, second, third])
    assert.deepEqual(rows.map(row => row.unreachable), expected)
    assert.deepEqual(rows.map(row => row.index), [0, 1, 2])
  }
})

test('moving swaps neighboring formats and leaves boundary orders alone', () => {
  const order = ['yaml', 'json', 'raw']
  assert.deepEqual(moveFormat(order, 0, -1), order)
  assert.deepEqual(moveFormat(order, 2, 1), order)
  assert.deepEqual(moveFormat(order, 0, 1), ['json', 'yaml', 'raw'])
  assert.deepEqual(moveFormat(order, 2, -1), ['yaml', 'raw', 'json'])
  assert.deepEqual(moveFormat(order, 1, -1), ['json', 'yaml', 'raw'])
  assert.equal(moveFormat(order, 0, -1), order)
  assert.equal(moveFormat(order, -1, 1), order)
  assert.deepEqual(order, ['yaml', 'json', 'raw'])
  assert.equal(isFormatOrder(moveFormat(['yaml', 'yaml', 'raw'], 0, 1)), false)
})

test('the default order falls back from safe YAML to formatted JSON and then raw', () => {
  const safe = '{"b":1,"a":[2,3]}'
  assert.equal(formatJsonForOrder(safe, DEFAULT_FORMAT_ORDER), 'b: 1\na:\n  - 2\n  - 3')

  const unsafe = '{"b":1,"a":123456789012345678901234567890}'
  assert.equal(formatJsonForOrder(unsafe, DEFAULT_FORMAT_ORDER), '{\n  "b": 1,\n  "a": 123456789012345678901234567890\n}')

  assert.equal(formatJsonForOrder('plain text', DEFAULT_FORMAT_ORDER), null)
  assert.equal(formatJsonForOrder('{"a":1}\ntext', DEFAULT_FORMAT_ORDER), null)
})

test('raw stops the chain whether it is first, in the middle, or last', () => {
  const safe = '{"a":1}'
  const unsafe = '{"a":1,"a":2}'
  assert.equal(formatJsonForOrder(safe, ['raw', 'yaml', 'json']), null)
  assert.equal(formatJsonForOrder(safe, ['yaml', 'raw', 'json']), 'a: 1')
  assert.equal(formatJsonForOrder(unsafe, ['yaml', 'raw', 'json']), null)
  assert.equal(formatJsonForOrder(unsafe, ['yaml', 'json', 'raw']), '{\n  "a": 1,\n  "a": 2\n}')
  assert.equal(formatJsonForOrder('plain text', ['json', 'yaml', 'raw']), null)
})

test('disabling YAML skips only that candidate and continues in the saved order', () => {
  const safe = '{"b":1,"a":[2,3]}'
  const pretty = '{\n  "b": 1,\n  "a": [\n    2,\n    3\n  ]\n}'
  const unsafe = '{"b":1,"a":123456789012345678901234567890}'
  const unsafePretty = '{\n  "b": 1,\n  "a": 123456789012345678901234567890\n}'

  assert.equal(formatJsonForOrder(safe, DEFAULT_FORMAT_ORDER, false), pretty)
  assert.equal(formatJsonForOrder(unsafe, DEFAULT_FORMAT_ORDER, false), unsafePretty)
  assert.equal(formatJsonForOrder(safe, ['yaml', 'raw', 'json'], false), null)
  assert.equal(formatJsonForOrder(unsafe, ['yaml', 'raw', 'json'], false), null)
  assert.equal(formatJsonForOrder(safe, ['json', 'yaml', 'raw'], false), pretty)
  assert.equal(formatJsonForOrder(safe, ['raw', 'yaml', 'json'], false), null)
  assert.equal(formatJsonForOrder(safe, ['yaml', 'json', 'raw'], true), 'b: 1\na:\n  - 2\n  - 3')
  assert.equal(formatJsonForOrder(safe, ['yaml', 'raw', 'json'], true), 'b: 1\na:\n  - 2\n  - 3')
})

test('JSON stops the chain before YAML and preserves an already-formatted document', () => {
  const input = '{\n  "a": 1\n}'
  assert.equal(formatJsonForOrder(input, ['json', 'yaml', 'raw']), input)
  assert.equal(formatJsonForOrder(input, ['json', 'raw', 'yaml']), input)
  assert.equal(formatJsonForOrder('{"a":1}', ['json', 'yaml', 'raw']), '{\n  "a": 1\n}')
  assert.equal(formatJsonForOrder('{"a":1}', ['json', 'raw', 'yaml']), '{\n  "a": 1\n}')
})

test('only whole top-level JSON is converted', () => {
  for (const input of [
    '```json\n{"a":1}\n```',
    'prefix {"a":1}',
    '{"a":1} suffix',
    'a: 1\nb: 2',
    '[{"a":1}] trailing',
  ]) {
    assert.equal(formatJsonForOrder(input, DEFAULT_FORMAT_ORDER), null, input)
  }
  assert.equal(formatJsonForOrder('"[1,2]"', DEFAULT_FORMAT_ORDER), '"[1,2]"')
  assert.equal(formatJsonForOrder('"[1,2]"', ['json', 'yaml', 'raw']), '"[1,2]"')
  assert.equal(formatJsonForOrder('{"nested":"{\\"a\\":1}"}', ['json', 'yaml', 'raw']),
    '{\n  "nested": "{\\"a\\":1}"\n}')
})
