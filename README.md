# dsh-toolview-fmt

`dsh-toolview-fmt` adds a read-only right-sidebar panel that converts the input and output of one explicitly selected tool call to YAML. It never replaces or modifies a tool card.

## Behavior

- The panel starts with no selected call and performs no conversion until you choose one. Only that call's input and output are processed.
- Each input and each output text block is checked independently. Whole-text valid JSON is converted to YAML; plain text, invalid JSON, and JSON mixed with other text remain unchanged.
- Conversion has no configured character, node, output-length, or preview limit. Upstream tools may still truncate their own results.
- YAML uses block style and two-space indentation. Multiline strings use literal blocks to preserve indentation and line breaks. Scalars that YAML could interpret differently are quoted. Numbers keep their original spelling, and duplicate keys keep their order.
- YAML normalizes CRLF line endings inside literal blocks to LF as part of YAML parsing. Other string content is preserved.
- The panel reads the current session through public interfaces. It does not change session history, model context, tool results, or cards.

## Install

Run `npm run build`, then choose **Plugins → Add plugin** in DSH and provide the absolute path to this directory, or pass that path to the plugin manager's `install_bundle` action.

## Open the panel

Open the right sidebar, use its add-tab guide, and choose **Tool YAML**. The label follows the active interface language. Select a tool call from the picker to view its YAML input and output.

## Development

Requires Node.js 24 and DSH `0.4.0-rc.1` or a compatible later release.

```sh
npm install
npm test
npm run build
npm run bench
```

`yaml` is a development-only dependency used to validate generated YAML. The browser bundle remains dependency-free. `npm test` builds the self-contained `client.js` artifact before running tests. Run `npm run build` after changing source modules, messages, or styles.
