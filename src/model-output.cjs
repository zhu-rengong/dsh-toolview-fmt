'use strict'

const NUMBER_PATTERN = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y
const PLAIN_KEY = /^[A-Za-z_][A-Za-z0-9_-]*$/
const PLAIN_VALUE = /^[A-Za-z_][A-Za-z0-9 _./\\-]*$/
const BLOCK_UNSAFE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u2028\u2029\ufeff\ufffe\uffff]/
const RESERVED = new Set([
  'null', 'true', 'false', 'yes', 'no', 'on', 'off', 'y', 'n',
  'nan', 'inf', 'infinity',
])
const INDENT = '  '

class InvalidJson extends Error {}

function parseJson(text) {
  let pos = 0
  let root
  let pending
  let needValue = true
  const stack = []

  function fail() {
    throw new InvalidJson()
  }

  function skipWhitespace() {
    while (pos < text.length) {
      const code = text.charCodeAt(pos)
      if (code !== 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) return
      pos += 1
    }
  }

  function readString() {
    const start = pos
    if (text.charCodeAt(pos) !== 0x22) fail()
    pos += 1
    let escaped = false
    while (pos < text.length) {
      const code = text.charCodeAt(pos)
      if (code === 0x22) {
        pos += 1
        const raw = text.slice(start, pos)
        if (!escaped) return { value: raw.slice(1, -1), raw }
        try {
          return { value: JSON.parse(raw), raw }
        } catch {
          return fail()
        }
      }
      if (code === 0x5c) {
        escaped = true
        pos += 2
        continue
      }
      if (code < 0x20) fail()
      pos += 1
    }
    return fail()
  }

  function readScalar() {
    const char = text[pos]
    if (char === '"') return { type: 'string', ...readString() }
    if (char === '-' || (char >= '0' && char <= '9')) {
      NUMBER_PATTERN.lastIndex = pos
      const match = NUMBER_PATTERN.exec(text)
      if (match === null) fail()
      pos += match[0].length
      return { type: 'number', raw: match[0] }
    }
    if (text.startsWith('true', pos)) {
      pos += 4
      return { type: 'boolean', value: true }
    }
    if (text.startsWith('false', pos)) {
      pos += 5
      return { type: 'boolean', value: false }
    }
    if (text.startsWith('null', pos)) {
      pos += 4
      return { type: 'null', value: null }
    }
    return fail()
  }

  function readKeyColon() {
    const key = readString()
    skipWhitespace()
    if (text[pos] !== ':') fail()
    pos += 1
    return key
  }

  try {
    while (true) {
      skipWhitespace()
      if (needValue) {
        const char = text[pos]
        if (char === '{') {
          pos += 1
          skipWhitespace()
          if (text[pos] === '}') {
            pos += 1
            pending = { type: 'object', entries: [] }
            needValue = false
          } else {
            const key = readKeyColon()
            stack.push({ type: 'object', entries: [], key })
            needValue = true
          }
          continue
        }
        if (char === '[') {
          pos += 1
          skipWhitespace()
          if (text[pos] === ']') {
            pos += 1
            pending = { type: 'array', items: [] }
            needValue = false
          } else {
            stack.push({ type: 'array', items: [] })
            needValue = true
          }
          continue
        }
        pending = readScalar()
        needValue = false
        continue
      }

      if (stack.length === 0) {
        root = pending
        skipWhitespace()
        if (pos !== text.length) fail()
        return root
      }

      const frame = stack[stack.length - 1]
      if (frame.type === 'array') {
        frame.items.push(pending)
      } else {
        frame.entries.push({ key: frame.key.value, keyRaw: frame.key.raw, value: pending })
        frame.key = undefined
      }
      pending = undefined
      skipWhitespace()
      const char = text[pos]
      if (frame.type === 'array') {
        if (char === ',') {
          pos += 1
          needValue = true
        } else if (char === ']') {
          pos += 1
          pending = { type: 'array', items: frame.items }
          stack.pop()
          needValue = false
        } else {
          fail()
        }
      } else if (char === ',') {
        pos += 1
        skipWhitespace()
        frame.key = readKeyColon()
        needValue = true
      } else if (char === '}') {
        pos += 1
        pending = { type: 'object', entries: frame.entries }
        stack.pop()
        needValue = false
      } else {
        fail()
      }
    }
  } catch (error) {
    if (error instanceof InvalidJson) return null
    throw error
  }
}

function scalarText(node) {
  if (node.type === 'string') return node.raw
  if (node.type === 'number') return node.raw
  if (node.type === 'boolean') return node.value ? 'true' : 'false'
  return 'null'
}

function indent(level) {
  return INDENT.repeat(level)
}

function prettyJson(root) {
  const chunks = []
  const tasks = [{ node: root, depth: 0 }]
  while (tasks.length > 0) {
    const task = tasks.pop()
    if (task.text !== undefined) {
      chunks.push(task.text)
      continue
    }
    const { node, depth } = task
    if (node.type === 'object' && node.entries.length > 0) {
      chunks.push('{\n')
      tasks.push({ text: `\n${indent(depth)}}` })
      for (let index = node.entries.length - 1; index >= 0; index -= 1) {
        const entry = node.entries[index]
        tasks.push({ node: entry.value, depth: depth + 1 })
        tasks.push({ text: `${index === 0 ? '' : ',\n'}${indent(depth + 1)}${entry.keyRaw}: ` })
      }
      continue
    }
    if (node.type === 'array' && node.items.length > 0) {
      chunks.push('[\n')
      tasks.push({ text: `\n${indent(depth)}]` })
      for (let index = node.items.length - 1; index >= 0; index -= 1) {
        tasks.push({ node: node.items[index], depth: depth + 1 })
        tasks.push({ text: `${index === 0 ? '' : ',\n'}${indent(depth + 1)}` })
      }
      continue
    }
    if (node.type === 'object') chunks.push('{}')
    else if (node.type === 'array') chunks.push('[]')
    else chunks.push(scalarText(node))
  }
  return chunks.join('')
}

function hasInvalidYamlScalar(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(index + 1)
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true
      index += 1
      continue
    }
    if (code >= 0xdc00 && code <= 0xdfff) return true
    if (code === 0xfffe || code === 0xffff) return true
  }
  return false
}

function isSafeYamlNumber(raw) {
  const value = Number(raw)
  if (!Number.isFinite(value) || Object.is(value, -0)) return false
  if (Number.isInteger(value) && !Number.isSafeInteger(value)) return false
  if (value === 0 && !/^-?0(?:\.0*)?(?:[eE][+-]?\d+)?$/.test(raw)) return false
  return true
}

function isYamlSafe(root) {
  const stack = [root]
  while (stack.length > 0) {
    const node = stack.pop()
    if (node.type === 'object') {
      const keys = new Set()
      for (const entry of node.entries) {
        if (keys.has(entry.key) || hasInvalidYamlScalar(entry.key)) return false
        keys.add(entry.key)
        stack.push(entry.value)
      }
      continue
    }
    if (node.type === 'array') {
      for (const item of node.items) stack.push(item)
      continue
    }
    if (node.type === 'number' && !isSafeYamlNumber(node.raw)) return false
    if (node.type === 'string' && hasInvalidYamlScalar(node.value)) return false
  }
  return true
}

function quoteYaml(value) {
  return JSON.stringify(value).replace(
    /[\u007f-\u009f\u2028\u2029\ufeff\ufffe\uffff]/g,
    character => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`)
}

function isPlain(value, pattern, allowSpace) {
  if (!pattern.test(value) || value !== value.trim()) return false
  if (allowSpace && value.includes('  ')) return false
  return !RESERVED.has(value.toLowerCase())
}

function plainValue(value) {
  return isPlain(value, PLAIN_VALUE, true) ? value : null
}

function plainKey(value) {
  return isPlain(value, PLAIN_KEY, false) ? value : null
}

function blockHeader(value) {
  if (!value.includes('\n') || value.includes('\r') || value.includes('\t')) return null
  if (BLOCK_UNSAFE.test(value) || value.trim() === '') return null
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

function blockContent(value, level) {
  const pad = indent(level)
  const parts = value.split('\n')
  const count = value.endsWith('\n') ? parts.length - 1 : parts.length
  const chunks = []
  for (let index = 0; index < count; index += 1) {
    chunks.push(parts[index] === '' ? '\n' : `${pad}${parts[index]}\n`)
  }
  return chunks.join('')
}

function prefix(text) {
  return { previous: null, text }
}

function extendPrefix(previous, text) {
  return { previous, text }
}

function prefixText(value) {
  const parts = []
  for (let current = value; current !== null; current = current.previous) parts.push(current.text)
  return parts.reverse().join('')
}

function yamlFromAst(root) {
  if (!isYamlSafe(root)) return null
  const chunks = []
  const tasks = [{ node: root, level: 0, firstPrefix: null }]
  while (tasks.length > 0) {
    const task = tasks.pop()
    if (task.text !== undefined) {
      chunks.push(task.text)
      continue
    }
    const { node, level } = task
    if (node.type === 'object' && node.entries.length > 0) {
      const pad = indent(level)
      for (let index = node.entries.length - 1; index >= 0; index -= 1) {
        const entry = node.entries[index]
        const start = prefixText(index === 0 && task.firstPrefix !== null ? task.firstPrefix : prefix(pad))
        const key = plainKey(entry.key) ?? quoteYaml(entry.key)
        const inline = inlineText(entry.value)
        if (inline !== null) {
          tasks.push({ text: `${start}${key}: ${inline}\n` })
          continue
        }
        const header = entry.value.type === 'string' ? blockHeader(entry.value.value) : null
        if (header !== null) {
          tasks.push({ text: blockContent(entry.value.value, level + 1) })
          tasks.push({ text: `${start}${key}: ${header}\n` })
          continue
        }
        tasks.push({ node: entry.value, level: level + 1, firstPrefix: null })
        tasks.push({ text: `${start}${key}:\n` })
      }
      continue
    }
    if (node.type === 'array' && node.items.length > 0) {
      const pad = indent(level)
      for (let index = node.items.length - 1; index >= 0; index -= 1) {
        const item = node.items[index]
        const start = index === 0 && task.firstPrefix !== null ? task.firstPrefix : prefix(pad)
        const inline = inlineText(item)
        if (inline !== null) {
          tasks.push({ text: `${prefixText(start)}- ${inline}\n` })
          continue
        }
        const header = item.type === 'string' ? blockHeader(item.value) : null
        if (header !== null) {
          tasks.push({ text: blockContent(item.value, level + 1) })
          tasks.push({ text: `${prefixText(start)}- ${header}\n` })
          continue
        }
        tasks.push({ node: item, level: level + 1, firstPrefix: extendPrefix(start, '- ') })
      }
      continue
    }
    const header = node.type === 'string' ? blockHeader(node.value) : null
    if (header !== null) {
      chunks.push(`${header}\n`)
      chunks.push(blockContent(node.value, 1))
    } else {
      chunks.push(inlineText(node))
    }
  }
  return chunks.join('').replace(/\n$/, '')
}

function formatJsonForOrder(text, order, allowYaml = true) {
  if (typeof text !== 'string' || !Array.isArray(order)) return null
  let parsed = false
  let root = null
  for (const format of order) {
    if (format === 'raw') return null
    if (format === 'yaml' && allowYaml === false) continue
    if (format !== 'json' && format !== 'yaml') continue
    if (!parsed) {
      root = parseJson(text)
      parsed = true
    }
    if (root === null) return null
    if (format === 'json') return prettyJson(root)
    const yaml = yamlFromAst(root)
    if (yaml !== null) return yaml
  }
  return null
}

module.exports = { formatJsonForOrder, parseJson, prettyJson, yamlFromAst }
