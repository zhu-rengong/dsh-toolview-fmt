# Tool YAML viewer

This plugin opens a read-only panel in the right sidebar. It does not add, remove, or alter any tool card.

## Use

Open the right-sidebar add-tab guide and choose **Tool YAML**. The panel lists every tool call currently published for the session, including nested calls. No data is converted when the panel opens or while calls accumulate. Choose one call from the picker.

Only the chosen call's input and output are processed. Selecting another call discards the previous result and converts the new one. Closing the panel discards the displayed result. If the chosen call is still running, its YAML updates as new data arrives.

Each input and each output text block is handled independently. A whole text that is valid JSON becomes block-style YAML. Plain text, invalid JSON, truncated JSON, and JSON mixed with other text stay as recorded. No configured size limit truncates the content. The upstream tool can still truncate its own result.

## YAML details

Objects become mappings and arrays become sequences. Empty containers and scalar values use natural YAML forms. Strings are written plainly only when safe; ambiguous or special values are double-quoted. Multiline strings use literal blocks with explicit indentation so code and other structured text keep their layout. YAML parsing normalizes CRLF inside literal blocks to LF. JSON number spelling and duplicate-key order are preserved.

## Boundaries

The panel is opt-in and separate from the conversation. It adds no controls to cards, does not inject page text, and does not write session data or browser storage. Calls not loaded into the session view are not available in the picker.
