'use strict'

const LIMITS = Object.freeze({
  rawPreviewChars: 50_000,
  initialStringChars: 280,
  initialItems: 20,
})

function clipText(text, limit = LIMITS.rawPreviewChars) {
  if (text.length <= limit) return { text, clipped: false, total: text.length }
  return { text: text.slice(0, limit), clipped: true, total: text.length }
}

function nextLimit(current, total) {
  if (current >= total) return total
  return Math.min(total, Math.max(current + 1, current * 2))
}

module.exports = { LIMITS, clipText, nextLimit }
