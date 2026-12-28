'use strict'

const NUMBER_PATTERN = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/
const YAML_BLOCK_HEADER = /^\|[1-9]?[+-]?$/
const JSON_PUNCTUATION = new Set(['{', '}', '[', ']', ',', ':'])

function push(tokens, type, text) {
  if (text === '') return
  const last = tokens[tokens.length - 1]
  if (last !== undefined && last.type === type) last.text += text
  else tokens.push({ type, text })
}

function tokenizeJson(text) {
  const tokens = []
  let position = 0
  while (position < text.length) {
    const char = text[position]
    if (char === ' ' || char === '\t' || char === '\n' || char === '\r') {
      let end = position + 1
      while (end < text.length && ' \t\n\r'.includes(text[end])) end += 1
      push(tokens, 'plain', text.slice(position, end))
      position = end
      continue
    }
    if (char === '"') {
      let end = position + 1
      while (end < text.length) {
        if (text[end] === '\\') {
          end += 2
          continue
        }
        if (text[end] === '"') {
          end += 1
          break
        }
        end += 1
      }
      let lookahead = end
      while (lookahead < text.length && ' \t\n\r'.includes(text[lookahead])) lookahead += 1
      push(tokens, text[lookahead] === ':' ? 'key' : 'string', text.slice(position, end))
      position = end
      continue
    }
    if (JSON_PUNCTUATION.has(char)) {
      push(tokens, 'punctuation', char)
      position += 1
      continue
    }
    if (char === '-' || (char >= '0' && char <= '9')) {
      let end = position + 1
      while (end < text.length && '-+0123456789.eE'.includes(text[end])) end += 1
      push(tokens, 'number', text.slice(position, end))
      position = end
      continue
    }
    if (text.startsWith('true', position) || text.startsWith('false', position) || text.startsWith('null', position)) {
      const word = text.startsWith('false', position) ? 'false'
        : text.startsWith('null', position) ? 'null' : 'true'
      push(tokens, 'keyword', word)
      position += word.length
      continue
    }
    push(tokens, 'plain', char)
    position += 1
  }
  return tokens
}

function scanQuoted(text, start) {
  let position = start + 1
  while (position < text.length) {
    if (text[position] === '\\') {
      position += 2
      continue
    }
    if (text[position] === '"') return position + 1
    position += 1
  }
  return text.length
}

function leadingSpaces(line) {
  let count = 0
  while (line[count] === ' ') count += 1
  return count
}

function tokenizeScalar(tokens, text) {
  if (text === '') return null
  if (YAML_BLOCK_HEADER.test(text)) {
    push(tokens, 'punctuation', text)
    return true
  }
  if (text === '{}' || text === '[]') {
    push(tokens, 'punctuation', text)
    return false
  }
  if (text.startsWith('"')) {
    const end = scanQuoted(text, 0)
    push(tokens, 'string', text.slice(0, end))
    push(tokens, 'plain', text.slice(end))
    return false
  }
  if (text === 'true' || text === 'false' || text === 'null') push(tokens, 'keyword', text)
  else if (NUMBER_PATTERN.test(text)) push(tokens, 'number', text)
  else push(tokens, 'string', text)
  return false
}

function tokenizeLine(tokens, line) {
  const indent = leadingSpaces(line)
  push(tokens, 'plain', line.slice(0, indent))
  let position = indent
  if (line.slice(position).startsWith('#')) {
    push(tokens, 'comment', line.slice(position))
    return null
  }
  while (line.startsWith('- ', position)) {
    push(tokens, 'punctuation', '-')
    push(tokens, 'plain', ' ')
    position += 2
  }
  if (position >= line.length) return null

  if (line[position] === '"') {
    const end = scanQuoted(line, position)
    if (line[end] === ':' && (end + 1 === line.length || line[end + 1] === ' ')) {
      push(tokens, 'key', line.slice(position, end))
      push(tokens, 'punctuation', ':')
      position = end + 1
    }
  } else {
    const keyMatch = /^[A-Za-z_][A-Za-z0-9_-]*:(?= |$)/.exec(line.slice(position))
    if (keyMatch !== null) {
      push(tokens, 'key', keyMatch[0].slice(0, -1))
      push(tokens, 'punctuation', ':')
      position += keyMatch[0].length
    }
  }
  if (line[position] === ' ') {
    push(tokens, 'plain', ' ')
    position += 1
  }
  const block = tokenizeScalar(tokens, line.slice(position))
  return block ? indent : null
}

function tokenizeYaml(text) {
  const tokens = []
  let position = 0
  let blockIndent = null
  while (position < text.length) {
    const newline = text.indexOf('\n', position)
    const end = newline === -1 ? text.length : newline + 1
    const hasNewline = newline !== -1
    const line = text.slice(position, newline === -1 ? text.length : newline)
    position = end
    const indent = leadingSpaces(line)
    if (blockIndent !== null) {
      if (line.trim() === '' || indent > blockIndent) {
        push(tokens, 'literal', line)
        if (hasNewline) push(tokens, 'plain', '\n')
        continue
      }
      blockIndent = null
    }
    if (line === '') {
      if (hasNewline) push(tokens, 'plain', '\n')
      continue
    }
    if (line.trim() === '') {
      push(tokens, 'plain', line)
      if (hasNewline) push(tokens, 'plain', '\n')
      continue
    }
    const nextBlockIndent = tokenizeLine(tokens, line)
    if (hasNewline) push(tokens, 'plain', '\n')
    if (nextBlockIndent !== null) blockIndent = nextBlockIndent
  }
  return tokens
}

module.exports = { tokenizeJson, tokenizeYaml }
