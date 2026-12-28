# dsh-toolview-fmt

`dsh-toolview-fmt` adds YAML previews to generic tool cards while keeping dedicated cards untouched. The generic row follows DSH's native process-row and IN/OUT presentation.

## Behavior

- The plugin only presents tools that have no dedicated built-in or third-party card. It discovers tool names from the current session and registers its view with a priority that lets every dedicated view win.
- The collapsed row uses the native 24px layout: tool icon, localized title, separator, single-line argument summary, hover chevron, and running shimmer. There is no outer card border or background.
- Expanding shows the native IN/OUT grid with independent scrolling, input JSON formatting, plain recorded output, error coloring, and hover-revealed Inspect.
- Each pane checks its complete text independently. Only a pane that is one valid JSON document gets a native-style `YAML` button at its right edge.
- The input button previews only the input as YAML. The output button previews only the output as YAML. Plain text, invalid JSON, and mixed JSON/text have no button.
- YAML conversion starts only after a button is clicked and has no configured length, node, or output limit. Closing the preview discards it.
- Output with multiple text blocks is judged as the whole displayed output, not block by block.

The generic row is reproduced by the plugin from host design tokens and geometry because DSH exposes no hook to insert a button into its existing ToolRow. No host components are imported and dedicated cards are never replaced.

## Install

Run `npm run build`, then choose **Plugins → Add plugin** in DSH and provide the absolute path to this directory, or pass that path to the plugin manager's `install_bundle` action.

## Use

Expand a call that uses the generic card. Choose `YAML` on the right of the input or output pane to open the temporary preview for that pane alone. Press `Escape`, choose **Close**, or click outside the dialog to dismiss it. Labels follow the active interface language.

## Development

Requires Node.js 24 and DSH `0.4.0-rc.1` or a compatible later release.

```sh
npm install
npm test
npm run build
npm run bench
```

`yaml` is a development-only dependency used to validate generated YAML. The browser bundle remains dependency-free. `npm test` builds the self-contained `client.js` artifact before running tests. Run `npm run build` after changing source modules, messages, or styles.
