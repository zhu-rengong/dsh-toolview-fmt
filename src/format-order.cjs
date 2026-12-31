'use strict'

const FORMAT_SETTINGS_NAMESPACE = 'dsh-toolview-fmt'
const FORMAT_FIELD = 'formatOrder'
const AUTO_CONVERT_YAML_FIELD = 'autoConvertYaml'
const FORMAT_VALUES = Object.freeze(['yaml', 'json', 'raw'])
const DEFAULT_FORMAT_ORDER = Object.freeze(['yaml', 'json', 'raw'])
const DEFAULT_AUTO_CONVERT_YAML = true

function isAutoConvertYaml(value) {
  return typeof value === 'boolean'
}

function isFormatOrder(value) {
  if (!Array.isArray(value) || value.length !== FORMAT_VALUES.length) return false
  return value.every(format => FORMAT_VALUES.includes(format))
    && new Set(value).size === FORMAT_VALUES.length
}

function assertFormatOrder(value) {
  if (!isFormatOrder(value)) {
    throw new TypeError(`formatOrder must be a permutation of ${FORMAT_VALUES.join(', ')}`)
  }
  return value
}

function rowsForOrder(order) {
  const rawIndex = order.indexOf('raw')
  return order.map((format, index) => ({
    format,
    index,
    unreachable: index > rawIndex,
  }))
}

function moveFormat(order, index, direction) {
  if (!isFormatOrder(order)) return order
  const target = index + direction
  if (index < 0 || index >= order.length || target < 0 || target >= order.length) return order
  const next = [...order]
  next[index] = order[target]
  next[target] = order[index]
  return next
}

module.exports = {
  AUTO_CONVERT_YAML_FIELD,
  DEFAULT_AUTO_CONVERT_YAML,
  DEFAULT_FORMAT_ORDER,
  FORMAT_FIELD,
  FORMAT_SETTINGS_NAMESPACE,
  FORMAT_VALUES,
  assertFormatOrder,
  isAutoConvertYaml,
  isFormatOrder,
  moveFormat,
  rowsForOrder,
}
