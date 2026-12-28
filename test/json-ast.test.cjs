'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { parseJsonAst } = require('../src/json-ast.cjs')

test('preserves object order, duplicate keys, and number spelling', () => {
  const result = parseJsonAst('{"b":1,"a":123456789012345678901234567890,"b":-0,"exp":1e400}')
  assert.equal(result.ok, true)
  assert.deepEqual(result.root.entries.map(entry => entry.key), ['b', 'a', 'b', 'exp'])
  assert.equal(result.root.entries[1].value.raw, '123456789012345678901234567890')
  assert.equal(result.root.entries[2].value.raw, '-0')
  assert.equal(result.root.entries[3].value.raw, '1e400')
  assert.equal(result.nodes, 5)
})

test('decodes escaped strings and accepts every JSON root type', () => {
  const text = ' {"title":"line\\n\\u4e2d\\u6587\\"","ok":true,"no":false,"none":null,"items":[1.5,"x"]} '
  const result = parseJsonAst(text)
  assert.equal(result.ok, true)
  const first = result.root.entries[0].value
  assert.equal(first.value, 'line\n\u4e2d\u6587"')
  assert.equal(parseJsonAst('"text"').root.value, 'text')
  assert.equal(parseJsonAst('42').root.raw, '42')
  assert.equal(parseJsonAst('false').root.value, false)
  assert.equal(parseJsonAst('null').root.value, null)
})

test('matches native JSON decoding for escaped and unescaped strings', () => {
  const values = [
    'plain',
    'with "quotes"',
    'back\\slash',
    'line\nbreak',
    '\u0000',
    '\u4e2d\u6587',
    '\ud83d\ude00',
    'a/b',
    "'single'",
  ]
  for (const value of values) {
    const text = JSON.stringify({ value })
    const parsed = parseJsonAst(text)
    assert.equal(parsed.ok, true, text)
    assert.equal(parsed.root.entries[0].value.value, value)
    assert.equal(parsed.root.entries[0].value.value, JSON.parse(text).value)
  }
})

test('rejects malformed JSON without executing it', () => {
  const malformed = [
    '',
    '   ',
    '{"a":1,}',
    '[1,]',
    "{'a':1}",
    '{a:1}',
    '{"a":01}',
    '{"a":+1}',
    '{"a":1} trailing',
    '{"a":"unterminated}',
    '{"a":"line\nbreak"}',
    '{"a":"\\q"}',
    '{"a":"\\u12"}',
    'NaN',
    'undefined',
    '(() => 1)()',
  ]
  for (const text of malformed) assert.equal(parseJsonAst(text).ok, false, text)
})

test('enforces input size, nesting, and node limits', () => {
  assert.deepEqual(parseJsonAst('[1,2,3]', { maxChars: 4 }), { ok: false, reason: 'too-large' })
  assert.deepEqual(parseJsonAst('[[[1]]]', { maxDepth: 2 }), { ok: false, reason: 'too-deep' })
  assert.deepEqual(parseJsonAst('[1,2,3]', { maxNodes: 3 }), { ok: false, reason: 'too-many-nodes' })
  assert.equal(parseJsonAst('[[[1]]]', { maxDepth: 4 }).ok, true)
  assert.equal(parseJsonAst(42).reason, 'not-text')
})
