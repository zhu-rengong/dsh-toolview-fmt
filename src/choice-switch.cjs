'use strict'

function createChoiceSwitch(React) {
  const h = React.createElement

  function ChoiceSwitch({ options, value, onChange, label }) {
    const selectedIndex = options.findIndex(option => option.value === value)

    function onKeyDown(event) {
      const count = options.length
      if (count === 0) return
      const current = selectedIndex < 0 ? 0 : selectedIndex
      let next = null
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (current + 1) % count
      else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (current + count - 1) % count
      else if (event.key === 'Home') next = 0
      else if (event.key === 'End') next = count - 1
      if (next === null) return
      event.preventDefault()
      onChange(options[next].value)
      const buttons = event.currentTarget.querySelectorAll('[role="radio"]')
      if (buttons[next] !== undefined) buttons[next].focus()
    }

    return h('div', {
      className: 'dsh-toolview-fmt-choice',
      role: 'radiogroup',
      'aria-label': label,
      onKeyDown,
    }, options.map(option => h('button', {
      key: option.value,
      type: 'button',
      role: 'radio',
      className: 'dsh-toolview-fmt-choice-option',
      'aria-checked': option.value === value,
      tabIndex: option.value === value ? 0 : -1,
      onClick: () => onChange(option.value),
    }, option.label)))
  }

  return ChoiceSwitch
}

module.exports = { createChoiceSwitch }
