'use strict'

const os = require('node:os')
const { performance } = require('node:perf_hooks')
const { benchmark } = require('./harness.cjs')
const { parseJsonAst } = require('../src/json-ast.cjs')
const { analyzeCall, prettyJson } = require('../src/card-model.cjs')
const { tokenizeJson, tokenizeYaml } = require('../src/highlight.cjs')
const { formatYamlText } = require('../src/yaml-format.cjs')
const { isYamlDataDocument } = require('../src/yaml-document.cjs')
const { DEFAULT_FORMAT_ORDER } = require('../src/format-order.cjs')
const { formatJsonForOrder } = require('../src/model-output.cjs')
const { collectToolCalls } = require('../src/viewer-model.cjs')
const methodSourceFixture = require('../test/fixtures/get-method-source.json')

function referencesPayload(count) {
  return JSON.stringify({
    items: Array.from({ length: count }, (_, index) => ({
      referenceKind: 'invocation',
      file: `D:\\Code Repository\\Example\\Source\\File${index}.cs`,
      line: 400 + (index % 120),
      column: 15,
      snippet: `target.PositionAt(position ?? (index + ${index}))`,
      project: 'Example.Client',
      isGenerated: false,
    })),
    totalCount: count,
    truncated: false,
  })
}

const input = JSON.stringify({ symbol: 'Example.UI.MarkupWindow.PositionAt' })
const references = referencesPayload(80)
const unsafeReferences = references.replace('{', '{"id":123456789012345678901234567890,')
const largeArray = JSON.stringify(Array.from({ length: 2000 }, (_, index) => ({
  id: index,
  label: `Record ${index}`,
  active: index % 2 === 0,
  nested: { score: index * 1.25, tags: ['one', 'two'] },
})))
const plainText = 'Build succeeded.\nWarnings: 0\nErrors: 0\n'.repeat(4000)
const prettyReferences = prettyJson(parseJsonAst(references).root)
const methodYaml = formatYamlText(JSON.stringify(methodSourceFixture.result))
const deepJson = `${'['.repeat(5000)}0${']'.repeat(5000)}`
const methodBlock = {
  kind: 'tool-result',
  callId: 'method-source',
  name: 'mcp__baro-roslyn-codelens__get_method_source',
  call: {
    name: 'mcp__baro-roslyn-codelens__get_method_source',
    argsRaw: JSON.stringify(methodSourceFixture.arguments),
  },
  content: [{ type: 'text', text: JSON.stringify(methodSourceFixture.result) }],
  isError: false,
  subCalls: [],
}

function viewerSnapshot(count) {
  const nodes = new Map()
  const order = []
  for (let index = 0; index < count; index += 1) {
    const key = `call-${index}`
    order.push(key)
    nodes.set(key, {
      kind: 'tool-call',
      data: {
        root: {
          kind: 'tool-result',
          callId: key,
          name: `tool_${index}`,
          call: { name: `tool_${index}`, argsRaw: `{"index":${index},"active":true}` },
          content: [{ type: 'text', text: `{"index":${index},"items":[{"name":"sample","count":2}]}` }],
          isError: false,
          subCalls: [],
        },
      },
    })
  }
  return { order, nodes: { get(key) { return nodes.get(key) } } }
}

const viewerData = viewerSnapshot(100)

const cases = [
  ['parse input object', () => parseJsonAst(input)],
  ['parse reference result', () => parseJsonAst(references)],
  ['parse large nested array', () => parseJsonAst(largeArray)],
  ['format reference result to YAML', () => formatYamlText(references)],
  ['format large nested array to YAML', () => formatYamlText(largeArray)],
  ['leave plain text unchanged', () => formatYamlText(plainText)],
  ['format method-source result to YAML', () => formatYamlText(JSON.stringify(methodSourceFixture.result))],
  ['tokenize raw reference JSON', () => tokenizeJson(references)],
  ['tokenize pretty reference JSON', () => tokenizeJson(prettyReferences)],
  ['tokenize large JSON array', () => tokenizeJson(largeArray)],
  ['tokenize method-source YAML', () => tokenizeYaml(methodYaml)],
  ['recognize generated YAML output', () => isYamlDataDocument(methodYaml)],
  ['leave prose outside YAML candidates', () => isYamlDataDocument(plainText)],
  ['analyze method-source input and output panes', () => analyzeCall(methodBlock)],
  ['format method-source input to YAML', () => formatYamlText(JSON.stringify(methodSourceFixture.arguments))],
  ['model: default order formats reference result', () => formatJsonForOrder(references, DEFAULT_FORMAT_ORDER)],
  ['model: YAML off falls back to formatted JSON', () => formatJsonForOrder(references, DEFAULT_FORMAT_ORDER, false)],
  ['model: YAML off stops at raw before JSON', () => formatJsonForOrder(references, ['yaml', 'raw', 'json'], false)],
  ['model: default order falls back to formatted JSON', () => formatJsonForOrder(unsafeReferences, DEFAULT_FORMAT_ORDER)],
  ['model: default order formats large nested array', () => formatJsonForOrder(largeArray, DEFAULT_FORMAT_ORDER)],
  ['model: JSON-first order formats reference result', () => formatJsonForOrder(references, ['json', 'yaml', 'raw'])],
  ['model: format method-source result', () => formatJsonForOrder(JSON.stringify(methodSourceFixture.result), DEFAULT_FORMAT_ORDER)],
  ['model: format deeply nested arrays', () => formatJsonForOrder(deepJson, DEFAULT_FORMAT_ORDER)],
  ['model: default order rejects plain text', () => formatJsonForOrder(plainText, DEFAULT_FORMAT_ORDER)],
  ['model: raw-first order short-circuits plain text', () => formatJsonForOrder(plainText, ['raw', 'yaml', 'json'])],
  ['collect 100 viewer calls', () => collectToolCalls(viewerData)],
]

const results = cases.map(([name, fn]) => benchmark(name, fn))
const metadata = {
  node: process.version,
  platform: `${os.type()} ${os.release()} ${os.arch()}`,
  cpu: os.cpus()[0]?.model ?? 'unknown',
  measuredAt: new Date().toISOString(),
  elapsedMs: Math.round(performance.now()),
}

process.stdout.write(`${JSON.stringify({ metadata, results }, null, 2)}\n`)
