'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const {
  DEFAULT_FORMAT_ORDER,
  assertFormatOrder,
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
