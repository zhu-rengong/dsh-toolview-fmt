'use strict'

const NUMBER_PATTERN = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/
const YAML_BLOCK_HEADER = /^[|>](?:([+-])([1-9])?|([1-9])([+-])?)?$/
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
  const quote = text[start]
  let position = start + 1
  while (position < text.length) {
    if (quote === "'") {
      if (text[position] !== "'") {
        position += 1
        continue
      }
      if (text[position + 1] === "'") {
        position += 2
        continue
      }
      return position + 1
    }
    if (text[position] === '\\') {
      position += 2
      continue
    }
    if (text[position] === quote) return position + 1
    position += 1
  }
  return text.length
}

function leadingSpaces(line) {
  let count = 0
  while (line[count] === ' ') count += 1
  return count
}

function isWhiteSpace(char) {
  return char === ' ' || char === '\t'
}

function findComment(text, start = 0) {
  let position = start
  while (position < text.length) {
    const char = text[position]
    if (char === "'" || char === '"') {
      position = scanQuoted(text, position)
      continue
    }
    if (char === '#' && (position === start || isWhiteSpace(text[position - 1]))) return position
    position += 1
  }
  return -1
}

function blockHeaderEnd(text) {
  const comment = findComment(text)
  const code = text.slice(0, comment === -1 ? text.length : comment).trim()
  return YAML_BLOCK_HEADER.test(code) ? code.length : -1
}

function classifyWord(tokens, word, isKey) {
  if (word === '') return
  if (isKey) {
    push(tokens, 'key', word)
    return
  }
  if (word === 'true' || word === 'false' || word === 'null') push(tokens, 'keyword', word)
  else if (NUMBER_PATTERN.test(word)) push(tokens, 'number', word)
  else push(tokens, 'string', word)
}

function tokenizeInline(tokens, text) {
  const headerLength = blockHeaderEnd(text)
  if (headerLength !== -1) {
    const comment = findComment(text)
    const limit = comment === -1 ? text.length : comment
    const code = text.slice(0, limit).trim()
    const start = text.indexOf(code)
    push(tokens, 'plain', text.slice(0, start))
    push(tokens, 'punctuation', code)
    const end = start + code.length
    push(tokens, 'plain', text.slice(end, limit))
    if (comment !== -1) push(tokens, 'comment', text.slice(comment))
    return true
  }
  let position = 0
  while (position < text.length) {
    const char = text[position]
    if (isWhiteSpace(char)) {
      let end = position + 1
      while (end < text.length && isWhiteSpace(text[end])) end += 1
      push(tokens, 'plain', text.slice(position, end))
      position = end
      continue
    }
    if (char === '#' && (position === 0 || isWhiteSpace(text[position - 1]))) {
      push(tokens, 'comment', text.slice(position))
      return false
    }
    if (char === '{' || char === '}' || char === '[' || char === ']' || char === ',' || char === ':') {
      push(tokens, 'punctuation', char)
      position += 1
      continue
    }
    if (char === "'" || char === '"') {
      const end = scanQuoted(text, position)
      let lookahead = end
      while (lookahead < text.length && isWhiteSpace(text[lookahead])) lookahead += 1
      const isKey = text[lookahead] === ':'
      push(tokens, isKey ? 'key' : 'string', text.slice(position, end))
      position = end
      continue
    }
    let end = position
    while (end < text.length) {
      const next = text[end]
      if (isWhiteSpace(next) || next === '{' || next === '}' || next === '[' || next === ']' || next === ',') break
      if (next === ':') {
        const following = text[end + 1]
        if (following === undefined || isWhiteSpace(following)
          || following === '{' || following === '}' || following === '[' || following === ']' || following === ',') break
      }
      end += 1
    }
    if (end === position) {
      push(tokens, 'plain', char)
      position += 1
      continue
    }
    let lookahead = end
    while (lookahead < text.length && isWhiteSpace(text[lookahead])) lookahead += 1
    classifyWord(tokens, text.slice(position, end), text[lookahead] === ':')
    position = end
  }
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
  while (line[position] === '-' && (position + 1 === line.length || isWhiteSpace(line[position + 1]))) {
    push(tokens, 'punctuation', '-')
    position += 1
    while (position < line.length && isWhiteSpace(line[position])) {
      push(tokens, 'plain', line[position])
      position += 1
    }
  }
  if (position >= line.length) return null
  if (line[position] === '#') {
    push(tokens, 'comment', line.slice(position))
    return null
  }
  if (line[position] !== '{' && line[position] !== '[') {
    const comment = findComment(line, position)
    const limit = comment === -1 ? line.length : comment
    let colon = -1
    if (line[position] === "'" || line[position] === '"') {
      const end = scanQuoted(line, position)
      if (line[end] === ':' && (end + 1 === limit || isWhiteSpace(line[end + 1]))) colon = end
    } else {
      for (let index = position; index < limit; index += 1) {
        if (line[index] === ':' && (index + 1 === limit || isWhiteSpace(line[index + 1]))) {
          colon = index
          break
        }
      }
    }
    if (colon !== -1) {
      const key = line.slice(position, colon)
      const trimmedKey = key.trimEnd()
      push(tokens, 'key', trimmedKey)
      push(tokens, 'plain', key.slice(trimmedKey.length))
      push(tokens, 'punctuation', ':')
      position = colon + 1
      while (position < limit && isWhiteSpace(line[position])) {
        push(tokens, 'plain', line[position])
        position += 1
      }
    }
  }
  const block = tokenizeInline(tokens, line.slice(position))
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
