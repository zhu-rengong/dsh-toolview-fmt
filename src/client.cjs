'use strict'

const React = require('react')
const { createPreviewStore } = require('./preview-store.cjs')
const { callState, collectToolCalls, convertSelectedCall, readCallRaw } = require('./viewer-model.cjs')
const dictionaries = require('./locale-data.cjs')
const cssText = require('./client.css.cjs')

const NS = 'dsh-toolview-fmt'
const h = React.createElement
const previewStore = createPreviewStore(convertSelectedCall)

function unavailableText(kind, availability, t) {
  if (kind === 'input') return t(availability === 'pending' ? 'inputPending' : 'inputUnavailable')
  if (availability === 'pending') return t('outputPending')
  if (availability === 'unavailable') return t('outputUnavailable')
  return t('outputEmpty')
}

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

function InputValue({ input, t }) {
  if (input.availability !== 'recorded') {
    return h('p', { className: 'dsh-toolview-fmt-notice' }, unavailableText('input', input.availability, t))
  }
  return h('pre', { className: 'dsh-toolview-fmt-raw', 'aria-label': t('input') }, input.text)
}

function OutputValue({ output, t }) {
  if (output.availability !== 'recorded') {
    return h('p', { className: 'dsh-toolview-fmt-notice' }, unavailableText('output', output.availability, t))
  }
  const parts = []
  if (output.text !== '') {
    parts.push(h('pre', {
      key: 'text',
      className: 'dsh-toolview-fmt-raw',
      'aria-label': t('output'),
    }, output.text))
  }
  for (const [index, type] of output.otherTypes.entries()) {
    parts.push(h('p', { key: `non-text:${index}`, className: 'dsh-toolview-fmt-notice' },
      t('nonTextContent', { type })))
  }
  if (parts.length === 0) {
    return h('p', { className: 'dsh-toolview-fmt-notice' }, t('outputEmpty'))
  }
  return parts
}

function inlineDisplay(raw) {
  return {
    input: { availability: raw.input.availability, text: raw.input.raw },
    output: {
      availability: raw.output.availability,
      text: raw.output.text,
      otherTypes: raw.output.otherTypes,
    },
  }
}

function ToolCard(props) {
  const t = props.t
  const { expanded, toggle } = props.useDisclosure()
  const raw = React.useMemo(() => inlineDisplay(readCallRaw(props.block)), [props.block])
  const state = callState(props.block)
  const expandable = props.phase !== 'preparing'
  const open = expanded && expandable
  const bodyId = `dsh-toolview-fmt-body-${props.callId}`
  const triggerContent = [
    expandable ? h(Chevron, { key: 'chevron' }) : null,
    h('span', { className: 'dsh-toolview-fmt-kicker', key: 'kicker' }, t('toolCall')),
    h('span', { className: 'dsh-toolview-fmt-name', key: 'name' }, props.toolName),
    h('span', { className: 'dsh-toolview-fmt-status', key: 'status' },
      h('span', { className: 'dsh-toolview-fmt-dot', 'aria-hidden': 'true' }),
      t(state)),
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

  function openPreview() {
    previewStore.open({ callId: props.callId, toolName: props.toolName, block: props.block })
  }

  const body = open
    ? h('div', { className: 'dsh-toolview-fmt-body', id: bodyId },
      h('section', { className: 'dsh-toolview-fmt-section' },
        h('h4', { className: 'dsh-toolview-fmt-section-title' }, t('input')),
        h(InputValue, { input: raw.input, t })),
      h('section', { className: 'dsh-toolview-fmt-section' },
        h('h4', { className: 'dsh-toolview-fmt-section-title' }, t('output')),
        h(OutputValue, { output: raw.output, t })))
    : null

  return h('section', { className: 'dsh-toolview-fmt-card', 'data-state': state },
    h('div', { className: 'dsh-toolview-fmt-header' },
      trigger,
      h('button', {
        type: 'button',
        className: 'dsh-toolview-fmt-yaml-button',
        title: t('viewYamlTitle'),
        'aria-label': t('viewYamlFor', { name: props.toolName }),
        onClick: openPreview,
      }, t('viewYaml')),
      props.inspect === undefined
        ? null
        : h('button', {
          type: 'button',
          className: 'dsh-toolview-fmt-inspect',
          onClick: props.inspect,
        }, t('inspect'))),
    body)
}

function createNameObserver(discover) {
  return function ToolNameObserver({ useChat }) {
    const snapshot = useChat(value => value)
    React.useEffect(() => {
      const seen = new Set()
      for (const call of collectToolCalls(snapshot)) {
        if (call.name === '' || seen.has(call.name)) continue
        seen.add(call.name)
        discover(call.name)
      }
    }, [snapshot])
    return null
  }
}

function PreviewOverlay({ t }) {
  const preview = React.useSyncExternalStore(previewStore.subscribe, previewStore.getSnapshot)
  const closeButton = React.useRef(null)
  const open = preview !== null
  React.useEffect(() => {
    if (!open) return undefined
    const previous = document.activeElement
    const onKeyDown = event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      previewStore.close()
    }
    document.addEventListener('keydown', onKeyDown)
    if (closeButton.current !== null) closeButton.current.focus()
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (previous !== null && typeof previous.focus === 'function') previous.focus()
    }
  }, [open])

  if (preview === null) return null
  const toolName = preview.toolName === '' ? t('unnamedTool') : preview.toolName
  let content
  if (preview.status === 'loading') {
    content = h('p', { className: 'dsh-toolview-fmt-notice' }, t('converting'))
  } else if (preview.status === 'error') {
    content = h('p', { className: 'dsh-toolview-fmt-notice' }, t('previewError'))
  } else {
    content = [
      h('section', { className: 'dsh-toolview-fmt-section', key: 'input' },
        h('h4', { className: 'dsh-toolview-fmt-section-title' }, t('input')),
        h(InputValue, { input: preview.result.input, t })),
      h('section', { className: 'dsh-toolview-fmt-section', key: 'output' },
        h('h4', { className: 'dsh-toolview-fmt-section-title' }, t('output')),
        h(OutputValue, { output: preview.result.output, t })),
    ]
  }

  return h('div', {
    className: 'dsh-toolview-fmt-overlay',
    onMouseDown: event => {
      if (event.target === event.currentTarget) previewStore.close()
    },
  }, h('section', {
    className: 'dsh-toolview-fmt-dialog',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-labelledby': 'dsh-toolview-fmt-preview-title',
  },
  h('header', { className: 'dsh-toolview-fmt-dialog-head' },
    h('h2', { id: 'dsh-toolview-fmt-preview-title', className: 'dsh-toolview-fmt-dialog-title' },
      t('yamlPreview')),
    h('span', { className: 'dsh-toolview-fmt-dialog-tool' }, toolName),
    h('button', {
      type: 'button',
      ref: closeButton,
      className: 'dsh-toolview-fmt-close',
      onClick: () => previewStore.close(),
    }, t('close'))),
  h('div', { className: 'dsh-toolview-fmt-dialog-body' }, content)))
}

function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, dictionaries), `${NS}: dictionaries`)
  ctx.effect(() => () => previewStore.close(), `${NS}: preview state`)

  const registered = new Map()
  const discover = name => {
    if (registered.has(name)) return
    const dispose = ctx.slots.inject('tool.call.toolview', () =>
      ctx.slots.register({
        name: 'tool.call.toolview',
        key: name,
        priority: 100,
        locale: NS,
      }, ToolCard))
    registered.set(name, dispose)
  }
  ctx.effect(() => () => {
    for (const dispose of registered.values()) {
      if (typeof dispose === 'function') dispose()
    }
    registered.clear()
  }, `${NS}: discovered tool views`)

  const Observer = createNameObserver(discover)
  ctx.effect(() => ctx.slots.inject('conversation.composer.dock', () =>
    ctx.slots.register({
      name: 'conversation.composer.dock',
      id: 'dsh-toolview-fmt-discovery',
      order: 1000,
    }, Observer)), `${NS}: tool discovery`)
  ctx.effect(() => ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register({
      name: 'shell.overlay',
      id: 'dsh-toolview-fmt-preview',
      order: 1000,
      locale: NS,
    }, PreviewOverlay)), `${NS}: preview overlay`)
  ctx.effect(() => {
    const style = document.createElement('style')
    style.setAttribute('data-dsh-toolview-fmt', '')
    style.textContent = cssText
    document.head.appendChild(style)
    return () => { style.remove() }
  }, `${NS}: styles`)
}

module.exports = { inject: ['slots', 'locale'], apply }
