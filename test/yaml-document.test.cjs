'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const YAML = require('yaml')
const { isYamlDataDocument } = require('../src/yaml-document.cjs')
const { formatYamlText } = require('../src/yaml-format.cjs')

function assertValidYaml(text) {
  const documents = YAML.parseAllDocuments(text, { version: '1.2', uniqueKeys: false })
  assert.equal(documents.length, 1)
  assert.deepEqual(documents[0].errors, [])
}

test('recognizes common block mappings, sequences, and compact entries', () => {
  const documents = [
    'name: demo\nitems:\n  - 1\n  - ok: true\n    tags: [a, b]\nempty: {}\nnone: []\n',
    '- - one\n  - two\n- - three\n',
    'a:\n- b: 1\n  c: 2\n- d: 3\n',
    '- name: one\n  tags:\n    - a\n- name: two\n',
    'root:\n  nested:\n    list:\n      - a\n      - b: c\n        d: e\n',
    'a:\n  |\n  text\n',
    '  a: 1\n  b: 2\n',
  ]
  for (const text of documents) {
    assert.equal(isYamlDataDocument(text), true, text)
    assertValidYaml(text)
  }
})

test('recognizes quoted values, comments, block scalars, and flow collections', () => {
  const documents = [
    '# head\na: "two\\nlines" # tail\nb: \'it\'\'s\'\n# foot\n',
    'a: |\n  line\nb: >-\n  folded\n  text\n',
    'a: |-\n  # literal\n  text\nb: 2\n',
    'a: |2-\n      indented\n',
    'a: http://example.test/path?q=1#frag\nb: plain text with spaces\n',
    'root: {a: 1, b: [x, y], "c": 2}\nnext: yes\n',
    'items: []\nmap: {}\n',
    '[a, b, [c, d], {e: f}]\n',
    'root: {a: 1,\n  b: [x, y]}\nnext: ok\n',
    '{a: 1,}\n',
    '[a, b,]\n',
    '{a:}\n',
  ]
  for (const text of documents) {
    assert.equal(isYamlDataDocument(text), true, text)
    assertValidYaml(text)
  }
})

test('recognizes single-document markers, BOM, and platform line endings', () => {
  const documents = [
    '--- # marker\na: 1\nb: 2\n...\n',
    '---\na: 1\nb: 2\n',
    '\ufeffa: 1\r\nb: 2\r\n',
  ]
  for (const text of documents) {
    assert.equal(isYamlDataDocument(text), true, text)
    assertValidYaml(text)
  }
  assert.equal(isYamlDataDocument('a: 1\rb: 2\r'), true)
})

test('does not claim prose, scalar roots, or single-line block entries', () => {
  const documents = [
    '',
    '   \n',
    'hello world\n',
    '42\n',
    '"hello"\n',
    'Error: failed\n',
    'a: 1\n',
    '- one\n',
    'one: first\ntwo: second\nplain trailing line\n',
  ]
  for (const text of documents) {
    assert.equal(isYamlDataDocument(text), false, text)
  }
})

test('rejects malformed structure and unsupported YAML features', () => {
  const documents = [
    'a: 1\n  b: 2\n',
    'a: 1\n b\n',
    'a: 1\n- b\n',
    'a: "unterminated\n',
    "a: 'unterminated\n",
    'a: [1, 2\n',
    'a: {b: 1\n',
    'a: [1, 2}}\n',
    'a: {b 1}\n',
    'a: {b: 1 c: 2}\n',
    'a: [1,,2]\n',
    'a: {,}\n',
    'a: [1, 2] trailing\n',
    '[1, 2] trailing\n',
    'a: &anchor 1\n',
    'a: *alias\n',
    'a: !!str 1\n',
    '? complex\n: value\n',
    'a:\n\t- b\n',
    '\ta: 1\n',
    '- one\n-\ttwo\n',
    'a: b: c\n',
    'a: "ok" junk\n',
    'a: |x\n  text\n',
    'a: |\n  text\n\t\n',
    '- tags: [a,\n  b]\n',
    'a: {b: c, burst: [x,\ny]}\n',
    'empty: {}#\nnone: []\n',
    'a: 1\n---\nb: 2\n',
    'a: 1\n...\nb: 2\n',
    'plain line\na: 1\n',
  ]
  for (const text of documents) {
    assert.equal(isYamlDataDocument(text), false, text)
  }
})

test('validates generated YAML without length or nesting limits', () => {
  const generated = formatYamlText(JSON.stringify({
    name: 'demo',
    items: [{ file: 'A.cs', source: 'line one\nline two' }],
    empty: {},
  }))
  assert.equal(isYamlDataDocument(generated), true)

  const large = formatYamlText(JSON.stringify({ value: 'x'.repeat(1_100_000), next: 1 }))
  assert.equal(isYamlDataDocument(large), true)

  const deepFlow = `${'['.repeat(5_000)}0${']'.repeat(5_000)}`
  assert.equal(isYamlDataDocument(deepFlow), true)
})
