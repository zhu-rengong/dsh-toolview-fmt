'use strict'

function createPreviewStore(convert, options = {}) {
  const schedule = options.schedule ?? (fn => setTimeout(fn, 0))
  const cancel = options.cancel ?? (handle => clearTimeout(handle))
  const listeners = new Set()
  let snapshot = null
  let sequence = 0
  let pending = null

  function publish() {
    for (const listener of [...listeners]) listener()
  }

  function open(request) {
    if (pending !== null) {
      cancel(pending)
      pending = null
    }
    const id = ++sequence
    snapshot = {
      status: 'loading',
      id,
      kind: request.kind,
      toolName: request.toolName,
    }
    publish()
    const text = request.text
    pending = schedule(() => {
      pending = null
      if (snapshot?.id !== id) return
      try {
        const result = convert(text)
        snapshot = {
          status: 'ready',
          id,
          kind: request.kind,
          toolName: request.toolName,
          result,
        }
      } catch {
        snapshot = {
          status: 'error',
          id,
          kind: request.kind,
          toolName: request.toolName,
        }
      }
      publish()
    })
  }

  function close() {
    sequence += 1
    if (pending !== null) {
      cancel(pending)
      pending = null
    }
    if (snapshot !== null) {
      snapshot = null
      publish()
    }
  }

  function subscribe(listener) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }

  function getSnapshot() {
    return snapshot
  }

  return { open, close, subscribe, getSnapshot }
}

module.exports = { createPreviewStore }
