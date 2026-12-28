'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { buildCallModel, classifyText } = require('../src/io-model.cjs')

const jsonText = '{"items":[{"file":"A.cs","line":12}],"total":1}'

test('classifies JSON, plain text, and empty text', () => {
  assert.equal(classifyText(jsonText).kind, 'json')
  assert.equal(classifyText('Build succeeded.\nWarnings: 0').kind, 'text')
  assert.equal(classifyText('').kind, 'empty')
  assert.equal(classifyText('  {"incomplete":').kind, 'text')
  assert.equal(classifyText('0x10').kind, 'text')
})

test('reports pending and recorded input in each lifecycle phase', () => {
  const preparing = buildCallModel({ phase: 'preparing', block: { name: 'tool' } })
  assert.equal(preparing.state, 'preparing')
  assert.deepEqual(preparing.input, { availability: 'pending', kind: 'empty', raw: null })
  assert.equal(preparing.output.availability, 'pending')

  const started = buildCallModel({ phase: 'start', block: { argsRaw: '{"symbol":"A.B"}' } })
  assert.equal(started.state, 'running')
  assert.equal(started.input.kind, 'json')
  assert.equal(started.input.raw, '{"symbol":"A.B"}')
  assert.equal(started.output.availability, 'pending')
})

test('builds readable content blocks without losing recorded text', () => {
  const block = {
    call: { argsRaw: '{"symbol":"A.B"}' },
    content: [
      { type: 'text', text: jsonText },
      { type: 'text', text: 'Second note' },
      { type: 'image', data: 'not included', mediaType: 'image/png' },
    ],
    isError: false,
    meta: null,
  }
  const model = buildCallModel({ phase: 'result', block })
  assert.equal(model.state, 'completed')
  assert.equal(model.input.json.root.entries[0].value.value, 'A.B')
  assert.equal(model.output.availability, 'recorded')
  assert.deepEqual(model.output.blocks.map(item => item.kind), ['json', 'text', 'other'])
  assert.equal(model.output.blocks[1].raw, 'Second note')
  assert.equal(model.output.blocks[2].contentType, 'image')
  assert.equal(model.output.copyText, `${jsonText}\n\nSecond note`)
  assert.equal(model.error, null)
})

test('distinguishes empty, failed, stopped, and history-truncated results', () => {
  const empty = buildCallModel({
    phase: 'result',
    block: { call: { argsRaw: '{}' }, content: [], isError: false, meta: {} },
  })
  assert.equal(empty.state, 'completed')
  assert.equal(empty.output.availability, 'empty')

  const failed = buildCallModel({
    phase: 'result',
    block: {
      call: null,
      content: [{ type: 'text', text: 'Permission denied' }],
      isError: true,
      error: { name: 'ToolError', code: 'DENIED', reason: 'Write access denied' },
    },
  })
  assert.equal(failed.state, 'failed')
  assert.equal(failed.input.availability, 'unavailable')
  assert.equal(failed.output.blocks[0].kind, 'text')
  assert.deepEqual(failed.error, { name: 'ToolError', code: 'DENIED', reason: 'Write access denied' })

  const stopped = buildCallModel({
    phase: 'result',
    block: { call: { argsRaw: '{}' }, content: [], isError: false, meta: { stopped: true } },
  })
  assert.equal(stopped.state, 'stopped')

  const interrupted = buildCallModel({
    phase: 'result',
    block: { call: { argsRaw: '{}' }, content: [], isError: true, error: { code: 'interrupted' } },
  })
  assert.equal(interrupted.state, 'stopped')
})

test('does not mutate source blocks or expose non-text payloads', () => {
  const block = {
    call: { argsRaw: jsonText },
    content: [{ type: 'image', data: 'base64-secret' }, { type: 'audio', data: 'other-secret' }],
    isError: false,
  }
  const snapshot = structuredClone(block)
  const model = buildCallModel({ phase: 'result', block })
  assert.deepEqual(block, snapshot)
  assert.equal(model.output.blocks.length, 2)
  assert.equal(JSON.stringify(model).includes('base64-secret'), false)
  assert.equal(JSON.stringify(model).includes('other-secret'), false)
  assert.equal(model.output.copyText, '')
})
