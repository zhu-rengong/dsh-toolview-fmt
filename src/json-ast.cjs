'use strict'

const DEFAULT_LIMITS = Object.freeze({
  maxChars: 1_000_000,
  maxDepth: 64,
  maxNodes: 50_000,
})

const UNLIMITED_LIMITS = Object.freeze({
  maxChars: Infinity,
  maxDepth: Infinity,
  maxNodes: Infinity,
})

const NUMBER_PATTERN = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y

class ParseFailure extends Error {
  constructor(reason) {
    super(reason)
    this.name = 'ParseFailure'
    this.reason = reason
  }
}

class JsonParser {
  constructor(text, limits) {
    this.text = text
    this.length = text.length
    this.pos = 0
    this.nodes = 0
    this.maxDepth = 0
    this.limits = limits
  }

  parse() {
    this.skipWhitespace()
    if (this.pos >= this.length) this.fail('invalid')
    const root = this.parseValue(1)
    this.skipWhitespace()
    if (this.pos !== this.length) this.fail('invalid')
    return { ok: true, root, nodes: this.nodes, depth: this.maxDepth }
  }

  skipWhitespace() {
    while (this.pos < this.length) {
      const code = this.text.charCodeAt(this.pos)
      if (code !== 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) return
      this.pos += 1
    }
  }

  parseValue(depth) {
    if (depth > this.limits.maxDepth) this.fail('too-deep')
    if (this.nodes >= this.limits.maxNodes) this.fail('too-many-nodes')
    this.nodes += 1
    if (depth > this.maxDepth) this.maxDepth = depth

    const char = this.text[this.pos]
    if (char === '{') return this.parseObject(depth)
    if (char === '[') return this.parseArray(depth)
    if (char === '"') {
      const token = this.parseString()
      return { type: 'string', value: token.value, raw: token.raw }
    }
    if (char === '-' || (char >= '0' && char <= '9')) return this.parseNumber()
    if (this.text.startsWith('true', this.pos)) {
      this.pos += 4
      return { type: 'boolean', value: true }
    }
    if (this.text.startsWith('false', this.pos)) {
      this.pos += 5
      return { type: 'boolean', value: false }
    }
    if (this.text.startsWith('null', this.pos)) {
      this.pos += 4
      return { type: 'null', value: null }
    }
    return this.fail('invalid')
  }

  parseObject(depth) {
    const entries = []
    this.pos += 1
    this.skipWhitespace()
    if (this.text[this.pos] === '}') {
      this.pos += 1
      return { type: 'object', entries }
    }
    while (this.pos < this.length) {
      if (this.text[this.pos] !== '"') this.fail('invalid')
      const key = this.parseString()
      this.skipWhitespace()
      if (this.text[this.pos] !== ':') this.fail('invalid')
      this.pos += 1
      this.skipWhitespace()
      const value = this.parseValue(depth + 1)
      entries.push({ key: key.value, keyRaw: key.raw, value })
      this.skipWhitespace()
      const next = this.text[this.pos]
      if (next === '}') {
        this.pos += 1
        return { type: 'object', entries }
      }
      if (next !== ',') this.fail('invalid')
      this.pos += 1
      this.skipWhitespace()
    }
    return this.fail('invalid')
  }

  parseArray(depth) {
    const items = []
    this.pos += 1
    this.skipWhitespace()
    if (this.text[this.pos] === ']') {
      this.pos += 1
      return { type: 'array', items }
    }
    while (this.pos < this.length) {
      items.push(this.parseValue(depth + 1))
      this.skipWhitespace()
      const next = this.text[this.pos]
      if (next === ']') {
        this.pos += 1
        return { type: 'array', items }
      }
      if (next !== ',') this.fail('invalid')
      this.pos += 1
      this.skipWhitespace()
    }
    return this.fail('invalid')
  }

  parseString() {
    const start = this.pos
    if (this.text.charCodeAt(this.pos) !== 0x22) this.fail('invalid')
    this.pos += 1
    let escaped = false
    while (this.pos < this.length) {
      const code = this.text.charCodeAt(this.pos)
      if (code === 0x22) {
        this.pos += 1
        const raw = this.text.slice(start, this.pos)
        if (!escaped) return { value: raw.slice(1, -1), raw }
        try {
          return { value: JSON.parse(raw), raw }
        } catch {
          return this.fail('invalid')
        }
      }
      if (code === 0x5c) {
        escaped = true
        this.pos += 2
        continue
      }
      if (code < 0x20) return this.fail('invalid')
      this.pos += 1
    }
    return this.fail('invalid')
  }

  parseNumber() {
    NUMBER_PATTERN.lastIndex = this.pos
    const match = NUMBER_PATTERN.exec(this.text)
    if (match === null) return this.fail('invalid')
    this.pos += match[0].length
    return { type: 'number', raw: match[0] }
  }

  fail(reason) {
    throw new ParseFailure(reason)
  }
}

function parseJsonAst(text, limits) {
  if (typeof text !== 'string') return { ok: false, reason: 'not-text' }
  const resolved = limits === undefined ? DEFAULT_LIMITS : { ...DEFAULT_LIMITS, ...limits }
  if (text.length > resolved.maxChars) return { ok: false, reason: 'too-large' }
  try {
    return new JsonParser(text, resolved).parse()
  } catch (error) {
    if (error instanceof ParseFailure) return { ok: false, reason: error.reason }
    throw error
  }
}

module.exports = { DEFAULT_LIMITS, UNLIMITED_LIMITS, parseJsonAst }
