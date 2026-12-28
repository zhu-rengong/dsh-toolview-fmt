# dsh-toolview-fmt

`dsh-toolview-fmt` adds a compact `YAML` button to generic tool cards. Clicking it converts that call's JSON input and output to YAML in a temporary preview dialog. Dedicated tool cards are not replaced.

## Behavior

- The button appears on cards that would otherwise use DSH's generic tool presentation: MCP tools, custom tools, and built-in tools without a dedicated view.
- Built-in and third-party dedicated tool views continue to render themselves. The plugin's generic view has a higher numeric priority, so any dedicated view wins.
- Tool names are discovered from the current session. There is no fixed list; newly encountered generic tools get the same button automatically.
- The generic card supports folding, its existing Inspect action when available, and plain input and output. The `YAML` button always sits in the card header and does not toggle the card.
- Clicking `YAML` opens an in-app modal preview for exactly that call. Nothing is converted until the click, conversion runs once for that call, and closing the dialog discards the result.
- Each input and each output text block is checked independently. Whole-text valid JSON becomes YAML. Plain text, invalid JSON, mixed text, and non-text content are not forced into YAML.
- There is no configured character, node, output-length, or preview limit. Upstream tools can still truncate their own results.
- The existing right-sidebar Tool YAML tab is removed completely.

The card remains a generic presentation, not a clone of every host-specific summary. Dedicated views are unchanged because this plugin never handles them.

## Install

Run `npm run build`, then choose **Plugins → Add plugin** in DSH and provide the absolute path to this directory, or pass that path to the plugin manager's `install_bundle` action.

## Use

Open a tool call that uses the generic card. Choose `YAML` in its header to open the temporary preview. Press `Escape`, choose **Close**, or click outside the dialog to dismiss it. The label follows the active interface language.

## Development

Requires Node.js 24 and DSH `0.4.0-rc.1` or a compatible later release.

```sh
npm install
npm test
npm run build
npm run bench
```

`yaml` is a development-only dependency used to validate generated YAML. The browser bundle remains dependency-free. `npm test` builds the self-contained `client.js` artifact before running tests. Run `npm run build` after changing source modules, messages, or styles.
