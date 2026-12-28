'use strict'

const React = require('react')
const { buildCallModel } = require('./io-model.cjs')
const { clipText, LIMITS, nextLimit } = require('./view-model.cjs')
const targetNames = require('./targets.cjs')
const dictionaries = require('./locale-data.cjs')
const cssText = require('./client.css.cjs')

const NS = 'dsh-toolview-fmt'
const h = React.createElement

function Chevron() {
  return h('svg', {
    className: 'dsh-toolview-fmt-chevron',
    viewBox: '0 0 12 12',
    'aria-hidden': 'true',
    focusable: 'false',
  }, h('path', {
    d: 'M4 2.5 7.5 6 4 9.5',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.5',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  }))
}

function Notice({ children }) {
  return h('div', { className: 'dsh-toolview-fmt-notice' }, children)
}

function PreBlock({ text, t }) {
  const preview = clipText(text, LIMITS.rawPreviewChars)
  return h('div', { className: 'dsh-toolview-fmt-pre-block' },
    h('pre', { className: 'dsh-toolview-fmt-pre' }, preview.text),
    preview.clipped
      ? h('div', { className: 'dsh-toolview-fmt-limit', role: 'status' },
        t('previewLimited', { limit: LIMITS.rawPreviewChars, total: preview.total }))
      : null)
}

function StringValue({ value, t }) {
  const [limit, setLimit] = React.useState(LIMITS.initialStringChars)
  if (value.length === 0) return h(Notice, null, t('emptyString'))
  const next = nextLimit(limit, value.length)
  const clipped = limit < value.length
  return h('div', { className: 'dsh-toolview-fmt-string' },
    h('span', { className: 'dsh-toolview-fmt-string-text' }, value.slice(0, limit)),
    clipped ? '...' : null,
    clipped
      ? h('button', {
        type: 'button',
        className: 'dsh-toolview-fmt-more',
        onClick: () => setLimit(next),
      }, t('showMore', { count: next - limit }))
      : null)
}

function JsonCollection({ node, t, root }) {
  const [open, setOpen] = React.useState(root === true)
  const [limit, setLimit] = React.useState(LIMITS.initialItems)
  const fields = node.type === 'object'
  const items = fields ? node.entries : node.items
  const total = items.length
  if (total === 0) {
    return h(Notice, null, t(fields ? 'emptyObject' : 'emptyArray'))
  }
  const countKey = fields
    ? (total === 1 ? 'oneField' : 'fieldCount')
    : (total === 1 ? 'oneItem' : 'itemCount')
  const next = nextLimit(limit, total)
  const rows = items.slice(0, limit).map((item, index) => {
    if (fields) {
      return h('div', { className: 'dsh-toolview-fmt-field', key: `${index}:${item.key}` },
        h('div', { className: 'dsh-toolview-fmt-key' }, item.key === '' ? t('emptyKey') : item.key),
        h('div', { className: 'dsh-toolview-fmt-value' }, h(JsonValue, { node: item.value, t })))
    }
    return h('div', { className: 'dsh-toolview-fmt-array-row', key: index },
      h('span', { className: 'dsh-toolview-fmt-index' }, index + 1),
      h('div', { className: 'dsh-toolview-fmt-value' }, h(JsonValue, { node: item, t })))
  })
  return h('div', { className: 'dsh-toolview-fmt-collection' },
    h('button', {
      type: 'button',
      className: 'dsh-toolview-fmt-toggle',
      'aria-expanded': open,
      onClick: () => setOpen(!open),
    },
    h(Chevron),
    h('span', { className: 'dsh-toolview-fmt-collection-kind' }, t(fields ? 'object' : 'array')),
    h('span', { className: 'dsh-toolview-fmt-collection-count' }, t(countKey, { count: total }))),
    open
      ? h('div', { className: 'dsh-toolview-fmt-children' },
        rows,
        limit < total
          ? h('button', {
            type: 'button',
            className: 'dsh-toolview-fmt-more',
            onClick: () => setLimit(next),
          }, t('showMore', { count: next - limit }))
          : null)
      : null)
}

function JsonValue({ node, t, root }) {
  if (node.type === 'object' || node.type === 'array') {
    return h(JsonCollection, { node, t, root })
  }
  if (node.type === 'string') return h(StringValue, { value: node.value, t })
  if (node.type === 'number') {
    return h('span', { className: 'dsh-toolview-fmt-scalar', 'data-kind': 'number' }, node.raw)
  }
  if (node.type === 'boolean') {
    return h('span', { className: 'dsh-toolview-fmt-scalar', 'data-kind': 'boolean' }, String(node.value))
  }
  return h('span', { className: 'dsh-toolview-fmt-scalar', 'data-kind': 'null' }, 'null')
}

function availableNotice(availability, t, pendingKey, unavailableKey, emptyKey) {
  if (availability === 'pending') return h(Notice, null, t(pendingKey))
  if (availability === 'unavailable') return h(Notice, null, t(unavailableKey))
  return h(Notice, null, t(emptyKey))
}

function InputContent({ input, mode, t }) {
  if (input.availability !== 'recorded') {
    return availableNotice(input.availability, t, 'inputPending', 'inputUnavailable', 'inputEmpty')
  }
  if (input.kind === 'empty') return h(Notice, null, t('inputEmpty'))
  if (mode === 'raw' || input.kind === 'text') return h(PreBlock, { text: input.raw, t })
  return h('div', { className: 'dsh-toolview-fmt-json' }, h(JsonValue, { node: input.json.root, t, root: true }))
}

function OutputContent({ output, mode, t }) {
  if (output.availability !== 'recorded') {
    return availableNotice(output.availability, t, 'outputPending', 'outputUnavailable', 'outputEmpty')
  }
  return h('div', { className: 'dsh-toolview-fmt-stack' }, output.blocks.map((item, index) => {
    if (item.kind === 'other') {
      return h(Notice, { key: index }, t('nonTextContent', { type: item.contentType }))
    }
    if (item.kind === 'empty') return h(Notice, { key: index }, t('emptyText'))
    if (mode === 'raw' || item.kind === 'text') return h(PreBlock, { key: index, text: item.raw, t })
    return h('div', { className: 'dsh-toolview-fmt-json', key: index },
      h(JsonValue, { node: item.json.root, t, root: true }))
  }))
}

function Section({ title, copyLabel, canCopy, onCopy, children }) {
  return h('section', { className: 'dsh-toolview-fmt-section' },
    h('div', { className: 'dsh-toolview-fmt-section-head' },
      h('h4', { className: 'dsh-toolview-fmt-section-title' }, title),
      canCopy
        ? h('button', { type: 'button', className: 'dsh-toolview-fmt-copy', onClick: onCopy }, copyLabel)
        : null),
    h('div', { className: 'dsh-toolview-fmt-section-body' }, children))
}

function ToolView(props) {
  const t = props.t
  const { expanded, toggle } = props.useDisclosure()
  const [mode, setMode] = React.useState('readable')
  const [copyStatus, setCopyStatus] = React.useState('')
  const model = React.useMemo(
    () => buildCallModel({ phase: props.phase, block: props.block }),
    [props.phase, props.block])
  const expandable = props.phase !== 'preparing'
  const open = expanded && expandable
  const bodyId = `dsh-toolview-fmt-body-${props.callId}`
  const status = t(model.state)
  const errorText = model.error === null
    ? ''
    : [model.error.reason, model.error.code, model.error.name].filter(Boolean).join(' | ')
  const canCopyInput = model.input.availability === 'recorded' && model.input.raw !== ''
  const canCopyOutput = model.output.availability === 'recorded' && model.output.copyText !== ''

  async function copy(text) {
    try {
      await globalThis.navigator.clipboard.writeText(text)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('failed')
    }
  }

  const triggerContent = [
    expandable ? h(Chevron, { key: 'chevron' }) : null,
    h('span', { className: 'dsh-toolview-fmt-kicker', key: 'kicker' }, t('toolCall')),
    h('span', { className: 'dsh-toolview-fmt-name', key: 'name' }, props.toolName),
    h('span', { className: 'dsh-toolview-fmt-status', key: 'status' },
      h('span', { className: 'dsh-toolview-fmt-dot', 'aria-hidden': 'true' }),
      status),
  ]
  const trigger = expandable
    ? h('button', {
      type: 'button',
      className: 'dsh-toolview-fmt-trigger',
      'aria-expanded': open,
      'aria-controls': bodyId,
      onClick: toggle,
    }, triggerContent)
    : h('div', { className: 'dsh-toolview-fmt-trigger dsh-toolview-fmt-trigger-static' }, triggerContent)
  const modeButton = (value, label) => h('button', {
    type: 'button',
    className: 'dsh-toolview-fmt-mode',
    'aria-pressed': mode === value,
    onClick: () => setMode(value),
  }, label)
  const copyText = copyStatus === 'copied' ? t('copied') : copyStatus === 'failed' ? t('copyFailed') : ''
  const body = open
    ? h('div', { className: 'dsh-toolview-fmt-body', id: bodyId },
      h('div', { className: 'dsh-toolview-fmt-toolbar' },
        h('div', { className: 'dsh-toolview-fmt-modes', role: 'group', 'aria-label': t('viewModes') },
          modeButton('readable', t('readableView')),
          modeButton('raw', t('rawView'))),
        h('span', { className: 'dsh-toolview-fmt-copy-status', role: 'status', 'aria-live': 'polite' }, copyText)),
      model.error === null
        ? null
        : h('div', { className: 'dsh-toolview-fmt-error', role: 'alert' },
          h('span', { className: 'dsh-toolview-fmt-error-label' }, `${t('errorLabel')}: `),
          errorText),
      h(Section, {
        title: t('input'),
        copyLabel: t('copyInput'),
        canCopy: canCopyInput,
        onCopy: () => { void copy(model.input.raw) },
      }, h(InputContent, { input: model.input, mode, t })),
      h(Section, {
        title: t('output'),
        copyLabel: t('copyOutput'),
        canCopy: canCopyOutput,
        onCopy: () => { void copy(model.output.copyText) },
      }, h(OutputContent, { output: model.output, mode, t })))
    : null

  return h('section', { className: 'dsh-toolview-fmt-card', 'data-state': model.state },
    h('div', { className: 'dsh-toolview-fmt-header' },
      trigger,
      props.inspect === undefined
        ? null
        : h('button', { type: 'button', className: 'dsh-toolview-fmt-inspect', onClick: props.inspect }, t('inspect'))),
    body)
}

function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, dictionaries), `${NS}: dictionaries`)
  ctx.effect(() => {
    const style = document.createElement('style')
    style.setAttribute('data-dsh-toolview-fmt', '')
    style.textContent = cssText
    document.head.appendChild(style)
    return () => { style.remove() }
  }, `${NS}: styles`)
  for (const key of targetNames) {
    ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
      name: 'tool.call.toolview',
      key,
      priority: -10,
      locale: NS,
    }, ToolView))
  }
}

module.exports = { inject: ['slots', 'locale'], apply }
