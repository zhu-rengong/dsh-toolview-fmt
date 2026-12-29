import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = relative => readFile(path.join(root, relative), 'utf8')

const english = JSON.parse(await read('messages/en.json'))
const chinese = JSON.parse(await read('messages/zh.json'))
const englishKeys = Object.keys(english).sort()
const chineseKeys = Object.keys(chinese).sort()
if (JSON.stringify(englishKeys) !== JSON.stringify(chineseKeys)) {
  throw new Error('Message dictionaries must contain the same keys')
}
for (const key of englishKeys) {
  if (typeof english[key] !== 'string' || typeof chinese[key] !== 'string') {
    throw new Error(`Message "${key}" must be a string in both dictionaries`)
  }
}

const sourceFiles = [
  'card-model.cjs',
  'choice-switch.cjs',
  'client.cjs',
  'format-order.cjs',
  'highlight.cjs',
  'json-ast.cjs',
  'preview-store.cjs',
  'settings-controller.cjs',
  'settings-page.cjs',
  'viewer-model.cjs',
  'yaml-document.cjs',
  'yaml-format.cjs',
]
const modules = []
for (const file of sourceFiles) {
  const source = await read(`src/${file}`)
  modules.push(`    './${file}': function(module, exports, require) {\n${source}\n    },`)
}
modules.push(`    './locale-data.cjs': function(module) {\n      module.exports = ${JSON.stringify({ en: english, zh: chinese })};\n    },`)
modules.push(`    './client.css.cjs': function(module) {\n      module.exports = ${JSON.stringify(await read('src/client.css'))};\n    },`)

const bundle = `window.__ModuleLoader__.load({
  id: 'dsh-toolview-fmt',
  factory(require) {
    'use strict';
    const modules = {
${modules.join('\n')}
    };
    const cache = {};
    function loadModule(id) {
      if (!id.startsWith('./')) return require(id);
      const cached = cache[id];
      if (cached) return cached.exports;
      const factory = modules[id];
      if (!factory) throw new Error('Cannot load module ' + id);
      const module = { exports: {} };
      cache[id] = module;
      factory(module, module.exports, loadModule);
      return module.exports;
    }
    return loadModule('./client.cjs');
  },
});
`

await mkdir(root, { recursive: true })
await writeFile(path.join(root, 'client.js'), bundle)
process.stdout.write('Built client.js\n')
