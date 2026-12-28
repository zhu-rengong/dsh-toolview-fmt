'use strict'

const os = require('node:os')
const { performance } = require('node:perf_hooks')
const { benchmark } = require('./harness.cjs')
const { parseJsonAst } = require('../src/json-ast.cjs')
const { buildCallModel } = require('../src/io-model.cjs')
const { clipText, LIMITS } = require('../src/view-model.cjs')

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
const largeArray = JSON.stringify(Array.from({ length: 2000 }, (_, index) => ({
  id: index,
  label: `Record ${index}`,
  active: index % 2 === 0,
  nested: { score: index * 1.25, tags: ['one', 'two'] },
})))
const plainText = 'Build succeeded.\nWarnings: 0\nErrors: 0\n'.repeat(4000)
const resultBlock = {
  call: { argsRaw: input },
  content: [{ type: 'text', text: references }],
  isError: false,
  meta: null,
}
const plainBlock = {
  call: { argsRaw: '{}' },
  content: [{ type: 'text', text: plainText }],
  isError: false,
  meta: null,
}

const cases = [
  ['parse input object', () => parseJsonAst(input)],
  ['parse reference result', () => parseJsonAst(references)],
  ['parse large nested array', () => parseJsonAst(largeArray)],
  ['build JSON result model', () => buildCallModel({ phase: 'result', block: resultBlock })],
  ['build plain-text result model', () => buildCallModel({ phase: 'result', block: plainBlock })],
  ['clip large plain output', () => clipText(plainText, LIMITS.rawPreviewChars)],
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
