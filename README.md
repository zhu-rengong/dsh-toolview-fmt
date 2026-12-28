# dsh-toolview-fmt

`dsh-toolview-fmt` presents input and text output of Roslyn MCP tool calls as readable fields while keeping recorded text available.

## Install

Run `npm run build`, then choose **Plugins → Add plugin** in DSH and provide the absolute path to this directory, or pass that path to the plugin manager's `install_bundle` action. The plugin applies immediately and persists in the current profile.

## Behavior

- Targeted tool calls open into readable and raw views for input and output.
- JSON fields show types, counts, nested groups, long strings, and large collections incrementally.
- Invalid JSON, plain text, failures, missing history, and non-text content receive explicit fallback presentation.
- Copy actions always use recorded text. Source records and the model context are never changed.
- Built-in tool cards remain untouched. The targeted names are the exact Roslyn MCP tools listed in `src/targets.cjs`.

## Development

Requires Node.js 24 and the DSH runtime at `0.4.0-rc.1` or a compatible later release.

```sh
npm test
npm run build
npm run bench
```

`npm test` builds the self-contained `client.js` artifact before running tests. Run `npm run build` after changing source modules, messages, styles, or the target list.
