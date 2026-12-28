'use strict'

const { parseJsonAst } = require('./json-ast.cjs')

const UNLIMITED = Object.freeze({
  maxChars: Infinity,
  maxDepth: Infinity,
  maxNodes: Infinity,
})

const INDENT = '  '
const PLAIN_KEY = /^[A-Za-z_][A-Za-z0-9_-]*$/
const PLAIN_VALUE = /^[A-Za-z0-9_./\\:+@?$=<>()\-]+(?: [A-Za-z0-9_./\\:+@?$=<>()\-]+)*$/
const RESERVED = new Set([
  'null', 'true', 'false', 'yes', 'no', 'on', 'off', 'y', 'n',
])
const NUMBERISH = /^[-+]?(?:\d|\.(?:inf|nan)\b)/i
const BLOCK_UNSAFE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u2028\u2029]/

function quoteYaml(value) {
  return JSON.stringify(value).replace(
    /[\u007f-\u009f\u2028\u2029]/g,
    character => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0').toUpperCase()}`)
}

function plainValue(value) {
  if (value === '' || !PLAIN_VALUE.test(value)) return null
  if (/^[-?:]/.test(value) || value.endsWith(':')) return null
  if (RESERVED.has(value.toLowerCase()) || NUMBERISH.test(value)) return null
  if (value.includes(': ')) return null
  return value
}

function plainKey(value) {
  if (!PLAIN_KEY.test(value)) return null
  if (RESERVED.has(value.toLowerCase()) || NUMBERISH.test(value)) return null
  return value
}

function blockHeader(value) {
  if (!value.includes('\n') || BLOCK_UNSAFE.test(value) || /\r(?!\n)/.test(value) || value.trim() === '') return null
  let trailing = 0
  for (let index = value.length - 1; index >= 0 && value[index] === '\n'; index -= 1) trailing += 1
  if (trailing > 1) return null
  return trailing === 1 ? '|2' : '|2-'
}

function inlineText(node) {
  if (node.type === 'object') return node.entries.length === 0 ? '{}' : null
  if (node.type === 'array') return node.items.length === 0 ? '[]' : null
  if (node.type === 'string') {
    if (blockHeader(node.value) !== null) return null
    return plainValue(node.value) ?? quoteYaml(node.value)
  }
  if (node.type === 'number') return node.raw
  if (node.type === 'boolean') return node.value ? 'true' : 'false'
  return 'null'
}

function appendBlockContent(lines, value, level) {
  const pad = INDENT.repeat(level)
  const parts = value.split('\n')
  const count = value.endsWith('\n') ? parts.length - 1 : parts.length
  for (let index = 0; index < count; index += 1) {
    const part = parts[index]
    lines.push(part === '' ? '' : pad + part)
  }
}

function emitMapping(entries, level, lines) {
  const pad = INDENT.repeat(level)
  for (const entry of entries) {
    const key = plainKey(entry.key) ?? quoteYaml(entry.key)
    const inline = inlineText(entry.value)
    if (inline !== null) {
      lines.push(`${pad}${key}: ${inline}`)
      continue
    }
    if (entry.value.type === 'string') {
      lines.push(`${pad}${key}: ${blockHeader(entry.value.value)}`)
      appendBlockContent(lines, entry.value.value, level + 1)
      continue
    }
    lines.push(`${pad}${key}:`)
    emitBlock(entry.value, level + 1, lines)
  }
}

function emitSequence(items, level, lines) {
  const pad = INDENT.repeat(level)
  for (const item of items) {
    const inline = inlineText(item)
    if (inline !== null) {
      lines.push(`${pad}- ${inline}`)
      continue
    }
    if (item.type === 'string') {
      lines.push(`${pad}- ${blockHeader(item.value)}`)
      appendBlockContent(lines, item.value, level + 1)
      continue
    }
    const child = []
    emitBlock(item, level + 1, child)
    const childPad = INDENT.repeat(level + 1)
    child[0] = `${pad}- ${child[0].slice(childPad.length)}`
    lines.push(...child)
  }
}

function emitBlock(node, level, lines) {
  if (node.type === 'object') emitMapping(node.entries, level, lines)
  else emitSequence(node.items, level, lines)
}

function yamlFromAst(root) {
  const inline = inlineText(root)
  if (inline !== null) return inline
  const lines = []
  if (root.type === 'string') {
    lines.push(blockHeader(root.value))
    appendBlockContent(lines, root.value, 1)
  } else {
    emitBlock(root, 0, lines)
  }
  return lines.join('\n')
}

function formatYamlText(text) {
  if (typeof text !== 'string') return text
  try {
    const parsed = parseJsonAst(text, UNLIMITED)
    if (!parsed.ok) return text
    return yamlFromAst(parsed.root)
  } catch (error) {
    if (error instanceof RangeError) return text
    throw error
  }
}

module.exports = { formatYamlText, yamlFromAst }
