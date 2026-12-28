'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createChoiceSwitch } = require('../src/choice-switch.cjs')

function createReact() {
  return {
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children: children.flat(Infinity).filter(Boolean) }
    },
  }
}

const ChoiceSwitch = createChoiceSwitch(createReact())

test('renders any number of text-only choices with the selected value checked', () => {
  const options = [
    { value: 'one', label: 'One' },
    { value: 'two', label: 'Two' },
    { value: 'three', label: 'Three' },
    { value: 'four', label: 'Four' },
    { value: 'five', label: 'Five' },
  ]
  const tree = ChoiceSwitch({ options, value: 'three', onChange() {}, label: 'Mode' })
  assert.equal(tree.props.className, 'dsh-toolview-fmt-choice')
  assert.equal(tree.props.role, 'radiogroup')
  assert.equal(tree.props['aria-label'], 'Mode')
  assert.equal(tree.children.length, 5)
  assert.deepEqual(tree.children.map(item => item.children.join('')), ['One', 'Two', 'Three', 'Four', 'Five'])
  assert.deepEqual(tree.children.map(item => item.props['aria-checked']), [false, false, true, false, false])
  assert.deepEqual(tree.children.map(item => item.props.tabIndex), [-1, -1, 0, -1, -1])
  for (const option of tree.children) {
    assert.equal(option.props.role, 'radio')
    assert.equal(option.props.className, 'dsh-toolview-fmt-choice-option')
  }
})

test('changes selection and focus with arrow, Home, and End keys for any option count', () => {
  const options = ['a', 'b', 'c', 'd', 'e'].map(value => ({ value, label: value.toUpperCase() }))
  const changes = []
  let value = 'b'
  const render = () => ChoiceSwitch({
    options,
    value,
    onChange: next => { value = next; changes.push(next) },
    label: 'Mode',
  })
  const focused = []
  const buttons = options.map((_, index) => ({ focus() { focused.push(index) } }))
  function key(name) {
    let prevented = false
    render().props.onKeyDown({
      key: name,
      currentTarget: { querySelectorAll: () => buttons },
      preventDefault() { prevented = true },
    })
    assert.equal(prevented, true)
  }
  key('ArrowRight')
  key('ArrowDown')
  key('ArrowLeft')
  key('ArrowUp')
  key('Home')
  key('End')
  assert.deepEqual(changes, ['c', 'd', 'c', 'b', 'a', 'e'])
  assert.deepEqual(focused, [2, 3, 2, 1, 0, 4])

  let unrelatedPrevented = false
  render().props.onKeyDown({
    key: 'Tab',
    currentTarget: { querySelectorAll: () => buttons },
    preventDefault() { unrelatedPrevented = true },
  })
  assert.equal(unrelatedPrevented, false)
  assert.equal(changes.length, 6)
})

test('wraps from the last choice to the first', () => {
  const options = ['a', 'b', 'c', 'd'].map(value => ({ value, label: value }))
  const changes = []
  const focused = []
  const tree = ChoiceSwitch({ options, value: 'd', onChange: value => changes.push(value), label: 'Mode' })
  const buttons = options.map((_, index) => ({ focus() { focused.push(index) } }))
  tree.props.onKeyDown({
    key: 'ArrowRight',
    currentTarget: { querySelectorAll: () => buttons },
    preventDefault() {},
  })
  assert.deepEqual(changes, ['a'])
  assert.deepEqual(focused, [0])
})
