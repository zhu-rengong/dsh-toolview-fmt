'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { formatJsonText } = require('../src/json-format.cjs')

test('formats nested objects and arrays with two-space indentation', () => {
  const input = '{"name":"demo","items":[1,{"ok":true,"tags":["a","b"]}],"empty":{},"none":[]}'
  const expected = [
    '{',
    '  "name": "demo",',
    '  "items": [',
    '    1,',
    '    {',
    '      "ok": true,',
    '      "tags": [',
    '        "a",',
    '        "b"',
    '      ]',
    '    }',
    '  ],',
    '  "empty": {},',
    '  "none": []',
    '}',
  ].join('\n')
  assert.equal(formatJsonText(input), expected)
})

test('changes whitespace only and preserves every JSON token', () => {
  const input = '{ "z" : 1e+400 , "dup":"\\u4e2d" , "dup" : "a\\nb" , "num": -0 , "arr" : [ true , null , "x" ] }'
  const expected = [
    '{',
    '  "z": 1e+400,',
    '  "dup": "\\u4e2d",',
    '  "dup": "a\\nb",',
    '  "num": -0,',
    '  "arr": [',
    '    true,',
    '    null,',
    '    "x"',
    '  ]',
    '}',
  ].join('\n')
  assert.equal(formatJsonText(input), expected)
})

test('accepts scalar roots and ignores surrounding whitespace', () => {
  assert.equal(formatJsonText(' \n 42 \t'), '42')
  assert.equal(formatJsonText('"text"'), '"text"')
  assert.equal(formatJsonText(' [ 1 , 2 ] '), '[\n  1,\n  2\n]')
  assert.equal(formatJsonText('{}'), '{}')
})

test('returns non-JSON and unsafe inputs unchanged', () => {
  const unchanged = [
    '',
    'plain text',
    'Build succeeded: {"ok":true}',
    '{"incomplete":',
    '{"a":1} trailing',
    '{"a":"unterminated}',
  ]
  for (const text of unchanged) {
    assert.equal(formatJsonText(text), text)
  }
  assert.equal(formatJsonText('[1,2,3]', { limits: { maxChars: 4 } }), '[1,2,3]')
})

test('formatted output is semantically equivalent to the original JSON', () => {
  const inputs = [
    '{"unicode":"\\ud83d\\ude00","escaped":"a\\\"b\\\\c","nested":[{"x":1},[false,null]]}',
    '[0,-0,1.25,1e-7,1E+20,999999999999999999999999]',
    '"line\\nbreak"',
  ]
  for (const input of inputs) {
    assert.deepEqual(JSON.parse(formatJsonText(input)), JSON.parse(input))
  }
})
