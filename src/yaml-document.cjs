'use strict'

const BLOCK_HEADER = /^[|>](?:([+-])([1-9])?|([1-9])([+-])?)?$/
const RESERVED_PLAIN_START = new Set(['&', '*', '!', '|', '>', "'", '"', '%', '@', '`', '#', '{', '}', '[', ']', ','])
const INVALID_CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u0084\u0086-\u009f]/

function isWhiteSpace(char) {
  return char === ' ' || char === '\t'
}

function skipWhiteSpace(text, position) {
  while (position < text.length && isWhiteSpace(text[position])) position += 1
  return position
}

function stripInlineComment(text) {
  let quote = null
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quote === "'") {
      if (char !== "'") continue
      if (text[index + 1] === "'") {
        index += 1
        continue
      }
      quote = null
      continue
    }
    if (quote === '"') {
      if (char === '\\') {
        index += 1
        continue
      }
      if (char === '"') quote = null
      continue
    }
    if (char === "'" || char === '"') {
      quote = char
      continue
    }
    if (char === '#' && (index === 0 || isWhiteSpace(text[index - 1]))) return text.slice(0, index)
  }
  return text
}

function quotedEnd(text, start) {
  const quote = text[start]
  let position = start + 1
  while (position < text.length) {
    const char = text[position]
    if (quote === "'") {
      if (char !== "'") {
        position += 1
        continue
      }
      if (text[position + 1] === "'") {
        position += 2
        continue
      }
      return position + 1
    }
    if (char === '\\') {
      if (position + 1 >= text.length) return -1
      position += 2
      continue
    }
    if (char === '"') return position + 1
    position += 1
  }
  return -1
}

function validQuotedScalar(text) {
  if (text.length === 0) return false
  const end = quotedEnd(text, 0)
  return end === text.length
}

function validPlainScalar(text) {
  if (text === '' || INVALID_CONTROL.test(text)) return false
  if (RESERVED_PLAIN_START.has(text[0])) return false
  if ((text[0] === '-' || text[0] === '?' || text[0] === ':')
    && (text.length === 1 || isWhiteSpace(text[1]))) return false
  if (text.endsWith(':')) return false
  for (let index = 0; index < text.length - 1; index += 1) {
    if (text[index] === ':' && isWhiteSpace(text[index + 1])) return false
    if (text[index] === '#' && isWhiteSpace(text[index - 1])) return false
  }
  return true
}

function validScalar(text) {
  const value = stripInlineComment(text).trim()
  if (value === '') return false
  if (value[0] === "'" || value[0] === '"') return validQuotedScalar(value)
  return validPlainScalar(value)
}

function validPlainKey(text) {
  if (text === '' || INVALID_CONTROL.test(text)) return false
  if (RESERVED_PLAIN_START.has(text[0])) return false
  if ((text[0] === '-' || text[0] === '?' || text[0] === ':')
    && (text.length === 1 || isWhiteSpace(text[1]))) return false
  return true
}

function splitMappingEntry(content) {
  if (content === '') return null
  if (content[0] === "'" || content[0] === '"') {
    const end = quotedEnd(content, 0)
    if (end === -1) return null
    const key = content.slice(0, end)
    if (!validQuotedScalar(key)) return null
    let position = skipWhiteSpace(content, end)
    if (content[position] !== ':') return null
    position += 1
    if (position < content.length && !isWhiteSpace(content[position])) return null
    return {
      key,
      colon: end,
      valueStart: skipWhiteSpace(content, position),
    }
  }
  for (let index = 0; index < content.length; index += 1) {
    const char = content[index]
    if (char === '#' && (index === 0 || isWhiteSpace(content[index - 1]))) return null
    if (char !== ':') continue
    if (index + 1 < content.length && !isWhiteSpace(content[index + 1])) continue
    const key = content.slice(0, index).trimEnd()
    if (!validPlainKey(key)) return null
    return {
      key,
      colon: index,
      valueStart: skipWhiteSpace(content, index + 1),
    }
  }
  return null
}

function isSequenceIndicator(content) {
  return content[0] === '-' && (content.length === 1 || isWhiteSpace(content[1]))
}

function blockHeader(text) {
  const match = BLOCK_HEADER.exec(stripInlineComment(text).trim())
  if (match === null) return null
  const digit = match[2] ?? match[3]
  return { indent: digit === undefined ? null : Number(digit) }
}

function inspectLine(raw) {
  let indent = 0
  while (raw[indent] === ' ') indent += 1
  const content = raw.slice(indent)
  if (content.trim() === '') {
    if (content.includes('\t')) return { invalid: true }
    return { blank: true, indent, content: '' }
  }
  if (content[0] === '\t') return { invalid: true }
  return { blank: false, invalid: false, indent, content }
}

function createFlowParser(lines, startLine, startColumn, baseIndent) {
  let lineIndex = startLine
  let column = startColumn
  let failed = false

  function hasValidIndent() {
    if (lineIndex === startLine) return true
    const line = lines[lineIndex]
    if (/^[ \t]*$/.test(line)) return true
    let indent = 0
    while (line[indent] === ' ') indent += 1
    return line[indent] !== '\t' && indent > baseIndent
  }

  function advanceLine() {
    lineIndex += 1
    column = 0
    if (lineIndex < lines.length && !hasValidIndent()) {
      failed = true
      return false
    }
    return true
  }

  function skipTrivia() {
    while (lineIndex < lines.length) {
      const line = lines[lineIndex]
      if (column >= line.length) {
        if (!advanceLine()) return false
        continue
      }
      const char = line[column]
      if (isWhiteSpace(char)) {
        column += 1
        continue
      }
      if (char === '#') {
        if (column > 0 && !isWhiteSpace(line[column - 1])) {
          failed = true
          return false
        }
        column = line.length
        continue
      }
      return true
    }
    return false
  }

  function scanQuoted() {
    const line = lines[lineIndex]
    const quote = line[column]
    column += 1
    while (column < line.length) {
      const char = line[column]
      if (quote === "'") {
        if (char !== "'") {
          column += 1
          continue
        }
        if (line[column + 1] === "'") {
          column += 2
          continue
        }
        column += 1
        return { type: 'scalar' }
      }
      if (char === '\\') {
        if (column + 1 >= line.length) return null
        column += 2
        continue
      }
      if (char === '"') {
        column += 1
        return { type: 'scalar' }
      }
      column += 1
    }
    return null
  }

  function scanPlain() {
    const line = lines[lineIndex]
    const start = column
    while (column < line.length) {
      const char = line[column]
      if (char === ',' || char === '[' || char === ']' || char === '{' || char === '}') break
      if (char === ':' && (column + 1 >= line.length || isWhiteSpace(line[column + 1])
        || ',[]{}'.includes(line[column + 1]))) break
      if (char === '#' && column > start && isWhiteSpace(line[column - 1])) break
      column += 1
    }
    const value = line.slice(start, column).trimEnd()
    if (value === '') return null
    if (RESERVED_PLAIN_START.has(value[0])) return null
    if ((value[0] === '-' || value[0] === '?' || value[0] === ':')
      && (value.length === 1 || isWhiteSpace(value[1]))) return null
    if (INVALID_CONTROL.test(value)) return null
    return { type: 'scalar' }
  }

  function nextToken() {
    if (!skipTrivia()) return null
    const char = lines[lineIndex][column]
    if (char === '{') {
      column += 1
      return { type: 'open-map' }
    }
    if (char === '[') {
      column += 1
      return { type: 'open-seq' }
    }
    if (char === '}') {
      column += 1
      return { type: 'close-map' }
    }
    if (char === ']') {
      column += 1
      return { type: 'close-seq' }
    }
    if (char === ',') {
      column += 1
      return { type: 'comma' }
    }
    if (char === ':') {
      column += 1
      return { type: 'colon' }
    }
    if (char === "'" || char === '"') {
      const token = scanQuoted()
      if (token === null) failed = true
      return token
    }
    const token = scanPlain()
    if (token === null) failed = true
    return token
  }

  function isOpen(token) {
    return token !== null && (token.type === 'open-map' || token.type === 'open-seq')
  }

  function createFrame(token) {
    return {
      kind: token.type === 'open-map' ? 'map' : 'seq',
      state: 'first',
    }
  }

  function finishRoot() {
    const rest = lines[lineIndex].slice(column)
    if (rest.trim() !== '' && !/^[ \t]+#/.test(rest)) return null
    return { endLine: lineIndex }
  }

  const frames = []
  let rootKind = null
  let token = nextToken()
  while (true) {
    if (failed) return null
    if (frames.length === 0) {
      if (rootKind !== null) return null
      if (!isOpen(token)) return null
      rootKind = token.type === 'open-map' ? 'flow-map' : 'flow-seq'
      frames.push(createFrame(token))
      token = nextToken()
      continue
    }
    const frame = frames[frames.length - 1]
    if (frame.kind === 'map') {
      if (frame.state === 'first' || frame.state === 'key') {
        if (token === null) return null
        if (token.type === 'close-map') {
          frames.pop()
          if (frames.length === 0) return finishRoot()
          token = nextToken()
          continue
        }
        if (token.type !== 'scalar') return null
        frame.state = 'colon'
        token = nextToken()
        continue
      }
      if (frame.state === 'colon') {
        if (token === null || token.type !== 'colon') return null
        frame.state = 'value-start'
        token = nextToken()
        continue
      }
      if (frame.state === 'value-start') {
        if (token === null) return null
        if (token.type === 'comma') {
          frame.state = 'key'
          token = nextToken()
          continue
        }
        if (token.type === 'close-map') {
          frames.pop()
          if (frames.length === 0) return finishRoot()
          token = nextToken()
          continue
        }
        frame.state = 'after-value'
        if (isOpen(token)) {
          frames.push(createFrame(token))
          token = nextToken()
          continue
        }
        if (token.type !== 'scalar') return null
        token = nextToken()
        continue
      }
      if (frame.state === 'after-value') {
        if (token === null) return null
        if (token.type === 'comma') {
          frame.state = 'key'
          token = nextToken()
          continue
        }
        if (token.type === 'close-map') {
          frames.pop()
          if (frames.length === 0) return finishRoot()
          token = nextToken()
          continue
        }
        return null
      }
      return null
    }
    if (frame.state === 'first' || frame.state === 'node') {
      if (token === null) return null
      if (token.type === 'close-seq') {
        if (frame.state === 'first' || frame.state === 'node') {
          frames.pop()
          if (frames.length === 0) return finishRoot()
          token = nextToken()
          continue
        }
      }
      frame.state = 'after-value'
      if (isOpen(token)) {
        frames.push(createFrame(token))
        token = nextToken()
        continue
      }
      if (token.type !== 'scalar') return null
      token = nextToken()
      continue
    }
    if (frame.state === 'after-value') {
      if (token === null) return null
      if (token.type === 'comma') {
        frame.state = 'node'
        token = nextToken()
        continue
      }
      if (token.type === 'close-seq') {
        frames.pop()
        if (frames.length === 0) return finishRoot()
        token = nextToken()
        continue
      }
      return null
    }
    return null
  }
}

function consumeBlockScalar(lines, startLine, baseIndent, explicitIndent) {
  let requiredIndent = explicitIndent === null ? null : baseIndent + explicitIndent
  let nextLine = startLine + 1
  while (nextLine < lines.length) {
    const raw = lines[nextLine]
    if (/^ *$/.test(raw)) {
      nextLine += 1
      continue
    }
    let indent = 0
    while (raw[indent] === ' ') indent += 1
    if (indent <= baseIndent) break
    if (requiredIndent === null) requiredIndent = indent
    if (indent < requiredIndent) {
      if (indent > baseIndent) return { ok: false }
      break
    }
    nextLine += 1
  }
  return { ok: true, nextLine }
}

function isYamlDataDocument(text) {
  if (typeof text !== 'string' || text === '') return false
  const normalized = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const lines = normalized.split(/\r\n|\n|\r/)
  const frames = []
  let cursor = 0
  let rootStarted = false
  let rootKind = null
  let rootQualifies = false
  let rootEntries = 0
  let documentStart = false
  let documentEnded = false

  while (cursor < lines.length) {
    const line = inspectLine(lines[cursor])
    if (line.invalid) return false
    if (line.blank) {
      cursor += 1
      continue
    }
    if (line.content[0] === '#') {
      cursor += 1
      continue
    }
    const structural = stripInlineComment(line.content).trim()
    if (structural === '---' || structural === '...') {
      if (structural === '---') {
        if (rootStarted || documentStart || documentEnded) return false
        frames.length = 0
        documentStart = true
        rootQualifies = true
      } else {
        if (!rootStarted || documentEnded) return false
        frames.length = 0
        documentEnded = true
      }
      cursor += 1
      continue
    }
    if (documentEnded) return false
    if (!rootStarted) {
      if (structural[0] === '%') return false
      const first = line.content[0]
      if (first === '{' || first === '[') {
        const flow = createFlowParser(lines, cursor, line.indent, -1)
        if (flow === null) return false
        rootKind = 'flow'
        rootStarted = true
        rootQualifies = true
        cursor = flow.endLine + 1
        continue
      }
      if (!isSequenceIndicator(line.content) && splitMappingEntry(line.content) === null) return false
      rootKind = isSequenceIndicator(line.content) ? 'seq' : 'map'
      frames.push({
        kind: rootKind,
        indent: line.indent,
        pending: false,
      })
      rootStarted = true
    }
    if (frames.length === 0) return false

    let view = { indent: line.indent, column: line.indent }
    let consumed = false
    while (!consumed) {
      if (frames.length === 0) return false
      const frame = frames[frames.length - 1]
      const content = lines[cursor].slice(view.column)

      if (frame.pending) {
        if (view.indent > frame.indent) {
          frame.pending = false
          rootQualifies = true
          if (content[0] === '{' || content[0] === '[') {
            const flow = createFlowParser(lines, cursor, view.column, frame.indent)
            if (flow === null) return false
            cursor = flow.endLine + 1
            consumed = true
            break
          }
          const header = blockHeader(content)
          if (header !== null) {
            const scalar = consumeBlockScalar(lines, cursor, frame.indent, header.indent)
            if (!scalar.ok) return false
            cursor = scalar.nextLine
            consumed = true
            break
          }
          if (isSequenceIndicator(content)) {
            frames.push({ kind: 'seq', indent: view.indent, pending: false })
            continue
          }
          if (splitMappingEntry(content) !== null) {
            frames.push({ kind: 'map', indent: view.indent, pending: false })
            continue
          }
          if (!validScalar(content)) return false
          cursor += 1
          consumed = true
          break
        }
        if (frame.kind === 'map' && view.indent === frame.indent && isSequenceIndicator(content)) {
          frame.pending = false
          rootQualifies = true
          frames.push({ kind: 'seq', indent: view.indent, pending: false })
          continue
        }
        frame.pending = false
      }

      if (view.indent < frame.indent) {
        frames.pop()
        if (frames.length === 0) return false
        continue
      }
      if (view.indent > frame.indent) return false

      if (frame.kind === 'map') {
        if (isSequenceIndicator(content)) return false
        const entry = splitMappingEntry(content)
        if (entry === null) return false
        if (frames.length === 1) {
          rootEntries += 1
          if (rootEntries > 1) rootQualifies = true
        }
        const value = content.slice(entry.valueStart)
        if (value === '' || value[0] === '#') {
          frame.pending = true
          cursor += 1
          consumed = true
          break
        }
        if (value[0] === '{' || value[0] === '[') {
          const flow = createFlowParser(lines, cursor, view.column + entry.valueStart, frame.indent)
          if (flow === null) return false
          rootQualifies = true
          cursor = flow.endLine + 1
          consumed = true
          break
        }
        const header = blockHeader(value)
        if (header !== null) {
          const scalar = consumeBlockScalar(lines, cursor, frame.indent, header.indent)
          if (!scalar.ok) return false
          rootQualifies = true
          cursor = scalar.nextLine
          consumed = true
          break
        }
        if (!validScalar(value)) return false
        cursor += 1
        consumed = true
        break
      }

      if (!isSequenceIndicator(content)) {
        frames.pop()
        if (frames.length === 0) return false
        continue
      }
      if (frames.length === 1) {
        rootEntries += 1
        if (rootEntries > 1) rootQualifies = true
      }
      let position = 1
      while (position < content.length && isWhiteSpace(content[position])) {
        if (content[position] === '\t') return false
        position += 1
      }
      if (position >= content.length || content[position] === '#') {
        frame.pending = true
        cursor += 1
        consumed = true
        break
      }
      const rest = content.slice(position)
      const absoluteColumn = view.column + position
      if (rest[0] === '{' || rest[0] === '[') {
        const flow = createFlowParser(lines, cursor, absoluteColumn, frame.indent)
        if (flow === null) return false
        rootQualifies = true
        cursor = flow.endLine + 1
        consumed = true
        break
      }
      const header = blockHeader(rest)
      if (header !== null) {
        const scalar = consumeBlockScalar(lines, cursor, frame.indent, header.indent)
        if (!scalar.ok) return false
        rootQualifies = true
        cursor = scalar.nextLine
        consumed = true
        break
      }
      if (isSequenceIndicator(rest)) {
        rootQualifies = true
        view = { indent: absoluteColumn, column: absoluteColumn }
        frames.push({ kind: 'seq', indent: absoluteColumn, pending: false })
        continue
      }
      if (splitMappingEntry(rest) !== null) {
        rootQualifies = true
        view = { indent: absoluteColumn, column: absoluteColumn }
        frames.push({ kind: 'map', indent: absoluteColumn, pending: false })
        continue
      }
      if (!validScalar(rest)) return false
      cursor += 1
      consumed = true
    }
  }

  return rootStarted && rootQualifies && (rootKind === 'map' || rootKind === 'seq' || rootKind === 'flow')
}

module.exports = { isYamlDataDocument }
