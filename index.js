import { createRequire } from 'node:module'
import Schema from '@deepseek-ai/schemastery'

const require = createRequire(import.meta.url)
const { formatJsonForModel } = require('./src/model-output.cjs')

export const inject = ['tools']

export const Config = Schema.object({
  modelOutput: Schema.union(['off', 'json', 'yaml']).default('off')
    .description('Format successful JSON tool results before the model reads them.'),
})

function formatToolResult(exec, result, decision, mode) {
  if (decision.kind !== 'accept' || result.isError === true) return decision
  if (Object.hasOwn(decision, 'value')) return decision
  if (exec.parent != null || exec.definition?.finalizeContent !== undefined) return decision
  const content = decision.content ?? result.content
  if (!Array.isArray(content) || content.length !== 1) return decision
  const block = content[0]
  if (block?.type !== 'text' || typeof block.text !== 'string') return decision
  const text = formatJsonForModel(block.text, mode)
  if (text === null || text === block.text) return decision
  return { ...decision, content: [{ ...block, text }] }
}

export function apply(ctx, config) {
  const mode = config?.modelOutput ?? 'off'
  if (mode !== 'json' && mode !== 'yaml') return
  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next()
    try {
      return formatToolResult(exec, result, decision, mode)
    } catch (error) {
      const name = error instanceof Error ? error.name : 'unknown error'
      try {
        ctx.logger?.warn?.(`dsh-toolview-fmt: could not format ${exec.name} result (${name})`)
      } catch {}
      return decision
    }
  })
}
