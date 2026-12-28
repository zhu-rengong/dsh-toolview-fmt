# Tool JSON viewer

This plugin opens a read-only panel in the right sidebar. It does not add, remove, or alter any tool card.

## Use

Open the right-sidebar add-tab guide and choose **Tool JSON**. The panel lists every tool call currently published for the session, including nested calls. Pick a call to view its input and output.

Each input and output text block is handled independently. If the whole text is valid JSON, the panel adds line breaks and two-space indentation. If it is plain text, invalid JSON, or JSON mixed with other text, it is displayed unchanged. JSON strings and numbers are not rewritten, so escapes, large numbers, key order, and duplicate keys remain intact.

## Boundaries

The panel is opt-in and separate from the conversation. It adds no buttons to cards, does not read or modify page DOM, and does not write session data or browser storage. Very large or deeply nested JSON that exceeds the safe parsing budget is left as recorded.
