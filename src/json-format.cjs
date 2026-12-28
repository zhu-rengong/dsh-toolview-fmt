'use strict'

const { parseJsonAst } = require('./json-ast.cjs')

function scalarText(node) {
  if (node.type === 'string') return node.raw
  if (node.type === 'number') return node.raw
  if (node.type === 'boolean') return node.value ? 'true' : 'false'
  return 'null'
}

function valueText(node, depth, indent) {
  if (node.type === 'object') {
    if (node.entries.length === 0) return '{}'
    const childIndent = indent.repeat(depth + 1)
    const entries = node.entries.map(entry =>
      `${childIndent}${entry.keyRaw}: ${valueText(entry.value, depth + 1, indent)}`)
    return `{\n${entries.join(',\n')}\n${indent.repeat(depth)}}`
  }
  if (node.type === 'array') {
    if (node.items.length === 0) return '[]'
    const childIndent = indent.repeat(depth + 1)
    const items = node.items.map(item => `${childIndent}${valueText(item, depth + 1, indent)}`)
    return `[\n${items.join(',\n')}\n${indent.repeat(depth)}]`
  }
  return scalarText(node)
}

function formatJsonAst(root, indent = '  ') {
  return valueText(root, 0, indent)
}

function formatJsonText(text, options = {}) {
  if (typeof text !== 'string') return text
  const parsed = parseJsonAst(text, options.limits)
  if (!parsed.ok) return text
  return formatJsonAst(parsed.root, options.indent ?? '  ')
}

module.exports = { formatJsonAst, formatJsonText }
