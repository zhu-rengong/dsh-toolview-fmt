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
  vm.runInNewContext(bundle, { window, document })
  return { entry, styles }
}

function createReact() {
  let hookIndex = 0
  let initialValues = []
  return {
    api: {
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
    },
    render(reset = []) {
      hookIndex = 0
      initialValues = reset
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
  const tabDefinitions = []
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
      bind() {
        return (key, params) => interpolate(dictionaries.values.en[key], params)
      },
    },
    sidebarRightTabs: {
      register(definition) {
        tabDefinitions.push(definition)
        return () => { definition.disposed = true }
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
    tabDefinitions,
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
      subCalls: [],
    })],
    ['two', callNode({
      kind: 'tool-result',
      callId: 'json-call',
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

test('registers only a right-sidebar tab and its panel', () => {
  const environment = createEnvironment()
  assert.equal(environment.entry.id, 'dsh-toolview-fmt')
  const react = createReact()
  const plugin = environment.entry.factory(id => {
    if (id === 'react') return react.api
    throw new Error(`Unexpected host module ${id}`)
  })
  assert.deepEqual([...plugin.inject], ['slots', 'locale', 'sidebarRightTabs'])
  const context = createPluginContext()
  plugin.apply(context.ctx)

  assert.deepEqual(context.injections, ['sidebar.right.pane.tab'])
  assert.equal(context.registrations.length, 1)
  assert.equal(context.registrations[0].options.name, 'sidebar.right.pane.tab')
  assert.equal(context.registrations[0].options.key, 'dsh-toolview-fmt')
  assert.equal(context.registrations[0].options.locale, 'dsh-toolview-fmt')
  assert.equal(context.registrations.some(item => item.options.name === 'tool.call.toolview'), false)
  assert.equal(context.registrations.some(item => item.options.name === 'conversation.chat.node'), false)

  assert.equal(context.tabDefinitions.length, 1)
  const definition = context.tabDefinitions[0]
  assert.equal(definition.id, 'dsh-toolview-fmt')
  assert.equal(definition.kind, 'dsh-toolview-fmt')
  assert.equal(definition.priority, 'extension')
  assert.equal(definition.patterns, undefined)
  assert.equal(definition.title(), 'Tool JSON')
  assert.equal(definition.guide.length, 1)
  assert.equal(definition.guide[0].id, 'tool-json')
  assert.match(definition.guide[0].description(), /session/)

  assert.equal(environment.styles.length, 1)
  assert.equal(context.dictionaries().ns, 'dsh-toolview-fmt')
  assert.deepEqual(
    Object.keys(context.dictionaries().values.en).sort(),
    Object.keys(context.dictionaries().values.zh).sort())

  for (const effect of context.effects) effect.cleanup()
  assert.equal(environment.styles[0].removed, true)
  assert.equal(context.released(), true)
  assert.equal(definition.disposed, true)
  assert.equal(context.registrations[0].disposed, true)
})

test('renders the latest call by default and formats JSON without changing plain text', () => {
  const environment = createEnvironment()
  const react = createReact()
  const plugin = environment.entry.factory(() => react.api)
  const context = createPluginContext()
  plugin.apply(context.ctx)
  const t = (key, params) => interpolate(context.dictionaries().values.en[key], params)
  const component = context.registrations[0].component
  const useChat = () => sampleSnapshot()

  react.render()
  const latest = component({ useChat, t })
  const latestText = findAll(latest, node => node.type === 'pre').map(node => node.children.join(''))
  assert.deepEqual(latestText, [
    '{\n  "symbol": "A.B"\n}',
    '{\n  "items": [\n    {\n      "file": "A.cs"\n    }\n  ],\n  "total": 1\n}',
  ])

  react.render(['plan-call'])
  const chosen = component({ useChat, t })
  const chosenText = findAll(chosen, node => node.type === 'pre').map(node => node.children.join(''))
  assert.deepEqual(chosenText, [
    '{\n  "plan": "line ONE\\nline TWO"\n}',
    'Plan approved - carry out the plan.',
  ])
  const select = findAll(chosen, node => node.type === 'select')[0]
  assert.equal(select.props.value, 'plan-call')
  assert.equal(findAll(select, node => node.type === 'option').length, 2)
})

test('shows a minimal empty state when the session has no tool calls', () => {
  const environment = createEnvironment()
  const react = createReact()
  const plugin = environment.entry.factory(() => react.api)
  const context = createPluginContext()
  plugin.apply(context.ctx)
  const t = key => context.dictionaries().values.en[key]
  const component = context.registrations[0].component
  react.render()
  const tree = component({ useChat: () => ({ order: [], nodes: { get() {} } }), t })
  assert.equal(findAll(tree, node => node.type === 'select').length, 0)
  const notice = findAll(tree, node => node.type === 'p')[0]
  assert.match(notice.children.join(''), /No tool calls in this session/)
})
