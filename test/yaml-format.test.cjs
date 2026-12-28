'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const YAML = require('yaml')
const { formatYamlText } = require('../src/yaml-format.cjs')
const methodSourceFixture = require('./fixtures/get-method-source.json')

function parseYaml(text) {
  return YAML.parse(text, null, { version: '1.2', uniqueKeys: false })
}

test('formats nested objects and arrays as block-style YAML', () => {
  const input = '{"name":"demo","items":[1,{"ok":true,"tags":["a","b"]}],"empty":{},"none":[]}'
  const expected = [
    'name: demo',
    'items:',
    '  - 1',
    '  - ok: true',
    '    tags:',
    '      - a',
    '      - b',
    'empty: {}',
    'none: []',
  ].join('\n')
  const actual = formatYamlText(input)
  assert.equal(actual, expected)
  assert.deepEqual(parseYaml(actual), JSON.parse(input))
})

test('quotes ambiguous scalars and keeps ordinary strings plain', () => {
  const value = {
    name: 'Example tool',
    path: 'D:\\Code Repository\\Example\\File.cs',
    url: 'https://example.test/a?b=1',
    yes: 'yes',
    nullWord: 'null',
    numberWord: '1e5',
    dateWord: '2026-12-28',
    colon: 'a: b',
    hash: 'a # b',
    dash: '- item',
    quote: 'he said "hi"',
    comma: 'a,b',
    empty: '',
  }
  const input = JSON.stringify(value)
  const yaml = formatYamlText(input)
  assert.match(yaml, /^name: Example tool$/m)
  assert.match(yaml, /"yes": "yes"/)
  assert.match(yaml, /nullWord: "null"/)
  assert.match(yaml, /numberWord: "1e5"/)
  assert.match(yaml, /dateWord: "2026-12-28"/)
  assert.deepEqual(parseYaml(yaml), value)
})

test('preserves string escapes, Unicode, key order, duplicates, and number spelling', () => {
  const input = '{ "z" : 1e+400 , "dup":"\\u4e2d\\u6587" , "dup" : "a\\nb\\t\\"c\\"" , "num": -0 , "big": 123456789012345678901234567890 }'
  const yaml = formatYamlText(input)
  assert.match(yaml, /^z: 1e\+400$/m)
  assert.match(yaml, /^dup: "\u4e2d\u6587"$/m)
  assert.match(yaml, /^dup: \|2-$/m)
  assert.match(yaml, /^num: -0$/m)
  assert.match(yaml, /^big: 123456789012345678901234567890$/m)
  assert.deepEqual([...yaml.matchAll(/^dup:/gm)].length, 2)
  assert.equal(parseYaml(yaml).dup, 'a\nb\t"c"')
})

test('uses literal blocks for multiline strings and preserves code indentation', () => {
  const source = '    public static int Add(int left, int right)\n    {\n        return left + right;\n    }'
  const input = JSON.stringify({
    symbol: 'Example.Add',
    source,
    trailing: 'first\nsecond\n',
    emptyLines: '\nfirst\n\nsecond\n',
  })
  const yaml = formatYamlText(input)
  assert.match(yaml, /^source: \|2-$/m)
  assert.match(yaml, /^trailing: \|2$/m)
  assert.match(yaml, /^emptyLines: \|2$/m)
  const parsed = parseYaml(yaml)
  assert.equal(parsed.source, source)
  assert.equal(parsed.trailing, 'first\nsecond\n')
  assert.equal(parsed.emptyLines, '\nfirst\n\nsecond\n')
})

test('converts the reference get_method_source call to complete readable YAML', () => {
  const inputYaml = formatYamlText(JSON.stringify(methodSourceFixture.arguments))
  const outputYaml = formatYamlText(JSON.stringify(methodSourceFixture.result))
  const normalizedResult = structuredClone(methodSourceFixture.result)
  for (const item of normalizedResult.items) item.source = item.source.replace(/\r\n/g, '\n')
  assert.deepEqual(parseYaml(inputYaml), methodSourceFixture.arguments)
  assert.deepEqual(parseYaml(outputYaml), normalizedResult)
  assert.match(inputYaml, /^symbols:$/m)
  assert.match(inputYaml, /^  - UiFramework\.UiDisplay\.Capture$/m)
  assert.match(inputYaml, /^limit: 20$/m)
  assert.equal([...outputYaml.matchAll(/^    source: \|2-?$/gm)].length, 4)
  for (const item of methodSourceFixture.result.items) {
    assert.match(outputYaml, new RegExp(`${item.startLine}`))
    assert.ok(parseYaml(outputYaml).items.some(parsed => parsed.source === item.source.replace(/\r\n/g, '\n')))
  }
  assert.match(outputYaml, /^    source: \|2-\n          public static UiDisplay Capture\(/m)
  assert.match(outputYaml, /^totalCount: 5$/m)
})

test('round-trips keys and strings that need quoting or special block handling', () => {
  const value = {
    'not simple': 'value',
    '1': 'numeric key',
    'true': 'reserved key',
    nested: {
      'a:b': 'c',
      '': 'empty key',
      'line\nkey': 'line\nvalue',
    },
    strings: [
      '  leading and trailing  ',
      'tab\tinside',
      'carriage\rreturn',
      'two\n\n',
      '\n',
      '\u0000\u0001',
      '\u4e2d\u6587\ud83d\ude00',
      'a\n  \n b',
    ],
    numbers: [0, 1.25, 1e-7, 1e20],
    constants: [null, true, false],
  }
  const yaml = formatYamlText(JSON.stringify(value))
  assert.deepEqual(parseYaml(yaml), value)
  assert.match(formatYamlText('[-0]'), /^- -0$/m)
})

test('formats top-level scalars and arrays', () => {
  assert.equal(formatYamlText(' \n 42 \t'), '42')
  assert.equal(formatYamlText('"hello"'), 'hello')
  assert.equal(formatYamlText('[1,2]'), '- 1\n- 2')
  assert.equal(formatYamlText('"yes"'), '"yes"')
})

test('returns non-JSON unchanged and imposes no length or node limit', () => {
  const plain = 'plain text with {"json":true} inside'
  assert.equal(formatYamlText(plain), plain)
  assert.equal(formatYamlText('{"unterminated":'), '{"unterminated":')

  const longText = 'x'.repeat(1_100_000)
  const longYaml = formatYamlText(JSON.stringify(longText))
  assert.equal(longYaml, longText)

  const many = Array.from({ length: 50_101 }, (_, index) => index)
  const manyYaml = formatYamlText(JSON.stringify(many))
  assert.match(manyYaml, /^- 0$/m)
  assert.match(manyYaml, /^- 50100$/m)
  assert.equal(manyYaml.split('\n').length, many.length)
})
