'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { LIMITS, clipText, nextLimit } = require('../src/view-model.cjs')

test('clips only content beyond the preview boundary', () => {
  assert.deepEqual(clipText('abcd', 4), { text: 'abcd', clipped: false, total: 4 })
  assert.deepEqual(clipText('abcde', 4), { text: 'abcd', clipped: true, total: 5 })
  assert.deepEqual(clipText('', 4), { text: '', clipped: false, total: 0 })
  assert.equal(LIMITS.rawPreviewChars, 50_000)
})

test('grows previews geometrically and stops at the total', () => {
  assert.equal(nextLimit(20, 1000), 40)
  assert.equal(nextLimit(40, 45), 45)
  assert.equal(nextLimit(280, 1000), 560)
  assert.equal(nextLimit(10, 10), 10)
  assert.equal(nextLimit(0, 0), 0)
})
