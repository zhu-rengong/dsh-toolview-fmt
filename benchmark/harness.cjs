'use strict'

const { performance } = require('node:perf_hooks')

function runTimed(fn, durationMs) {
  let iterations = 0
  const started = performance.now()
  let elapsed
  do {
    fn()
    iterations += 1
    elapsed = performance.now() - started
  } while (elapsed < durationMs)
  return elapsed / iterations
}

function median(values) {
  const sorted = [...values].sort((left, right) => left - right)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
}

function benchmark(name, fn, options = {}) {
  const warmupMs = options.warmupMs ?? 100
  const sampleMs = options.sampleMs ?? 180
  const samples = options.samples ?? 7
  runTimed(fn, warmupMs)
  const milliseconds = []
  for (let index = 0; index < samples; index += 1) milliseconds.push(runTimed(fn, sampleMs))
  const medianMs = median(milliseconds)
  return {
    name,
    nanosecondsPerOperation: Math.round(medianMs * 1e6),
    operationsPerSecond: Math.round(1000 / medianMs),
    samples,
  }
}

module.exports = { benchmark }
