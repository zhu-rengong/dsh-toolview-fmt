'use strict'

const { parseJsonAst } = require('./json-ast.cjs')

function classifyText(raw) {
  if (raw === '') return { kind: 'empty', raw }
  const parsed = parseJsonAst(raw)
  if (parsed.ok) return { kind: 'json', raw, json: parsed }
  return { kind: 'text', raw }
}

function normalizeError(error) {
  if (error === null || typeof error !== 'object') return null
  const normalized = {}
  for (const key of ['name', 'code', 'reason']) {
    if (typeof error[key] === 'string' && error[key] !== '') normalized[key] = error[key]
  }
  return Object.keys(normalized).length === 0 ? null : normalized
}

function resolveState(phase, block) {
  if (phase === 'preparing') return 'preparing'
  if (phase === 'start') return 'running'
  const stopped = block.error?.code === 'interrupted'
    || (block.meta !== null && typeof block.meta === 'object'
      && !Array.isArray(block.meta) && block.meta.stopped === true)
  if (stopped) return 'stopped'
  return block.isError === true ? 'failed' : 'completed'
}

function buildInput(phase, block) {
  if (phase === 'preparing') return { availability: 'pending', kind: 'empty', raw: null }
  let raw
  if (phase === 'start') {
    raw = typeof block.argsRaw === 'string' ? block.argsRaw : ''
  } else {
    if (block.call === null || typeof block.call !== 'object') {
      return { availability: 'unavailable', kind: 'empty', raw: null }
    }
    raw = typeof block.call.argsRaw === 'string' ? block.call.argsRaw : ''
  }
  return { availability: 'recorded', ...classifyText(raw) }
}

function buildOutput(phase, block) {
  if (phase !== 'result') return { availability: 'pending', blocks: [], copyText: '' }
  const content = Array.isArray(block.content) ? block.content : null
  if (content === null) return { availability: 'unavailable', blocks: [], copyText: '' }
  if (content.length === 0) return { availability: 'empty', blocks: [], copyText: '' }

  const texts = []
  const blocks = content.map(item => {
    if (item !== null && typeof item === 'object' && item.type === 'text' && typeof item.text === 'string') {
      texts.push(item.text)
      return { kind: 'text', ...classifyText(item.text) }
    }
    const contentType = item !== null && typeof item === 'object' && typeof item.type === 'string'
      ? item.type
      : 'unknown'
    return { kind: 'other', contentType }
  })
  return { availability: 'recorded', blocks, copyText: texts.join('\n\n') }
}

function buildCallModel({ phase, block }) {
  const input = buildInput(phase, block)
  const output = buildOutput(phase, block)
  const model = { phase, state: resolveState(phase, block), input, output, error: null }
  if (phase === 'result') model.error = normalizeError(block.error)
  return model
}

module.exports = { buildCallModel, classifyText }
