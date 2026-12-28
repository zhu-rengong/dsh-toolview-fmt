'use strict'

const { buildCallModel } = require('./io-model.cjs')
const { formatJsonAst } = require('./json-format.cjs')

function phaseOf(block) {
  return block !== null && typeof block === 'object' && 'kind' in block ? 'result' : block.phase
}

function nameOf(block, phase) {
  if (phase === 'result') return block.call?.name || block.name || ''
  return block.name || ''
}

function formattedText(entry) {
  if (entry.kind === 'json') return formatJsonAst(entry.json.root)
  return entry.raw
}

function toViewerCall(block, depth) {
  const phase = phaseOf(block)
  const model = buildCallModel({ phase, block })
  const otherTypes = []
  let outputText = null
  if (model.output.availability === 'recorded') {
    const parts = []
    for (const item of model.output.blocks) {
      if (item.kind === 'other') otherTypes.push(item.contentType)
      else parts.push(formattedText(item))
    }
    outputText = parts.join('\n\n')
  }
  return {
    callId: block.callId,
    name: nameOf(block, phase),
    depth,
    state: model.state,
    input: {
      availability: model.input.availability,
      text: model.input.availability === 'recorded' ? formattedText(model.input) : null,
    },
    output: {
      availability: model.output.availability,
      text: outputText,
      otherTypes,
    },
  }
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
    calls.push(toViewerCall(block, depth))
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

module.exports = { collectToolCalls }
