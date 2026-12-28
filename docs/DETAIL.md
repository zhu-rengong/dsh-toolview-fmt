# Tool YAML preview

This plugin adds a temporary YAML preview for tool calls that use the generic card. It does not replace dedicated built-in or third-party tool cards.

## Button placement

The plugin observes tool names in the current session and registers a generic-card view for each discovered name with a priority that lets every dedicated tool view win. The button therefore appears only where DSH would otherwise use its generic card, including MCP and custom tools.

The generic card keeps a simple header with folding, tool name, status, the `YAML` button, and Inspect when the host offers it. Expanded content stays plain: input and output are shown as recorded, without YAML conversion.

## Preview

Choosing `YAML` opens an in-app dialog over the conversation. The call snapshot is taken at click time and converted once. Only that call's input and every output text block are processed. Whole valid JSON becomes block-style YAML; other text stays unchanged. No configured length limit truncates the content. Closing the dialog with its Close button, Escape, or a backdrop click discards the preview.

The preview shows no online updates; reopen it to convert newer data for a running call.

## YAML details

Objects become mappings, arrays become sequences, and two-space indentation expresses nesting. Multiline strings use literal blocks to keep source layout. Ambiguous scalars are quoted; keys and strings that YAML could read as another type are protected. JSON number spelling and duplicate-key order are preserved. YAML parsing normalizes CRLF inside literal blocks to LF.

Dedicated views such as files, terminal, images, and user questions remain untouched, as do automatically denied review rows that bypass tool-view dispatch.
