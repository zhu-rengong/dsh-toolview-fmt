'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const YAML = require('yaml')
const { formatJsonForModel, parseJson, prettyJson, yamlFromAst } = require('../src/model-output.cjs')

function parseYaml(text) {
  return YAML.parse(text, null, { version: '1.2', uniqueKeys: true })
}

test('pretty JSON preserves key order, duplicate keys, escapes, and number spelling', () => {
  const input = '{ "b" : 1 , "a" : 123456789012345678901234567890 , "b" : -0 , "text" : "\\u4e2d\\n" , "exp" : 1e400 }'
  const pretty = formatJsonForModel(input, 'json')
  assert.equal(pretty, [
    '{',
    '  "b": 1,',
    '  "a": 123456789012345678901234567890,',
    '  "b": -0,',
    '  "text": "\\u4e2d\\n",',
    '  "exp": 1e400',
    '}',
  ].join('\n'))
  assert.equal(formatJsonForModel(pretty, 'json'), pretty)
  const tree = parseJson(pretty)
  assert.deepEqual(tree.entries.map(entry => entry.key), ['b', 'a', 'b', 'text', 'exp'])
  assert.equal(tree.entries[1].value.raw, '123456789012345678901234567890')
  assert.equal(tree.entries[3].value.value, '\u4e2d\n')
})

test('accepts every JSON root and rejects non-documents', () => {
  assert.equal(formatJsonForModel(' \n 42 \t', 'json'), '42')
  assert.equal(formatJsonForModel('"hello"', 'json'), '"hello"')
  assert.equal(formatJsonForModel('false', 'json'), 'false')
  assert.equal(formatJsonForModel('null', 'json'), 'null')
  assert.equal(formatJsonForModel('[1,{"a":[]}]', 'json'), '[\n  1,\n  {\n    "a": []\n  }\n]')
  for (const invalid of [
    '', '   ', '{', '[1,]', '{"a":1,}', '{"a":01}', '{"a":+1}', 'NaN',
    'true false', '{"a":1} trailing', '{"a":"line\nbreak"}', '{"a":"\\q"}',
  ]) {
    assert.equal(formatJsonForModel(invalid, 'json'), null, invalid)
  }
})

test('parses and formats deeply nested documents without recursion', () => {
  const depth = 50_000
  const root = parseJson(`${'['.repeat(depth)}0${']'.repeat(depth)}`)
  assert.notEqual(root, null)
  let node = root
  let actualDepth = 0
  while (node.type === 'array') {
    assert.equal(node.items.length, 1)
    node = node.items[0]
    actualDepth += 1
  }
  assert.equal(actualDepth, depth)
  assert.equal(node.raw, '0')

  const yamlDepth = 5000
  const yaml = formatJsonForModel(`${'['.repeat(yamlDepth)}0${']'.repeat(yamlDepth)}`, 'yaml')
  assert.equal(yaml, `${'- '.repeat(yamlDepth)}0`)

  const objectDepth = 1200
  const objectJson = `${'{"a":'.repeat(objectDepth)}0${'}'.repeat(objectDepth)}`
  const objectYaml = formatJsonForModel(objectJson, 'yaml')
  assert.notEqual(objectYaml, null)
  assert.match(objectYaml, /^a:\n  a:\n/)
  assert.match(objectYaml, /0$/)
  assert.equal(objectYaml.split('\n').length, objectDepth)
})

test('YAML uses unambiguous plain scalars and round-trips strings, keys, and blocks', () => {
  const value = {
    name: 'Example tool',
    path: 'D:\\Code Repository\\Example\\File.cs',
    url: 'https://example.test/a?b=1',
    yes: 'yes',
    nullWord: 'null',
    numberWord: '1e5',
    dateWord: '2026-12-28',
    nan: 'NaN',
    empty: '',
    'not simple': 'value',
    '1': 'numeric key',
    'line\nkey': 'line\nvalue',
    prose: 'one  two',
    unicode: '\u4e2d\u6587\ud83d\ude00',
    controls: '\u0000\u0001',
    tab: 'tab\tinside',
    crlf: 'first\r\nsecond',
    source: '    object Example()\n    {\n        return value;\n    }',
    trailing: 'first\nsecond\n',
    leadingBlank: '\nfirst\n',
    spaces: '  leading and trailing  ',
    onlySpace: ' \n ',
    blankLines: '\nfirst\n\nsecond\n',
    interiorSpaces: 'a\n  \nb\n',
  }
  const yaml = formatJsonForModel(JSON.stringify(value), 'yaml')
  assert.notEqual(yaml, null)
  assert.match(yaml, /^name: Example tool$/m)
  assert.match(yaml, /^"yes": "yes"$/m)
  assert.match(yaml, /^nullWord: "null"$/m)
  assert.match(yaml, /^numberWord: "1e5"$/m)
  assert.match(yaml, /^dateWord: "2026-12-28"$/m)
  assert.match(yaml, /^source: \|2-$/m)
  assert.match(yaml, /^trailing: \|2$/m)
  assert.match(yaml, /^tab: "tab\\tinside"$/m)
  assert.match(yaml, /^crlf: "first\\r\\nsecond"$/m)
  assert.deepEqual(parseYaml(yaml), value)
})

test('YAML formats containers, scalars, and sequence children without ambiguity', () => {
  const value = [
    { name: 'first', nested: [1, { ok: true }, 'text'] },
    [2, 3],
    {},
    [],
    null,
    false,
    'a: b',
    'plain words',
  ]
  const yaml = formatJsonForModel(JSON.stringify(value), 'yaml')
  assert.equal(yaml, [
    '- name: first',
    '  nested:',
    '    - 1',
    '    - ok: true',
    '    - text',
    '- - 2',
    '  - 3',
    '- {}',
    '- []',
    '- null',
    '- false',
    '- "a: b"',
    '- plain words',
  ].join('\n'))
  assert.deepEqual(parseYaml(yaml), value)
  assert.equal(formatJsonForModel('null', 'yaml'), 'null')
  assert.equal(formatJsonForModel('"true"', 'yaml'), '"true"')
  assert.equal(formatJsonForModel('"hello world"', 'yaml'), 'hello world')
  assert.equal(formatJsonForModel('""', 'yaml'), '""')
})

test('YAML keeps number spelling only when common parsers retain its value', () => {
  const safe = '[0,1,-2,0.5,1e-7,1E+2,0e0,0.0]'
  const yaml = formatJsonForModel(safe, 'yaml')
  assert.notEqual(yaml, null)
  assert.match(yaml, /^- 1E\+2$/m)
  assert.deepEqual(parseYaml(yaml), JSON.parse(safe))
  for (const unsafe of ['-0', '-0.0', '9007199254740993', '1e400', '1e-400', '100000000000000000000']) {
    assert.equal(formatJsonForModel(unsafe, 'yaml'), null, unsafe)
    assert.notEqual(formatJsonForModel(unsafe, 'json'), null, unsafe)
  }
})

test('YAML refuses duplicate keys and unrepresentable Unicode at any depth', () => {
  const duplicates = [
    '{"a":1,"a":2}',
    '{"outer":{"a":1,"\\u0061":2}}',
  ]
  for (const input of duplicates) {
    assert.equal(formatJsonForModel(input, 'yaml'), null, input)
    assert.notEqual(formatJsonForModel(input, 'json'), null, input)
  }
  const lone = JSON.stringify({ text: '\ud800' })
  const noncharacter = JSON.stringify(['\ufffe'])
  assert.equal(formatJsonForModel(lone, 'yaml'), null)
  assert.equal(formatJsonForModel(noncharacter, 'yaml'), null)
  assert.notEqual(formatJsonForModel('{"dup":1,"dup":2}', 'json'), null)
})

test('mode and text boundaries leave incompatible values unchanged', () => {
  assert.equal(formatJsonForModel('{"a":1}', 'off'), null)
  assert.equal(formatJsonForModel('{"a":1}', 'unknown'), null)
  assert.equal(formatJsonForModel(42, 'json'), null)
  assert.equal(formatJsonForModel(null, 'yaml'), null)
  assert.equal(formatJsonForModel('{"a":1}\ntext', 'yaml'), null)
})

test('exported serializers are iterative and usable independently', () => {
  const tree = parseJson('{"a":[1,2]}')
  assert.equal(prettyJson(tree), '{\n  "a": [\n    1,\n    2\n  ]\n}')
  assert.equal(yamlFromAst(tree), 'a:\n  - 1\n  - 2')
})
