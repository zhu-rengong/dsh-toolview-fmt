'use strict'

const { parseJsonAst, UNLIMITED_LIMITS } = require('./json-ast.cjs')
const { readCallRaw } = require('./viewer-model.cjs')

const TOOL_VARIANTS = {
  bash: 'bash',
  pwsh: 'bash',
  read: 'read',
  read_image: 'read',
  web_fetch: 'read',
  web_search: 'search',
  grep: 'search',
  glob: 'search',
  write: 'write',
  edit: 'edit',
  apply_patch: 'edit',
  run_code: 'code',
  cua_run_code: 'code',
  cordis_package_inspect: 'read',
  cordis_runtime_inspect: 'read',
}

const SUMMARY_KEYS = {
  bash: ['description', 'command'],
  read: ['path', 'file_path', 'url'],
  search: ['query', 'pattern', 'url'],
  write: ['path', 'file_path'],
  edit: ['path', 'file_path'],
  code: ['description'],
  others: [],
}

function firstLine(text) {
  const newline = text.indexOf('\n')
  return newline === -1 ? text : text.slice(0, newline)
}

function variantFor(toolName) {
  return TOOL_VARIANTS[toolName] ?? 'others'
}

function deriveSummary(toolName, raw) {
  if (typeof raw !== 'string' || raw === '') return ''
  let args
  try {
    args = JSON.parse(raw)
  } catch {
    return firstLine(raw)
  }
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    return typeof args === 'string' ? firstLine(args) : firstLine(raw)
  }
  const variant = variantFor(toolName)
  if (variant === 'search' && Array.isArray(args.queries)) {
    const queries = args.queries.filter(query => typeof query === 'string' && query !== '')
    if (queries.length > 0) return queries.map(firstLine).join(', ')
  }
  for (const key of SUMMARY_KEYS[variant]) {
    if (typeof args[key] === 'string' && args[key] !== '') return firstLine(args[key])
  }
  for (const value of Object.values(args)) {
    if (typeof value === 'string' && value !== '') return firstLine(value)
  }
  return firstLine(raw)
}

function callSummary(toolName, block) {
  const phase = 'kind' in block ? 'result' : block.phase
  const raw = phase === 'start'
    ? block.argsRaw
    : phase === 'result' ? block.call?.argsRaw : undefined
  return [toolName, deriveSummary(toolName, raw)].filter(Boolean).join(' · ')
}

function scalarText(node) {
  if (node.type === 'string') return node.raw
  if (node.type === 'number') return node.raw
  if (node.type === 'boolean') return node.value ? 'true' : 'false'
  return 'null'
}

function prettyValue(node, depth) {
  if (node.type === 'object') {
    if (node.entries.length === 0) return '{}'
    const indent = '  '.repeat(depth + 1)
    const entries = node.entries.map(entry =>
      `${indent}${entry.keyRaw}: ${prettyValue(entry.value, depth + 1)}`)
    return `{\n${entries.join(',\n')}\n${'  '.repeat(depth)}}`
  }
  if (node.type === 'array') {
    if (node.items.length === 0) return '[]'
    const indent = '  '.repeat(depth + 1)
    const items = node.items.map(item => `${indent}${prettyValue(item, depth + 1)}`)
    return `[\n${items.join(',\n')}\n${'  '.repeat(depth)}]`
  }
  return scalarText(node)
}

function analyzeCall(block) {
  const raw = readCallRaw(block)
  const input = {
    availability: raw.input.availability,
    rawText: null,
    canYaml: false,
    yamlText: null,
    tree: null,
  }
  if (raw.input.availability === 'recorded' && raw.input.raw !== '') {
    const parsed = parseJsonAst(raw.input.raw, UNLIMITED_LIMITS)
    if (parsed.ok) {
      input.rawText = raw.input.raw
      input.tree = parsed.root
      input.yamlText = raw.input.raw
      input.canYaml = true
    } else {
      input.rawText = raw.input.raw
    }
  }
  const output = {
    availability: raw.output.availability,
    rawText: raw.output.availability === 'recorded' ? raw.output.text : null,
    canYaml: false,
    yamlText: null,
    tree: null,
  }
  if (output.rawText !== null && output.rawText !== '') {
    const parsed = parseJsonAst(output.rawText, UNLIMITED_LIMITS)
    if (parsed.ok) {
      output.canYaml = true
      output.yamlText = output.rawText
      output.tree = parsed.root
    }
  }
  return { input, output }
}

function prettyJson(root) {
  return prettyValue(root, 0)
}

module.exports = { analyzeCall, callSummary, prettyJson, variantFor }
