'use strict'

const { formatYamlText } = require('./yaml-format.cjs')

function phaseOf(block) {
  return block !== null && typeof block === 'object' && 'kind' in block ? 'result' : block.phase
}

function stateOf(phase, block) {
  if (phase === 'preparing') return 'preparing'
  if (phase === 'start') return 'running'
  const stopped = block.error?.code === 'interrupted'
    || (block.meta !== null && typeof block.meta === 'object'
      && !Array.isArray(block.meta) && block.meta.stopped === true)
  if (stopped) return 'stopped'
  return block.isError === true ? 'failed' : 'completed'
}

function nameOf(block, phase) {
  if (phase === 'result') return block.call?.name || block.name || ''
  return block.name || ''
}

function inputRaw(phase, block) {
  if (phase === 'preparing') return { availability: 'pending', raw: null }
  if (phase === 'start') {
    return { availability: 'recorded', raw: typeof block.argsRaw === 'string' ? block.argsRaw : '' }
  }
  if (block.call === null || typeof block.call !== 'object') {
    return { availability: 'unavailable', raw: null }
  }
  return { availability: 'recorded', raw: typeof block.call.argsRaw === 'string' ? block.call.argsRaw : '' }
}

function outputRaw(phase, block) {
  if (phase !== 'result') return { availability: 'pending', blocks: [] }
  if (!Array.isArray(block.content)) return { availability: 'unavailable', blocks: [] }
  if (block.content.length === 0) return { availability: 'empty', blocks: [] }
  const blocks = block.content.map(item => {
    if (item !== null && typeof item === 'object' && item.type === 'text' && typeof item.text === 'string') {
      return { kind: 'text', raw: item.text }
    }
    const contentType = item !== null && typeof item === 'object' && typeof item.type === 'string'
      ? item.type
      : 'unknown'
    return { kind: 'other', contentType }
  })
  return { availability: 'recorded', blocks }
}

function collectToolCalls(snapshot) {
  if (snapshot === null || typeof snapshot !== 'object'
    || snapshot.nodes === null || typeof snapshot.nodes !== 'object'
    || !Array.isArray(snapshot.order)) return []

  const calls = []
  const seen = new Set()
  function append(block, depth) {
    if (block === null || typeof block !== 'object') return
    if (typeof block.callId === 'string' && block.callId !== '') {
      if (seen.has(block.callId)) return
      seen.add(block.callId)
    }
    const phase = phaseOf(block)
    calls.push({
      callId: block.callId,
      name: nameOf(block, phase),
      depth,
      state: stateOf(phase, block),
      source: block,
    })
    if (Array.isArray(block.subCalls)) {
      for (const child of block.subCalls) append(child, depth + 1)
    }
  }
  for (const key of snapshot.order) {
    const node = snapshot.nodes.get(key)
    if (node?.kind !== 'tool-call') continue
    append(node.data?.root, 0)
  }
  return calls
}

function readCallRaw(block) {
  const phase = phaseOf(block)
  const input = inputRaw(phase, block)
  const output = outputRaw(phase, block)
  const otherTypes = []
  const texts = []
  let outputText = null
  if (output.availability === 'recorded') {
    for (const item of output.blocks) {
      if (item.kind === 'other') otherTypes.push(item.contentType)
      else texts.push(item.raw)
    }
    outputText = texts.join('\n\n')
  }
  return {
    input: {
      availability: input.availability,
      raw: input.raw,
    },
    output: {
      availability: output.availability,
      texts,
      text: outputText,
      otherTypes,
    },
  }
}

function convertSelectedCall(block) {
  const raw = readCallRaw(block)
  return {
    input: {
      availability: raw.input.availability,
      text: raw.input.availability === 'recorded' ? formatYamlText(raw.input.raw) : null,
    },
    output: {
      availability: raw.output.availability,
      text: raw.output.availability === 'recorded'
        ? raw.output.texts.map(text => formatYamlText(text)).join('\n\n')
        : null,
      otherTypes: raw.output.otherTypes,
    },
  }
}

function callState(block) {
  return stateOf(phaseOf(block), block)
}

module.exports = { callState, collectToolCalls, convertSelectedCall, readCallRaw }
