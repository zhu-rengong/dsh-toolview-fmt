'use strict'

const {
  DEFAULT_FORMAT_ORDER,
  FORMAT_FIELD,
  isFormatOrder,
  moveFormat,
  rowsForOrder,
} = require('./format-order.cjs')

function controllerSnapshot(form, state) {
  const value = form.getSnapshot()
  const order = isFormatOrder(value.value?.[FORMAT_FIELD]) ? value.value[FORMAT_FIELD] : [...DEFAULT_FORMAT_ORDER]
  const ready = value.status === 'ready'
  return {
    status: value.status,
    writable: value.writable === true,
    canWrite: ready && value.writable === true && !state.writing,
    writing: state.writing,
    notice: state.notice,
    order,
    rows: rowsForOrder(order),
  }
}

function createSettingsController(form) {
  const state = { writing: false, notice: null }
  const listeners = new Set()
  let disposed = false
  let snapshot = controllerSnapshot(form, state)

  const publish = () => {
    if (disposed) return
    snapshot = controllerSnapshot(form, state)
    for (const listener of [...listeners]) listener()
  }

  const unsubscribe = form.subscribe(() => {
    if (disposed) return
    if (!state.writing) state.notice = null
    publish()
  })

  function move(format, direction) {
    if (disposed || snapshot.writing || !snapshot.canWrite) return Promise.resolve(false)
    const index = snapshot.order.indexOf(format)
    const next = moveFormat(snapshot.order, index, direction)
    if (index < 0 || next === snapshot.order) return Promise.resolve(false)
    state.writing = true
    state.notice = null
    publish()
    let request
    try {
      request = Promise.resolve(form.set(FORMAT_FIELD, next))
    } catch (error) {
      request = Promise.reject(error)
    }
    return request.then(saved => {
      if (disposed) return false
      state.writing = false
      state.notice = saved ? 'saved' : 'rejected'
      publish()
      return saved
    }, () => {
      if (disposed) return false
      state.writing = false
      state.notice = 'failed'
      publish()
      return false
    })
  }

  function dispose() {
    if (disposed) return
    disposed = true
    unsubscribe()
    listeners.clear()
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      if (disposed) return () => {}
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    move,
    dispose,
  }
}

module.exports = { createSettingsController }
