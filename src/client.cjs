'use strict'

const React = require('react')
const { collectToolCalls } = require('./viewer-model.cjs')
const dictionaries = require('./locale-data.cjs')
const cssText = require('./client.css.cjs')

const NS = 'dsh-toolview-fmt'
const TAB_ID = 'dsh-toolview-fmt'
const h = React.createElement

function statusMessage(kind, availability, t) {
  if (availability === 'pending') return t(kind === 'input' ? 'inputPending' : 'outputPending')
  if (availability === 'unavailable') return t(kind === 'input' ? 'inputUnavailable' : 'outputUnavailable')
  return t(kind === 'input' ? 'inputEmpty' : 'outputEmpty')
}

function InputValue({ input, t }) {
  if (input.availability !== 'recorded') {
    return h('p', { className: 'dsh-toolview-fmt-notice' }, statusMessage('input', input.availability, t))
  }
  return h('pre', { className: 'dsh-toolview-fmt-text', 'aria-label': t('input') }, input.text)
}

function OutputValue({ output, t }) {
  if (output.availability !== 'recorded') {
    return h('p', { className: 'dsh-toolview-fmt-notice' }, statusMessage('output', output.availability, t))
  }
  const parts = []
  if (output.text !== '') {
    parts.push(h('pre', {
      key: 'text',
      className: 'dsh-toolview-fmt-text',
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

function ToolJsonPanel({ useChat, t }) {
  const snapshot = useChat(value => value)
  const calls = React.useMemo(() => collectToolCalls(snapshot), [snapshot])
  const [selectedId, setSelectedId] = React.useState(null)
  const selected = calls.find(call => call.callId === selectedId) ?? calls[calls.length - 1] ?? null

  if (calls.length === 0) {
    return h('div', { className: 'dsh-toolview-fmt-panel' },
      h('p', { className: 'dsh-toolview-fmt-notice' }, t('noToolCalls')))
  }

  const options = calls.map((call, index) => {
    const indent = call.depth > 0 ? `${'  '.repeat(call.depth)}- ` : ''
    const name = call.name === '' ? t('unnamedTool') : call.name
    return h('option', { key: `${call.callId}:${index}`, value: call.callId },
      `${indent}${index + 1}. ${name} [${t(call.state)}]`)
  })

  return h('div', { className: 'dsh-toolview-fmt-panel' },
    h('label', { className: 'dsh-toolview-fmt-picker' },
      h('span', { className: 'dsh-toolview-fmt-picker-label' }, t('toolCall')),
      h('select', {
        className: 'dsh-toolview-fmt-select',
        value: selected?.callId ?? '',
        onChange: event => setSelectedId(event.target.value),
      }, options)),
    h('section', { className: 'dsh-toolview-fmt-section' },
      h('h3', { className: 'dsh-toolview-fmt-section-title' }, t('input')),
      h(InputValue, { input: selected.input, t })),
    h('section', { className: 'dsh-toolview-fmt-section' },
      h('h3', { className: 'dsh-toolview-fmt-section-title' }, t('output')),
      h(OutputValue, { output: selected.output, t })))
}

function tabDefinition(t) {
  return {
    id: TAB_ID,
    kind: TAB_ID,
    priority: 'extension',
    title: () => t('tabTitle'),
    guide: [{
      id: 'tool-json',
      order: 80,
      title: () => t('tabTitle'),
      description: () => t('guideDescription'),
    }],
  }
}

function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, dictionaries), `${NS}: dictionaries`)
  const t = ctx.locale.bind(NS)
  ctx.effect(() => ctx.sidebarRightTabs.register(tabDefinition(t)), `${NS}: tab type`)
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () =>
    ctx.slots.register({
      name: 'sidebar.right.pane.tab',
      key: TAB_ID,
      locale: NS,
    }, ToolJsonPanel)), `${NS}: tab body`)
  ctx.effect(() => {
    const style = document.createElement('style')
    style.setAttribute('data-dsh-toolview-fmt', '')
    style.textContent = cssText
    document.head.appendChild(style)
    return () => { style.remove() }
  }, `${NS}: styles`)
}

module.exports = { inject: ['slots', 'locale', 'sidebarRightTabs'], apply }
