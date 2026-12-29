'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const bundle = fs.readFileSync(path.join(__dirname, '..', 'client.js'), 'utf8')

function loadPlugin() {
  let entry
  const window = { __ModuleLoader__: { load(value) { entry = value } } }
  const document = {
    head: { appendChild() {} },
    createElement() {
      return {
        setAttribute() {},
        remove() {},
      }
    },
  }
  const React = {
    Fragment: Symbol('Fragment'),
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children }
    },
    useState(value) { return [value, () => {}] },
    useMemo(factory) { return factory() },
    useEffect() {},
    useRef(value) { return { current: value } },
    useSyncExternalStore(_subscribe, getSnapshot) { return getSnapshot() },
  }
  vm.runInNewContext(bundle, { window, document, setTimeout, clearTimeout })
  return { plugin: entry.factory(() => React), document }
}

function setup(options = {}) {
  const registrations = []
  const scopeEffects = []
  const calls = []
  let subscribed = 0
  let unsubscribed = 0
  let watched = null
  let servedRegistration = null
  const form = {
    getSnapshot() {
      return {
        status: 'ready',
        writable: true,
        value: { formatOrder: ['yaml', 'json', 'raw'] },
      }
    },
    subscribe() {
      subscribed += 1
      return () => { unsubscribed += 1 }
    },
    set() { return Promise.resolve(true) },
  }
  const settingsScope = {
    effect(fn, label) {
      const cleanup = fn()
      scopeEffects.push({ label, cleanup })
      return cleanup
    },
    locale: { bind: () => key => key },
    slots: {
      inject(name, callback) {
        calls.push(`slot:${name}`)
        return callback()
      },
      register(registration, component) {
        const entry = { registration, component, disposed: false }
        servedRegistration = entry
        registrations.push(entry)
        return () => { entry.disposed = true }
      },
    },
    configForms: {
      get(namespace) {
        calls.push(`form:${namespace}`)
        return form
      },
      whileServed(namespaces, register) {
        calls.push(`served:${namespaces.join(',')}`)
        watched = namespaces
        const registration = register(new Set(namespaces))
        return () => { registration?.(); watched = null }
      },
    },
  }
  const rootEffects = []
  const ctx = {
    effect(fn, label) {
      const cleanup = fn()
      rootEffects.push({ label, cleanup })
      return cleanup
    },
    locale: {
      register() { return () => {} },
      bind: () => key => key,
    },
    slots: {
      inject(name, callback) {
        calls.push(`slot:${name}`)
        return callback()
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
    inject(services, callback) {
      calls.push(`inject:${services.join(',')}`)
      if (options.withSettings !== false) callback(settingsScope)
    },
  }
  return {
    ctx,
    registrations,
    calls,
    scopeEffects,
    rootEffects,
    form,
    watched: () => watched,
    subscribed: () => subscribed,
    unsubscribed: () => unsubscribed,
    served: () => servedRegistration,
  }
}

test('does not depend on the settings client or register a page without configForms', () => {
  const { plugin } = loadPlugin()
  assert.deepEqual([...plugin.inject], ['slots', 'locale'])
  const state = setup({ withSettings: false })
  plugin.apply(state.ctx)
  assert.equal(state.registrations.some(entry => entry.options.name === 'settings.section'), false)
})

test('registers one lazily served settings section under its localized label', () => {
  const { plugin } = loadPlugin()
  const state = setup()
  plugin.apply(state.ctx)
  assert.ok(state.calls.includes('inject:configForms'))
  assert.ok(state.calls.includes('form:dsh-toolview-fmt'))
  assert.ok(state.calls.includes('served:dsh-toolview-fmt'))
  assert.deepEqual([...state.watched()], ['dsh-toolview-fmt'])
  const section = state.registrations.find(entry => entry.registration?.name === 'settings.section')
  assert.equal(section.registration.id, 'dsh-toolview-fmt')
  assert.equal(section.registration.order, 30)
  assert.equal(section.registration.locale, 'dsh-toolview-fmt')
  assert.equal(section.registration.label(), 'settingsNav')
  const face = section.registration.inject()
  assert.deepEqual(Object.keys(face), ['controller'])
  assert.deepEqual([...face.controller.getSnapshot().order], ['yaml', 'json', 'raw'])
  assert.equal(state.subscribed(), 1)
})

test('disposing the settings scope releases the form subscription and section', () => {
  const { plugin } = loadPlugin()
  const state = setup()
  plugin.apply(state.ctx)
  assert.equal(state.served().disposed, false)
  for (const effect of [...state.scopeEffects].reverse()) effect.cleanup?.()
  assert.equal(state.served().disposed, true)
  assert.equal(state.unsubscribed(), 1)
})
