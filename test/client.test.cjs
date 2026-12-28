'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const targetNames = require('../src/targets.cjs')

const bundle = fs.readFileSync(path.join(__dirname, '..', 'client.js'), 'utf8')

function createEnvironment() {
  const styles = []
  const clipboardWrites = []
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
  const navigator = {
    clipboard: {
      async writeText(text) { clipboardWrites.push(text) },
    },
  }
  let entry
  const window = { __ModuleLoader__: { load(value) { entry = value } } }
  vm.runInNewContext(bundle, { window, document, navigator })
  return { document, entry, styles, clipboardWrites }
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

function createPluginContext() {
  const registrations = []
  const injections = []
  const effects = []
  let localeCall = null
  let released = false
  const ctx = {
    effect(fn, label) {
      const cleanup = fn()
      effects.push({ label, cleanup })
      return cleanup
    },
    locale: {
      register(ns, dictionaries) {
        localeCall = { ns, dictionaries }
        return () => { released = true }
      },
    },
    slots: {
      inject(name, callback) {
        injections.push(name)
        return callback()
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
  }
  return { ctx, registrations, injections, effects, locale: () => localeCall, released: () => released }
}

function treeText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(treeText).join(' ')
  return treeText(node.children)
}

function interpolate(template, params = {}) {
  return template.replace(/\{(\w+)\}/g, (match, key) => key in params ? String(params[key]) : match)
}

function findByClass(node, className) {
  if (node === null || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByClass(child, className)
      if (found !== null) return found
    }
    return null
  }
  if (node.props?.className === className) return node
  return findByClass(node.children, className)
}

function renderTool(context, react, options = {}) {
  const registrations = context.registrations
  const registration = registrations.find(item => item.options.key.endsWith(options.suffix ?? 'find_references'))
    ?? registrations[0]
  const english = context.locale().dictionaries.en
  const t = (key, params) => interpolate(english[key], params)
  const expanded = options.expanded ?? true
  const props = {
    t,
    useDisclosure: () => ({ expanded, toggle() {} }),
    callId: 'call-1',
    toolName: registration.options.key,
    phase: options.phase ?? 'result',
    block: options.block ?? {
      call: { argsRaw: '{"symbol":"Example.Type.Method"}' },
      content: [{ type: 'text', text: '{"items":[{"file":"Example.cs","line":12}],"total":1}' }],
      isError: false,
      meta: null,
    },
    inspect: options.inspect,
  }
  react.render(options.hooks ?? [])
  return registration.component(props)
}

test('loads as a module-loader factory and registers every exact Roslyn tool', () => {
  const environment = createEnvironment()
  assert.equal(environment.entry.id, 'dsh-toolview-fmt')
  const react = createReact()
  const plugin = environment.entry.factory(id => {
    if (id === 'react') return react.api
    throw new Error(`Unexpected host module ${id}`)
  })
  assert.deepEqual([...plugin.inject], ['slots', 'locale'])
  const context = createPluginContext()
  plugin.apply(context.ctx)

  assert.equal(context.registrations.length, 68)
  assert.equal(new Set(targetNames).size, 68)
  assert.deepEqual(context.registrations.map(item => item.options.key), [...targetNames])
  for (const registration of context.registrations) {
    assert.equal(registration.options.name, 'tool.call.toolview')
    assert.equal(registration.options.priority, -10)
    assert.equal(registration.options.locale, 'dsh-toolview-fmt')
    assert.equal(registration.component, context.registrations[0].component)
  }
  assert.deepEqual(context.injections, targetNames.map(() => 'tool.call.toolview'))
  assert.equal(environment.styles.length, 1)
  assert.equal(context.locale().ns, 'dsh-toolview-fmt')
  assert.deepEqual(Object.keys(context.locale().dictionaries.en).sort(), Object.keys(context.locale().dictionaries.zh).sort())
  assert.notEqual(context.locale().dictionaries.zh.input, context.locale().dictionaries.en.input)

  for (const effect of context.effects) effect.cleanup()
  assert.equal(environment.styles[0].removed, true)
  assert.equal(context.released(), true)
})

test('renders readable fields and raw text from the recorded payload', () => {
  const environment = createEnvironment()
  const react = createReact()
  const plugin = environment.entry.factory(id => react.api)
  const context = createPluginContext()
  plugin.apply(context.ctx)

  const readable = renderTool(context, react)
  const readableText = treeText(readable)
  assert.equal(readable.props['data-state'], 'completed')
  for (const expected of ['Input', 'Output', 'symbol', 'Example.Type.Method', 'items', 'Array', '1 item', 'total', 'Readable', 'Raw']) {
    assert.match(readableText, new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }
  assert.equal(readableText.includes('Example.cs'), false)

  const expanded = renderTool(context, react, {
    hooks: ['readable', '', true, 20, true, 20, true, 20, true, 20],
  })
  assert.match(treeText(expanded), /Example\.cs/)
  assert.match(treeText(expanded), /line/)

  const raw = renderTool(context, react, { hooks: ['raw'] })
  const rawText = treeText(raw)
  assert.equal(rawText.includes('{"symbol":"Example.Type.Method"}'), true)
  assert.equal(rawText.includes('{"items":[{"file":"Example.cs","line":12}],"total":1}'), true)
})

test('renders collapsed, pending, empty, failed, and non-text states', () => {
  const environment = createEnvironment()
  const react = createReact()
  const plugin = environment.entry.factory(id => react.api)
  const context = createPluginContext()
  plugin.apply(context.ctx)

  const collapsed = treeText(renderTool(context, react, { expanded: false }))
  assert.match(collapsed, /Tool call/)
  assert.equal(collapsed.includes('Input'), false)

  const preparing = treeText(renderTool(context, react, {
    phase: 'preparing',
    block: { name: 'tool' },
  }))
  assert.match(preparing, /Preparing/)
  assert.equal(preparing.includes('Input'), false)

  const empty = treeText(renderTool(context, react, {
    block: { call: { argsRaw: '{}' }, content: [], isError: false, meta: null },
  }))
  assert.match(empty, /No output recorded/)

  const failed = treeText(renderTool(context, react, {
    block: {
      call: null,
      content: [{ type: 'image', data: 'hidden' }],
      isError: true,
      error: { name: 'ToolError', code: 'DENIED', reason: 'Access denied' },
    },
  }))
  for (const expected of ['Failed', 'Error', 'Access denied', 'Input is outside the loaded history', 'Non-text content: image']) {
    assert.match(failed, new RegExp(expected))
  }
  assert.equal(failed.includes('hidden'), false)
})

test('copy controls write the recorded input and output text', async () => {
  const environment = createEnvironment()
  const react = createReact()
  const plugin = environment.entry.factory(id => react.api)
  const context = createPluginContext()
  plugin.apply(context.ctx)
  const input = '{"symbol":"Example.Type.Method"}'
  const output = '{"items":[{"file":"Example.cs","line":12}],"total":1}'
  const tree = renderTool(context, react, {
    block: {
      call: { argsRaw: input },
      content: [{ type: 'text', text: output }],
      isError: false,
      meta: null,
    },
  })
  const copyButtons = []
  const collect = node => {
    if (node === null || typeof node !== 'object') return
    if (Array.isArray(node)) {
      node.forEach(collect)
      return
    }
    if (node.props?.className === 'dsh-toolview-fmt-copy') copyButtons.push(node)
    collect(node.children)
  }
  collect(tree)
  assert.equal(copyButtons.length, 2)
  copyButtons[0].props.onClick()
  copyButtons[1].props.onClick()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(environment.clipboardWrites, [input, output])
  assert.ok(findByClass(tree, 'dsh-toolview-fmt-toolbar'))
})
