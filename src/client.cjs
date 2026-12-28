'use strict'

const React = require('react')
const { collectToolCalls, convertSelectedCall } = require('./viewer-model.cjs')
const dictionaries = require('./locale-data.cjs')
const cssText = require('./client.css.cjs')

const NS = 'dsh-toolview-fmt'
const TAB_ID = 'dsh-toolview-fmt'
const h = React.createElement

function unavailableText(kind, availability, t) {
  if (kind === 'input') return t(availability === 'pending' ? 'inputPending' : 'inputUnavailable')
  if (availability === 'pending') return t('outputPending')
  if (availability === 'unavailable') return t('outputUnavailable')
  return t('outputEmpty')
}

function InputValue({ input, t }) {
  if (input.availability !== 'recorded') {
    return h('p', { className: 'dsh-toolview-fmt-notice' }, unavailableText('input', input.availability, t))
  }
  return h('pre', { className: 'dsh-toolview-fmt-text', 'aria-label': t('input') }, input.text)
}

function OutputValue({ output, t }) {
  if (output.availability !== 'recorded') {
    return h('p', { className: 'dsh-toolview-fmt-notice' }, unavailableText('output', output.availability, t))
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

function ToolYamlPanel({ useChat, t }) {
  const snapshot = useChat(value => value)
  const calls = React.useMemo(() => collectToolCalls(snapshot), [snapshot])
  const [selectedId, setSelectedId] = React.useState(null)
  const selected = selectedId === null ? null : calls.find(call => call.callId === selectedId) ?? null
  const selectedSource = selected?.source ?? null
  const view = React.useMemo(
    () => selectedSource === null ? null : convertSelectedCall(selectedSource),
    [selectedSource])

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
  const picker = h('label', { className: 'dsh-toolview-fmt-picker' },
    h('span', { className: 'dsh-toolview-fmt-picker-label' }, t('toolCall')),
    h('select', {
      className: 'dsh-toolview-fmt-select',
      value: selected?.callId ?? '',
      onChange: event => setSelectedId(event.target.value === '' ? null : event.target.value),
    },
    h('option', { value: '' }, t('selectCall')),
    options))

  if (view === null) {
    return h('div', { className: 'dsh-toolview-fmt-panel' }, picker,
      h('p', { className: 'dsh-toolview-fmt-notice' }, t('selectHint')))
  }

  return h('div', { className: 'dsh-toolview-fmt-panel' },
    picker,
    h('section', { className: 'dsh-toolview-fmt-section' },
      h('h3', { className: 'dsh-toolview-fmt-section-title' }, t('input')),
      h(InputValue, { input: view.input, t })),
    h('section', { className: 'dsh-toolview-fmt-section' },
      h('h3', { className: 'dsh-toolview-fmt-section-title' }, t('output')),
      h(OutputValue, { output: view.output, t })))
}

function tabDefinition(t) {
  return {
    id: TAB_ID,
    kind: TAB_ID,
    priority: 'extension',
    title: () => t('tabTitle'),
    guide: [{
      id: 'tool-yaml',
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
    }, ToolYamlPanel)), `${NS}: tab body`)
  ctx.effect(() => {
    const style = document.createElement('style')
    style.setAttribute('data-dsh-toolview-fmt', '')
    style.textContent = cssText
    document.head.appendChild(style)
    return () => { style.remove() }
  }, `${NS}: styles`)
}

module.exports = { inject: ['slots', 'locale', 'sidebarRightTabs'], apply }
