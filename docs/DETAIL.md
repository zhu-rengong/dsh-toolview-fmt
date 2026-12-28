# Tool view formatter

This plugin improves the expanded card for selected tool calls. It targets the exact Roslyn MCP wire names in `src/targets.cjs`. Built-in tools and unlisted tools keep their existing presentation.

## Reading a card

Open a targeted tool row to see Input and Output sections. The Readable view groups JSON objects into fields and arrays into counted lists. Open a nested group to inspect it. Large arrays and long strings reveal more content on demand.

Use Raw to read the recorded text without any structural interpretation. Copy input and Copy output always copy recorded text, including content beyond a visual preview. The model receives exactly what it received before this plugin existed.

## Non-JSON and incomplete calls

Plain text is shown in a readable text block. A failed JSON parse is not repaired or guessed. If a result has several content blocks, they remain in order; non-text blocks are labeled without exposing their payload. Calls outside the loaded history and calls with no output receive explicit notices.

## Changing the target list

Slot dispatch uses exact names, not prefixes. Add or remove full wire names in `src/targets.cjs`, run `npm run build`, and reload the plugin. Replacing a built-in tool name would replace that tool's dedicated card, so built-in names are intentionally omitted.
