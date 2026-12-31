import { createRequire } from 'node:module'
import Schema from '@deepseek-ai/schemastery'

const require = createRequire(import.meta.url)
const {
  AUTO_CONVERT_YAML_FIELD,
  DEFAULT_AUTO_CONVERT_YAML,
  DEFAULT_FORMAT_ORDER,
  FORMAT_FIELD,
  FORMAT_VALUES,
  assertFormatOrder,
  isFormatOrder,
} = require('./src/format-order.cjs')
const { formatJsonForOrder } = require('./src/model-output.cjs')

export const inject = ['tools']

export const Config = Schema.object({
  [AUTO_CONVERT_YAML_FIELD]: Schema.boolean()
    .default(DEFAULT_AUTO_CONVERT_YAML)
    .volatile()
    .description('Whether JSON tool results read by the model may be converted to YAML.'),
  [FORMAT_FIELD]: Schema.array(Schema.union(FORMAT_VALUES)).min(3).max(3)
    .default([...DEFAULT_FORMAT_ORDER])
    .volatile()
    .description('Priority order for raw, formatted JSON, and YAML tool results read by the model.'),
})

function formatToolResult(exec, result, decision, order, allowYaml) {
  if (decision.kind !== 'accept' || result.isError === true) return decision
  if (Object.hasOwn(decision, 'value')) return decision
  if (exec.parent != null || exec.definition?.finalizeContent !== undefined) return decision
  const content = decision.content ?? result.content
  if (!Array.isArray(content) || content.length !== 1) return decision
  const block = content[0]
  if (block?.type !== 'text' || typeof block.text !== 'string') return decision
  if (!isFormatOrder(order)) return decision
  const text = formatJsonForOrder(block.text, order, allowYaml)
  if (text === null || text === block.text) return decision
  return { ...decision, content: [{ ...block, text }] }
}

export function apply(ctx, config) {
  const order = config[FORMAT_FIELD].get()
  assertFormatOrder(order)

  ctx.inject?.(['settings'], child => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })

  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next()
    try {
      const allowCurrentYaml = config[AUTO_CONVERT_YAML_FIELD].get() !== false
      return formatToolResult(exec, result, decision, config[FORMAT_FIELD].get(), allowCurrentYaml)
    } catch (error) {
      const name = error instanceof Error ? error.name : 'unknown error'
      try {
        ctx.logger?.warn?.(`dsh-toolview-fmt: could not format ${exec.name} result (${name})`)
      } catch {}
      return decision
    }
  })
}
