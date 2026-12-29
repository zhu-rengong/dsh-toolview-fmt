'use strict'

const React = require('react')
const { createChoiceSwitch } = require('./choice-switch.cjs')
const { createPreviewStore } = require('./preview-store.cjs')
const { analyzeCall, callSummary, prettyJson, variantFor } = require('./card-model.cjs')
const { tokenizeJson, tokenizeYaml } = require('./highlight.cjs')
const { FORMAT_SETTINGS_NAMESPACE } = require('./format-order.cjs')
const { createSettingsPage } = require('./settings-page.cjs')
const { createSettingsController } = require('./settings-controller.cjs')
const { callState, collectToolCalls, readCallRaw } = require('./viewer-model.cjs')
const { formatYamlText } = require('./yaml-format.cjs')
const dictionaries = require('./locale-data.cjs')
const cssText = require('./client.css.cjs')

const NS = 'dsh-toolview-fmt'
const h = React.createElement
const previewStore = createPreviewStore(request =>
  request.format === 'yaml' ? request.text : formatYamlText(request.text))
const ChoiceSwitch = createChoiceSwitch(React)
const SettingsPage = createSettingsPage(React)

function paths(items) {
  return items.map((item, index) => h('path', { ...item, key: index }))
}

function SvgIcon({ viewBox = '0 0 16 16', children }) {
  return h('svg', {
    viewBox,
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1,
    'aria-hidden': 'true',
    focusable: 'false',
  }, children)
}

function ChevronDown() {
  return h(SvgIcon, { viewBox: '1 1 14 14' }, paths([{
    d: 'M4 6L7.29289 9.29289C7.68342 9.68342 8.31658 9.68342 8.70711 9.29289L12 6',
    stroke: 'currentColor',
  }]))
}

function ChevronUp() {
  return h(SvgIcon, { viewBox: '1 1 14 14' }, paths([{
    d: 'M12 10L8.70711 6.70711C8.31658 6.31658 7.68342 6.31658 7.29289 6.70711L4 10',
    stroke: 'currentColor',
  }]))
}

function SparkleIcon() {
  return h(SvgIcon, null, paths([
    { d: 'M5.875 3C5.875 6.33333 7.54167 8 10.875 8C7.54167 8 5.875 9.66667 5.875 13C5.875 9.66667 4.20833 8 0.875 8C4.20833 8 5.875 6.33333 5.875 3Z', stroke: 'currentColor' },
    { d: 'M12.375 1.55823C12.375 3.39156 13.2917 4.30823 15.125 4.30823C13.2917 4.30823 12.375 5.22489 12.375 7.05823C12.375 5.22489 11.4583 4.30823 9.625 4.30823C11.4583 4.30823 12.375 3.39156 12.375 1.55823Z', stroke: 'currentColor' },
    { d: 'M12.375 10.4418C12.375 11.7751 13.0417 12.4418 14.375 12.4418C13.0417 12.4418 12.375 13.1084 12.375 14.4418C12.375 13.1084 11.7083 12.4418 10.375 12.4418C11.7083 12.4418 12.375 11.7751 12.375 10.4418Z', stroke: 'currentColor' },
  ]))
}

function ApiIcon() {
  return h(SvgIcon, null, paths([
    { d: 'M2 3L7 8L2 13', stroke: 'currentColor' },
    { d: 'M9 13H14', stroke: 'currentColor' },
  ]))
}

function BrowseIcon() {
  return h(SvgIcon, null, paths([
    { d: 'M4.9375 5.90295H11.0625', stroke: 'currentColor' },
    { d: 'M4.9375 9.02991H8.27841', stroke: 'currentColor' },
    { d: 'M12.5 1.32617C13.3039 1.32617 14 1.95171 14 2.77637V13.2246C13.9996 14.0489 13.3036 14.6738 12.5 14.6738H3.5C2.69637 14.6738 2.00042 14.0489 2 13.2246V2.77637C2 1.95171 2.69613 1.32617 3.5 1.32617H12.5ZM3.5 2.32617C3.1993 2.32617 3 2.55186 3 2.77637V13.2246C3.00044 13.4489 3.19963 13.6738 3.5 13.6738H12.5C12.8004 13.6738 12.9996 13.4489 13 13.2246V2.77637C13 2.55186 12.8007 2.32617 12.5 2.32617H3.5Z', fill: 'currentColor', stroke: 'none' },
  ]))
}

function EditIcon() {
  return h(SvgIcon, null, paths([
    { d: 'M8.85596 2.19971H4.19971C3.09514 2.19971 2.19971 3.09514 2.19971 4.19971V11.8003C2.19971 12.9049 3.09514 13.8003 4.19971 13.8003H11.8003C12.9049 13.8003 13.8003 12.9049 13.8003 11.8003V7.89893', stroke: 'currentColor' },
    { d: 'M7.7849 8.23878L13.888 2.13574', stroke: 'currentColor' },
  ]))
}

function SearchIcon() {
  return h(SvgIcon, null, paths([
    { d: 'M6.58727 11.8586C9.55061 11.8586 11.9529 9.45637 11.9529 6.49304C11.9529 3.5297 9.55061 1.12744 6.58727 1.12744C3.62394 1.12744 1.22168 3.5297 1.22168 6.49304C1.22168 9.45637 3.62394 11.8586 6.58727 11.8586Z', stroke: 'currentColor' },
    { d: 'M10.2991 10.3933L14.7783 14.8725', stroke: 'currentColor' },
  ]))
}

function CodeIcon() {
  return h(SvgIcon, null, paths([
    { d: 'M6.27612 1.5L4.52612 14.5', stroke: 'currentColor' },
    { d: 'M11.4739 1.5L9.72388 14.5', stroke: 'currentColor' },
    { d: 'M2.39868 5.5H14.0681', stroke: 'currentColor' },
    { d: 'M1.93188 10.5H13.6013', stroke: 'currentColor' },
  ]))
}

function EyeIcon() {
  return h(SvgIcon, null, [
    h('path', {
      key: 'outline',
      d: 'M1.5 8C3.36 4.41 5.52 2.63 8 2.63C10.48 2.63 12.64 4.41 14.5 8C12.64 11.59 10.48 13.37 8 13.37C5.52 13.37 3.36 11.59 1.5 8Z',
      stroke: 'currentColor',
    }),
    h('circle', {
      key: 'pupil',
      cx: 8,
      cy: 8,
      r: 2.25,
      fill: 'none',
      stroke: 'currentColor',
    }),
  ])
}

function VariantIcon({ variant }) {
  if (variant === 'bash') return h(ApiIcon)
  if (variant === 'read') return h(BrowseIcon)
  if (variant === 'search') return h(SearchIcon)
  if (variant === 'write' || variant === 'edit') return h(EditIcon)
  if (variant === 'code') return h(CodeIcon)
  return h(SparkleIcon)
}

function paneText(pane, mode, cache) {
  if (pane.format !== 'json' || mode === 'raw') return pane.rawText
  if (cache.source !== pane.rawText) {
    cache.source = pane.rawText
    cache.formatted = null
    cache.yaml = null
  }
  if (mode === 'formatted') {
    if (cache.formatted === null) cache.formatted = prettyJson(pane.tree)
    return cache.formatted
  }
  if (cache.yaml === null) cache.yaml = formatYamlText(pane.rawText)
  return cache.yaml
}

function paneOptions(format, t) {
  if (format === 'json') {
    return [
      { value: 'formatted', label: t('modeFormatted') },
      { value: 'raw', label: t('modeRaw') },
      { value: 'yaml', label: t('modeYaml') },
    ]
  }
  if (format === 'yaml') {
    return [
      { value: 'raw', label: t('modeRaw') },
      { value: 'yaml', label: t('modeYaml') },
    ]
  }
  return []
}

function paneLanguage(pane, mode) {
  if (pane.format === 'yaml') return mode === 'yaml' ? 'yaml' : null
  if (pane.format === 'json') return mode === 'yaml' ? 'yaml' : 'json'
  return null
}

function HighlightedText({ text, language }) {
  const tokens = React.useMemo(
    () => language === 'json' ? tokenizeJson(text) : tokenizeYaml(text),
    [language, text])
  return h(React.Fragment, null, tokens.map((token, index) =>
    token.type === 'plain'
      ? token.text
      : h('span', {
        key: index,
        className: `dsh-toolview-fmt-token dsh-toolview-fmt-token-${token.type}`,
      }, token.text)))
}

function IOPane({ direction, pane, mode, onModeChange, toolName, t, failed, cache }) {
  const title = direction === 'input' ? t('input') : t('output')
  const options = paneOptions(pane.format, t)
  const selected = options.some(option => option.value === mode) ? mode : 'yaml'
  const text = paneText(pane, selected, cache)
  const language = paneLanguage(pane, selected)
  return h('div', { className: 'dsh-toolview-fmt-io-section', 'data-pane': direction },
    h('span', { className: 'dsh-toolview-fmt-io-label' }, title),
    h('span', {
      className: 'dsh-toolview-fmt-io-text',
      'data-error': failed || undefined,
    }, language === null ? text : h(HighlightedText, { text, language })),
    pane.format !== null
      ? h('div', { className: 'dsh-toolview-fmt-pane-tools' },
        h(ChoiceSwitch, {
          options,
          value: selected,
          onChange: onModeChange,
          label: `${t('displayMode')}: ${title}`,
        }),
        h('button', {
          type: 'button',
          className: 'dsh-toolview-fmt-preview-action',
          title: t('viewYamlTitle'),
          'aria-label': t(direction === 'input' ? 'openInputYaml' : 'openOutputYaml', { name: toolName }),
          onClick: () => previewStore.open({
            kind: direction,
            toolName,
            text: pane.rawText,
            format: pane.format,
          }),
        }, h(EyeIcon)))
      : null)
}

function ToolCard(props) {
  const t = props.t
  const { expanded, toggle } = props.useDisclosure()
  const raw = React.useMemo(() => readCallRaw(props.block), [props.block])
  const state = callState(props.block)
  const summary = React.useMemo(() => callSummary(props.toolName, props.block), [props.toolName, props.block])
  const expandable = (raw.input.availability === 'recorded' && raw.input.raw !== '')
    || (raw.output.availability === 'recorded' && raw.output.text !== '')
  const open = expanded && expandable
  const [modes, setModes] = React.useState({ input: 'yaml', output: 'yaml' })
  const caches = React.useRef({
    input: { source: null, formatted: null, yaml: null },
    output: { source: null, formatted: null, yaml: null },
  })
  const panes = React.useMemo(
    () => open ? analyzeCall(props.block) : null,
    [open, props.block])
  const running = state === 'running' || state === 'preparing'
  const bodyId = `dsh-toolview-fmt-body-${props.callId}`
  const hasInput = panes !== null && panes.input.rawText !== null
  const hasOutput = panes !== null && panes.output.rawText !== null && panes.output.rawText !== ''
  const hasAction = (hasInput && panes.input.format !== null)
    || (hasOutput && panes.output.format !== null)
  const status = state === 'completed' ? '' : t(state)

  function setMode(direction, mode) {
    setModes(current => current[direction] === mode ? current : { ...current, [direction]: mode })
  }

  const headerContent = [
    h('span', { className: 'dsh-toolview-fmt-leading', key: 'leading' },
      h('span', { className: 'dsh-toolview-fmt-icon-idle' }, h(VariantIcon, { variant: variantFor(props.toolName) })),
      h('span', { className: 'dsh-toolview-fmt-chevron-hover' }, h(ChevronDown)),
      h('span', { className: 'dsh-toolview-fmt-chevron-open' }, h(ChevronUp))),
    h('span', { className: 'dsh-toolview-fmt-text-content', key: 'content' },
      h('span', {
        className: `dsh-toolview-fmt-title${running ? ' dsh-toolview-fmt-shimmer' : ''}`,
      }, t('toolCall')),
      summary === ''
        ? null
        : h(React.Fragment, null,
          h('span', { className: 'dsh-toolview-fmt-separator', 'aria-hidden': 'true' }),
          h('span', {
            className: [
              'dsh-toolview-fmt-summary',
              running ? 'dsh-toolview-fmt-shimmer' : '',
              state === 'failed' ? 'dsh-toolview-fmt-summary-error' : '',
              state === 'stopped' ? 'dsh-toolview-fmt-summary-stopped' : '',
            ].filter(Boolean).join(' '),
          }, summary))),
  ]
  const header = expandable
    ? h('button', {
      type: 'button',
      className: 'dsh-toolview-fmt-trigger',
      'data-expandable': true,
      'aria-expanded': open,
      'aria-controls': bodyId,
      onClick: toggle,
    }, headerContent)
    : h('div', { className: 'dsh-toolview-fmt-trigger' }, headerContent)

  let body = null
  if (open) {
    const card = hasInput || hasOutput
      ? h('div', {
        className: 'dsh-toolview-fmt-io-card',
        'data-has-action': hasAction || undefined,
      },
      hasInput
        ? h(IOPane, {
          direction: 'input',
          pane: panes.input,
          mode: modes.input,
          onModeChange: mode => setMode('input', mode),
          toolName: props.toolName,
          t,
          failed: false,
          cache: caches.current.input,
        })
        : null,
      hasInput && hasOutput
        ? h('span', { className: 'dsh-toolview-fmt-io-divider', 'aria-hidden': 'true' })
        : null,
      hasOutput
        ? h(IOPane, {
          direction: 'output',
          pane: panes.output,
          mode: modes.output,
          onModeChange: mode => setMode('output', mode),
          toolName: props.toolName,
          t,
          failed: state === 'failed',
          cache: caches.current.output,
        })
        : null)
      : null
    body = h('div', { className: 'dsh-toolview-fmt-body-wrap', id: bodyId },
      card,
      props.inspect === undefined
        ? null
        : h('button', {
          type: 'button',
          className: 'dsh-toolview-fmt-inspect',
          onClick: props.inspect,
        }, t('inspect')))
  }

  return h('div', {
    className: 'dsh-toolview-fmt-card',
    'data-state': state,
    'data-tool': props.toolName,
    'data-inspect-scope': '',
  },
  status === '' ? null : h('span', { className: 'dsh-toolview-fmt-visually-hidden' }, status),
  header,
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
  const direction = t(preview.kind === 'input' ? 'inputYaml' : 'outputYaml')
  let content
  if (preview.status === 'loading') {
    content = h('p', { className: 'dsh-toolview-fmt-notice' }, t('preparingPreview'))
  } else if (preview.status === 'error') {
    content = h('p', { className: 'dsh-toolview-fmt-notice' }, t('previewError'))
  } else {
    content = h('pre', {
      className: 'dsh-toolview-fmt-yaml',
      'aria-label': direction,
    }, h(HighlightedText, { text: preview.result, language: 'yaml' }))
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
    h('h2', { id: 'dsh-toolview-fmt-preview-title', className: 'dsh-toolview-fmt-dialog-title' }, direction),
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

  if (typeof ctx.inject === 'function') {
    ctx.inject(['configForms'], scope => {
      const t = scope.locale.bind(NS)
      const controller = createSettingsController(scope.configForms.get(FORMAT_SETTINGS_NAMESPACE))
      scope.effect(() => () => controller.dispose(), `${NS}: settings controller`)
      scope.effect(() => scope.configForms.whileServed([FORMAT_SETTINGS_NAMESPACE], () =>
        scope.slots.inject('settings.section', () => scope.slots.register({
          name: 'settings.section',
          id: 'dsh-toolview-fmt',
          order: 30,
          label: () => t('settingsNav'),
          locale: NS,
          inject: () => ({ controller }),
        }, SettingsPage))), `${NS}: settings section`)
    })
  }
}

module.exports = { inject: ['slots', 'locale'], apply }
