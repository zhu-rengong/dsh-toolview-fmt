'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { tokenizeJson, tokenizeYaml } = require('../src/highlight.cjs')
const { formatYamlText } = require('../src/yaml-format.cjs')
const methodSourceFixture = require('./fixtures/get-method-source.json')

function rebuild(tokens) {
  return tokens.map(token => token.text).join('')
}

function textsOf(tokens, type) {
  return tokens.filter(token => token.type === type).map(token => token.text)
}

test('tokenizes JSON losslessly into keys, strings, numbers, keywords, and punctuation', () => {
  const text = ' { "key": "text", "num": -1.2e+3, "flags": [true, false, null], "": {} } '
  const tokens = tokenizeJson(text)
  assert.equal(rebuild(tokens), text)
  assert.deepEqual(textsOf(tokens, 'key'), ['"key"', '"num"', '"flags"', '""'])
  assert.ok(textsOf(tokens, 'string').includes('"text"'))
  assert.ok(textsOf(tokens, 'number').includes('-1.2e+3'))
  assert.deepEqual(textsOf(tokens, 'keyword'), ['true', 'false', 'null'])
  assert.ok(tokens.some(token => token.type === 'punctuation' && token.text.includes('[')))
})

test('preserves JSON escapes, whitespace, and large numbers when tokenizing', () => {
  const text = '{\n  "big": 123456789012345678901234567890,\n  "text": "a\\n\\u4e2d\\"b",\n  "same": "<img src=x onerror=alert(1)>"\n}'
  const tokens = tokenizeJson(text)
  assert.equal(rebuild(tokens), text)
  assert.ok(textsOf(tokens, 'number').includes('123456789012345678901234567890'))
  assert.ok(textsOf(tokens, 'string').some(value => value.startsWith('"a\\n\\u4e2d')))
  assert.ok(textsOf(tokens, 'string').some(value => value.includes('<img')))
})

test('tokenizes generated YAML without losing characters or classification', () => {
  const source = JSON.stringify({
    name: 'Example',
    enabled: true,
    count: 12,
    nothing: null,
    tags: ['one', 'y'],
    nested: { empty: {}, list: [] },
    url: 'https://example.test/a:b',
    path: 'D:\\Code Repository\\File.cs',
    quoted: 'a: b',
  })
  const yaml = formatYamlText(source)
  const tokens = tokenizeYaml(yaml)
  assert.equal(rebuild(tokens), yaml)
  for (const key of ['name', 'enabled', 'count', 'nothing', 'tags', 'nested', 'url', 'path', 'quoted']) {
    assert.ok(textsOf(tokens, 'key').includes(key), key)
  }
  assert.ok(textsOf(tokens, 'keyword').includes('true'))
  assert.ok(textsOf(tokens, 'keyword').includes('null'))
  assert.ok(textsOf(tokens, 'number').includes('12'))
  assert.ok(textsOf(tokens, 'string').includes('https://example.test/a:b'))
  assert.equal(textsOf(tokens, 'key').includes('https'), false)
  assert.ok(tokens.some(token => token.type === 'punctuation' && token.text.includes('{}')))
})

test('colors YAML literal blocks as scalar text while preserving all line endings', () => {
  const yaml = formatYamlText(JSON.stringify(methodSourceFixture.result))
  const tokens = tokenizeYaml(yaml)
  assert.equal(rebuild(tokens), yaml)
  assert.ok(tokens.some(token => token.type === 'key' && token.text === 'requestedSymbol'))
  assert.ok(tokens.some(token => token.type === 'key' && token.text === 'source'))
  assert.ok(tokens.some(token => token.type === 'literal' && token.text.includes('public static UiDisplay Capture')))
  assert.ok(tokens.some(token => token.type === 'literal' && token.text.includes('return left + right;')) === false)
  assert.ok(textsOf(tokens, 'number').includes('105'))
  assert.equal(textsOf(tokens, 'key').includes('public static UiDisplay Capture'), false)
})

test('handles root scalars, block headers, comments, and nested sequences', () => {
  const documents = [
    'hello',
    '42',
    '"quoted"',
    '|2-\n  line\n  next\n',
    'items:\n  - - one\n    - two\n  - |2-\n      block\n      text\nnext: done\n',
    '# note\na: 1\n',
  ]
  for (const yaml of documents) {
    const tokens = tokenizeYaml(yaml)
    assert.equal(rebuild(tokens), yaml)
  }
  const nested = tokenizeYaml(documents[4])
  assert.ok(textsOf(nested, 'literal').some(text => text.includes('block')))
  assert.ok(textsOf(nested, 'key').includes('next'))
  assert.ok(textsOf(tokenizeYaml(documents[5]), 'comment').includes('# note'))
})

test('colors native YAML quotes, flow collections, inline comments, and block headers', () => {
  const yaml = [
    '# heading',
    '"quoted key": "value: # inside"',
    "'single key': 'it''s fine' # trailing",
    'flow: {a: 1, b: [true, null, "x, y"]}',
    '- - nested',
    '  - |2-',
    '    literal',
    '',
    'count: 12',
  ].join('\n')
  const tokens = tokenizeYaml(yaml)
  assert.equal(rebuild(tokens), yaml)
  assert.ok(textsOf(tokens, 'key').includes('"quoted key"'))
  assert.ok(textsOf(tokens, 'key').includes("'single key'"))
  assert.deepEqual(textsOf(tokens, 'key'), ['"quoted key"', "'single key'", 'flow', 'a', 'b', 'count'])
  assert.ok(textsOf(tokens, 'string').includes('"value: # inside"'))
  assert.ok(textsOf(tokens, 'string').includes("'it''s fine'"))
  assert.ok(textsOf(tokens, 'string').includes('"x, y"'))
  assert.ok(textsOf(tokens, 'comment').includes('# heading'))
  assert.ok(textsOf(tokens, 'comment').includes('# trailing'))
  assert.ok(textsOf(tokens, 'number').includes('12'))
  assert.equal(textsOf(tokens, 'keyword').includes('true'), true)
  assert.equal(textsOf(tokens, 'keyword').includes('null'), true)
  assert.equal(textsOf(tokens, 'punctuation').includes('{'), true)
  assert.equal(textsOf(tokens, 'punctuation').includes('['), true)
  assert.ok(textsOf(tokens, 'punctuation').includes('|2-'))
  assert.ok(textsOf(tokens, 'literal').some(text => text.includes('literal')))
})
