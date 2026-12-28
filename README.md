# dsh-toolview-fmt

`dsh-toolview-fmt` adds a read-only right-sidebar panel for inspecting tool input and output. It never replaces or modifies a tool card.

## Behavior

- Each input and each output text block is checked independently. Whole-text valid JSON is pretty-printed with two-space indentation; everything else stays unchanged.
- Only whitespace outside JSON strings changes. String escapes, number spelling, key order, and duplicate keys remain exactly as recorded.
- The panel reads the current session through public interfaces. It does not change session history, model context, tool results, or cards.
- Native controls are limited to a tool-call selector and read-only text areas.

## Install

Run `npm run build`, then choose **Plugins → Add plugin** in DSH and provide the absolute path to this directory, or pass that path to the plugin manager's `install_bundle` action.

## Open the panel

Open the right sidebar, use its add-tab guide, and choose **Tool JSON**. The label follows the active interface language.

## Development

Requires Node.js 24 and DSH `0.4.0-rc.1` or a compatible later release.

```sh
npm test
npm run build
npm run bench
```

`npm test` builds the self-contained `client.js` artifact before running tests. Run `npm run build` after changing source modules, messages, or styles.
