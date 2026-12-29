'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const bundle = fs.readFileSync(path.join(__dirname, '..', 'client.js'), 'utf8')

function createEnvironment() {
  const styles = []
  const document = {
    activeElement: null,
    addEventListener() {},
    removeEventListener() {},
    createElement(tag) {
      return {
        tag,
        textContent: '',
        attributes: {},
        removed: false,
        setAttribute(name, value) { this.attributes[name] = value },
        remove() { this.removed = true },
      }
    },
    head: { appendChild(element) { styles.push(element) } },
  }
  let entry
  const window = { __ModuleLoader__: { load(value) { entry = value } } }
  vm.runInNewContext(bundle, { window, document, setTimeout, clearTimeout })
  return { entry, styles }
}

function createReact() {
  let hookIndex = 0
  let initialValues = []
  let pendingEffects = []
  return {
    api: {
      Fragment: Symbol('Fragment'),
      createElement(type, props, ...children) {
        const flat = children.flat(Infinity).filter(child => child !== null && child !== undefined && child !== false)
        if (typeof type === 'function') {
          const value = flat.length === 0 ? undefined : flat.length === 1 ? flat[0] : flat
          return type({ ...(props ?? {}), children: value })
        }
        return {
          type,
          props: props ?? {},
          children: flat,
        }
      },
      useState(initial) {
        const value = hookIndex < initialValues.length ? initialValues[hookIndex] : initial
        hookIndex += 1
        return [value, () => {}]
      },
      useMemo(factory) {
        return factory()
      },
      useEffect(effect) {
        pendingEffects.push(effect)
      },
      useRef(initial) {
        return { current: initial }
      },
      useSyncExternalStore(subscribe, getSnapshot) {
        return getSnapshot()
      },
    },
    render(reset = []) {
      hookIndex = 0
      initialValues = reset
      pendingEffects = []
    },
    runEffects() {
      const effects = pendingEffects
      pendingEffects = []
      for (const effect of effects) effect()
    },
  }
}

function interpolate(template, params = {}) {
  return template.replace(/\{(\w+)\}/g, (match, key) => key in params ? String(params[key]) : match)
}

function createPluginContext() {
  const registrations = []
  const injections = []
  const effects = []
  let dictionaries = null
  let released = false
  const ctx = {
    effect(fn, label) {
      const cleanup = fn()
      effects.push({ label, cleanup })
      return cleanup
    },
    locale: {
      register(ns, values) {
        dictionaries = { ns, values }
        return () => { released = true }
      },
    },
    slots: {
      inject(name, callback) {
        injections.push(name)
        return callback()
      },
      register(options, component) {
        const registration = { options, component }
        registrations.push(registration)
        return () => { registration.disposed = true }
      },
    },
  }
  return {
    ctx,
    registrations,
    injections,
    effects,
    dictionaries: () => dictionaries,
    released: () => released,
  }
}

function callNode(root) {
  return { kind: 'tool-call', data: { root } }
}

function sampleSnapshot() {
  const entries = [
    ['one', callNode({
      kind: 'tool-result',
      callId: 'plan-call',
      name: 'exit_plan_mode',
      call: { name: 'exit_plan_mode', argsRaw: '{"plan":"line ONE\\nline TWO"}' },
      content: [{ type: 'text', text: 'Plan approved - carry out the plan.' }],
      isError: false,
      subCalls: [{
        phase: 'start',
        callId: 'child-call',
        name: 'child_lookup',
        argsRaw: '{"value":1}',
        subCalls: [],
      }],
    })],
    ['two', callNode({
      kind: 'tool-result',
      callId: 'yaml-call',
      name: 'mcp__example__lookup',
      call: { name: 'mcp__example__lookup', argsRaw: '{"symbol":"A.B"}' },
      content: [{ type: 'text', text: '{"items":[{"file":"A.cs"}],"total":1}' }],
      isError: false,
      subCalls: [],
    })],
  ]
  return {
    order: entries.map(([key]) => key),
    nodes: { get(key) { return entries.find(([candidate]) => candidate === key)?.[1] } },
  }
}

function findAll(node, predicate, found = []) {
  if (node === null || typeof node !== 'object') return found
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, found)
    return found
  }
  if (predicate(node)) found.push(node)
  findAll(node.children, predicate, found)
  return found
}

function treeText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(treeText).join(' ')
  return treeText(node.children)
}

function rawText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(rawText).join('')
  return rawText(node.children)
}

function hasToken(node, suffix) {
  return findAll(node, item =>
    typeof item.props.className === 'string'
    && item.props.className.split(' ').includes(`dsh-toolview-fmt-token-${suffix}`)
  ).length > 0
}

function setup() {
  const environment = createEnvironment()
  const react = createReact()
  const plugin = environment.entry.factory(() => react.api)
  const context = createPluginContext()
  plugin.apply(context.ctx)
  const t = (key, params) => interpolate(context.dictionaries().values.en[key], params)
  const observer = context.registrations.find(item => item.options.name === 'conversation.composer.dock')
  react.render()
  observer.component({ useChat: () => sampleSnapshot() })
  react.runEffects()
  const toolRegistrations = context.registrations.filter(item => item.options.name === 'tool.call.toolview')
  return { environment, react, plugin, context, t, observer, toolRegistrations }
}

test('registers discovery and overlay seats instead of a sidebar tab', () => {
  const environment = createEnvironment()
  const react = createReact()
  const plugin = environment.entry.factory(() => react.api)
  assert.deepEqual([...plugin.inject], ['slots', 'locale'])
  const context = createPluginContext()
  plugin.apply(context.ctx)
  assert.deepEqual(context.injections, ['conversation.composer.dock', 'shell.overlay'])
  assert.equal(context.registrations.some(item => item.options.name === 'sidebar.right.pane.tab'), false)
  const observer = context.registrations.find(item => item.options.name === 'conversation.composer.dock')
  const overlay = context.registrations.find(item => item.options.name === 'shell.overlay')
  assert.equal(observer.options.id, 'dsh-toolview-fmt-discovery')
  assert.equal(overlay.options.id, 'dsh-toolview-fmt-preview')
  assert.equal(overlay.options.locale, 'dsh-toolview-fmt')
  assert.equal(environment.styles.length, 1)
  for (const effect of context.effects) effect.cleanup()
  assert.equal(environment.styles[0].removed, true)
  assert.equal(context.released(), true)
})

test('discovers each generic tool name once across roots and subcalls', () => {
  const { react, context, observer, toolRegistrations } = setup()
  assert.deepEqual(toolRegistrations.map(item => item.options.key).sort(), [
    'child_lookup',
    'exit_plan_mode',
    'mcp__example__lookup',
  ])
  for (const registration of toolRegistrations) {
    assert.equal(registration.options.name, 'tool.call.toolview')
    assert.equal(registration.options.priority, 100)
    assert.equal(registration.options.locale, 'dsh-toolview-fmt')
  }
  react.render()
  observer.component({ useChat: () => sampleSnapshot() })
  react.runEffects()
  assert.equal(context.registrations.filter(item => item.options.name === 'tool.call.toolview').length, 3)
})

test('offers three independent pane modes with a separate YAML preview action', async () => {
  const { react, context, t, toolRegistrations } = setup()
  const plan = toolRegistrations.find(item => item.options.key === 'exit_plan_mode')
  const block = sampleSnapshot().nodes.get('one').data.root
  const overlay = context.registrations.find(item => item.options.name === 'shell.overlay')

  react.render()
  const card = plan.component({
    t,
    phase: 'result',
    block,
    callId: 'plan-call',
    toolName: 'exit_plan_mode',
    useDisclosure: () => ({ expanded: false, toggle() {} }),
    inspect() {},
  })
  assert.equal(findAll(card, node => node.props.className === 'dsh-toolview-fmt-io-card').length, 0)
  assert.equal(findAll(card, node => node.props.className === 'dsh-toolview-fmt-inspect').length, 0)
  assert.match(treeText(card), /Tool call/)
  assert.match(treeText(card), /exit_plan_mode · line ONE/)
  assert.equal(findAll(card, node => node.type === 'svg').length > 0, true)

  react.render()
  const defaultExpanded = plan.component({
    t,
    phase: 'result',
    block,
    callId: 'plan-call',
    toolName: 'exit_plan_mode',
    useDisclosure: () => ({ expanded: true, toggle() {} }),
  })
  assert.equal(
    findAll(defaultExpanded, node => node.props.className === 'dsh-toolview-fmt-io-text')
      .map(node => rawText(node))[0],
    'plan: |2-\n  line ONE\n  line TWO')
  assert.deepEqual(
    findAll(defaultExpanded, node => node.props.role === 'radio').map(node => node.props['aria-checked']),
    [false, false, true])

  const modes = { input: 'raw', output: 'raw' }
  react.render([modes])
  const expanded = plan.component({
    t,
    phase: 'result',
    block,
    callId: 'plan-call',
    toolName: 'exit_plan_mode',
    useDisclosure: () => ({ expanded: true, toggle() {} }),
    inspect() {},
  })
  let texts = findAll(expanded, node => node.props.className === 'dsh-toolview-fmt-io-text')
    .map(node => rawText(node))
  assert.deepEqual(texts, [
    '{"plan":"line ONE\\nline TWO"}',
    'Plan approved - carry out the plan.',
  ])
  const rawNodes = findAll(expanded, node => node.props.className === 'dsh-toolview-fmt-io-text')
  assert.equal(hasToken(rawNodes[0], 'key'), true)
  assert.equal(hasToken(rawNodes[0], 'string'), true)
  assert.equal(hasToken(rawNodes[0], 'punctuation'), true)
  assert.equal(hasToken(rawNodes[1], 'string'), false)
  let radios = findAll(expanded, node => node.props.role === 'radio')
  assert.deepEqual(radios.map(node => [rawText(node), node.props['aria-checked']]), [
    ['Pretty', false],
    ['Raw', true],
    ['YAML', false],
  ])
  assert.equal(findAll(expanded, node => node.props.role === 'radiogroup').length, 1)
  assert.equal(findAll(expanded, node => node.props.className === 'dsh-toolview-fmt-preview-action').length, 1)
  assert.equal(findAll(expanded, node => node.props.className === 'dsh-toolview-fmt-inspect').length, 1)

  modes.input = 'formatted'
  react.render([modes])
  const formatted = plan.component({
    t,
    phase: 'result',
    block,
    callId: 'plan-call',
    toolName: 'exit_plan_mode',
    useDisclosure: () => ({ expanded: true, toggle() {} }),
  })
  texts = findAll(formatted, node => node.props.className === 'dsh-toolview-fmt-io-text')
    .map(node => rawText(node))
  assert.equal(texts[0], '{\n  "plan": "line ONE\\nline TWO"\n}')
  assert.equal(hasToken(findAll(formatted, node => node.props.className === 'dsh-toolview-fmt-io-text')[0], 'key'), true)
  radios = findAll(formatted, node => node.props.role === 'radio')
  assert.deepEqual(radios.map(node => node.props['aria-checked']), [true, false, false])

  modes.input = 'yaml'
  react.render([modes])
  const inlineYaml = plan.component({
    t,
    phase: 'result',
    block,
    callId: 'plan-call',
    toolName: 'exit_plan_mode',
    useDisclosure: () => ({ expanded: true, toggle() {} }),
  })
  texts = findAll(inlineYaml, node => node.props.className === 'dsh-toolview-fmt-io-text')
    .map(node => rawText(node))
  assert.equal(texts[0], 'plan: |2-\n  line ONE\n  line TWO')
  assert.equal(hasToken(findAll(inlineYaml, node => node.props.className === 'dsh-toolview-fmt-io-text')[0], 'key'), true)
  assert.equal(hasToken(findAll(inlineYaml, node => node.props.className === 'dsh-toolview-fmt-io-text')[0], 'literal'), true)
  radios = findAll(inlineYaml, node => node.props.role === 'radio')
  assert.deepEqual(radios.map(node => node.props['aria-checked']), [false, false, true])
  assert.equal(findAll(inlineYaml, node => node.props.className === 'dsh-toolview-fmt-preview-action').length, 1)

  const preview = findAll(inlineYaml, node => node.props.className === 'dsh-toolview-fmt-preview-action')[0]
  assert.equal(preview.props.title, 'Preview YAML')
  assert.match(preview.props['aria-label'], /input YAML preview/)
  preview.props.onClick()
  react.render()
  const loading = overlay.component({ t })
  assert.match(treeText(loading), /Preparing YAML preview/)
  await new Promise(resolve => setTimeout(resolve, 15))
  react.render()
  const ready = overlay.component({ t })
  assert.deepEqual(findAll(ready, node => node.type === 'pre').map(node => rawText(node)), [
    'plan: |2-\n  line ONE\n  line TWO',
  ])
  assert.match(treeText(ready), /Input YAML/)
  assert.match(treeText(ready), /exit_plan_mode/)
  assert.equal(treeText(ready).includes('Plan approved'), false)
  assert.equal(hasToken(ready, 'key'), true)
  assert.equal(hasToken(ready, 'literal'), true)
  findAll(ready, node => node.type === 'button' && node.props.className === 'dsh-toolview-fmt-close')[0].props.onClick()
  react.render()
  assert.equal(overlay.component({ t }), null)

  const yamlTool = toolRegistrations.find(item => item.options.key === 'mcp__example__lookup')
  const yamlBlock = sampleSnapshot().nodes.get('two').data.root
  const bothModes = { input: 'raw', output: 'yaml' }
  react.render([bothModes])
  const both = yamlTool.component({
    t,
    phase: 'result',
    block: yamlBlock,
    callId: 'yaml-call',
    toolName: 'mcp__example__lookup',
    useDisclosure: () => ({ expanded: true, toggle() {} }),
    inspect() {},
  })
  texts = findAll(both, node => node.props.className === 'dsh-toolview-fmt-io-text')
    .map(node => rawText(node))
  assert.deepEqual(texts, [
    '{"symbol":"A.B"}',
    'items:\n  - file: A.cs\ntotal: 1',
  ])
  const groups = findAll(both, node => node.props.role === 'radiogroup')
  assert.equal(groups.length, 2)
  assert.deepEqual(findAll(groups[0], node => node.props.role === 'radio').map(node => node.props['aria-checked']), [false, true, false])
  assert.deepEqual(findAll(groups[1], node => node.props.role === 'radio').map(node => node.props['aria-checked']), [false, false, true])
  const previewActions = findAll(both, node => node.props.className === 'dsh-toolview-fmt-preview-action')
  assert.equal(previewActions.length, 2)
  assert.match(previewActions[0].props['aria-label'], /input YAML preview/)
  assert.match(previewActions[1].props['aria-label'], /output YAML preview/)
  assert.equal(findAll(both, node => node.props.className === 'dsh-toolview-fmt-inspect').length, 1)

  previewActions[1].props.onClick()
  await new Promise(resolve => setTimeout(resolve, 15))
  react.render()
  const outputReady = overlay.component({ t })
  assert.deepEqual(findAll(outputReady, node => node.type === 'pre').map(node => rawText(node)), [
    'items:\n  - file: A.cs\ntotal: 1',
  ])
  assert.match(treeText(outputReady), /Output YAML/)
  assert.equal(treeText(outputReady).includes('symbol: A.B'), false)
  findAll(outputReady, node => node.type === 'button' && node.props.className === 'dsh-toolview-fmt-close')[0].props.onClick()
  react.render()
  assert.equal(overlay.component({ t }), null)
})

test('renders native YAML output with Raw and YAML modes and previews the original text', async () => {
  const { react, context, t, toolRegistrations } = setup()
  const tool = toolRegistrations.find(item => item.options.key === 'mcp__example__lookup')
  const overlay = context.registrations.find(item => item.options.name === 'shell.overlay')
  const source = [
    'name: demo',
    'items:',
    '  - file: A.cs',
    '    line: 1',
    'enabled: true',
  ].join('\n')
  const block = {
    kind: 'tool-result',
    callId: 'native-yaml',
    name: 'mcp__example__lookup',
    call: { name: 'mcp__example__lookup', argsRaw: '{"symbol":"A.B"}' },
    content: [{ type: 'text', text: source }],
    isError: false,
    subCalls: [],
  }
  const render = (modes, isError = false) => {
    react.render(modes === undefined ? [] : [modes])
    return tool.component({
      t,
      phase: 'result',
      block: isError ? { ...block, isError: true } : block,
      callId: 'native-yaml',
      toolName: 'mcp__example__lookup',
      useDisclosure: () => ({ expanded: true, toggle() {} }),
      inspect() {},
    })
  }

  const defaultView = render(undefined)
  let texts = findAll(defaultView, node => node.props.className === 'dsh-toolview-fmt-io-text')
  assert.deepEqual(texts.map(node => rawText(node)), ['symbol: A.B', source])
  assert.equal(hasToken(texts[0], 'key'), true)
  assert.equal(hasToken(texts[1], 'key'), true)
  assert.equal(hasToken(texts[1], 'string'), true)
  assert.equal(hasToken(texts[1], 'number'), true)
  assert.equal(hasToken(texts[1], 'keyword'), true)

  const groups = findAll(defaultView, node => node.props.role === 'radiogroup')
  assert.equal(groups.length, 2)
  assert.deepEqual(
    findAll(groups[0], node => node.props.role === 'radio').map(node => rawText(node)),
    ['Pretty', 'Raw', 'YAML'])
  assert.deepEqual(
    findAll(groups[1], node => node.props.role === 'radio').map(node => rawText(node)),
    ['Raw', 'YAML'])
  assert.deepEqual(
    findAll(groups[1], node => node.props.role === 'radio').map(node => node.props['aria-checked']),
    [false, true])
  assert.match(findAll(defaultView, node => node.props.className === 'dsh-toolview-fmt-preview-action')[1]
    .props['aria-label'], /output YAML preview/)

  const rawYaml = render({ input: 'raw', output: 'raw' })
  texts = findAll(rawYaml, node => node.props.className === 'dsh-toolview-fmt-io-text')
  assert.deepEqual(texts.map(node => rawText(node)), ['{"symbol":"A.B"}', source])
  assert.equal(hasToken(texts[1], 'key'), false)
  assert.deepEqual(
    findAll(rawYaml, node => node.props.role === 'radiogroup')[1]
      .children.map(node => node.props['aria-checked']),
    [true, false])

  const invalidMode = render({ input: 'raw', output: 'formatted' })
  texts = findAll(invalidMode, node => node.props.className === 'dsh-toolview-fmt-io-text')
  assert.equal(rawText(texts[1]), source)
  assert.equal(hasToken(texts[1], 'key'), true)
  assert.deepEqual(
    findAll(invalidMode, node => node.props.role === 'radiogroup')[1]
      .children.map(node => node.props['aria-checked']),
    [false, true])

  const failed = render({ input: 'raw', output: 'yaml' }, true)
  const failedText = findAll(failed, node => node.props.className === 'dsh-toolview-fmt-io-text')[1]
  assert.equal(failedText.props['data-error'], true)
  assert.equal(hasToken(failedText, 'key'), true)
  assert.equal(findAll(failed, node => node.props.className === 'dsh-toolview-fmt-preview-action').length, 2)

  findAll(defaultView, node => node.props.className === 'dsh-toolview-fmt-preview-action')[1].props.onClick()
  react.render()
  assert.match(treeText(overlay.component({ t })), /Preparing YAML preview/)
  await new Promise(resolve => setTimeout(resolve, 15))
  react.render()
  const ready = overlay.component({ t })
  assert.deepEqual(
    findAll(ready, node => node.type === 'pre').map(node => rawText(node)),
    [source])
  assert.equal(hasToken(ready, 'key'), true)
  assert.equal(hasToken(ready, 'keyword'), true)
  assert.match(treeText(ready), /Output YAML/)
  assert.equal(treeText(ready).includes('A.B'), false)

  findAll(ready, node => node.type === 'button' && node.props.className === 'dsh-toolview-fmt-close')[0]
    .props.onClick()
  react.render()
  assert.equal(overlay.component({ t }), null)
})

test('leaves non-YAML and scalar outputs without native controls', () => {
  const { react, t, toolRegistrations } = setup()
  const tool = toolRegistrations.find(item => item.options.key === 'mcp__example__lookup')
  const block = {
    kind: 'tool-result',
    callId: 'plain',
    name: 'mcp__example__lookup',
    call: { name: 'mcp__example__lookup', argsRaw: '{"symbol":"A.B"}' },
    content: [{ type: 'text', text: 'Error: failed' }],
    isError: false,
    subCalls: [],
  }
  react.render()
  const card = tool.component({
    t,
    phase: 'result',
    block,
    callId: 'plain',
    toolName: 'mcp__example__lookup',
    useDisclosure: () => ({ expanded: true, toggle() {} }),
  })
  const texts = findAll(card, node => node.props.className === 'dsh-toolview-fmt-io-text')
  assert.equal(rawText(texts[1]), 'Error: failed')
  assert.equal(hasToken(texts[1], 'key'), false)
  assert.equal(findAll(card, node => node.props.role === 'radiogroup').length, 1)
  assert.equal(findAll(card, node => node.props.className === 'dsh-toolview-fmt-preview-action').length, 1)
})
