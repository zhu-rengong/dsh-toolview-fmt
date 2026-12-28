# Tool YAML preview

This plugin adds per-pane YAML preview controls to calls that use DSH's generic card. Dedicated built-in and third-party cards remain unchanged.

## Row and panes

The generic row follows the native presentation: a 24px process row with the tool icon, localized title, separator dot, argument summary, and hover chevron. Running rows use native text shimmer, failed rows use the error color, and stopped rows use the warning color. No outer border or background surrounds the row.

Expanding shows the native-style input and output code surface: a fixed label gutter, code text, independent scrolling up to 150px, and a half-pixel divider. The input JSON is displayed formatted; output is displayed as recorded. Inspect appears under the panes on hover or keyboard focus.

## YAML buttons

Input and output are evaluated independently. If the entire text of one pane parses as JSON, that pane gets a `YAML` button at its right edge. The button uses the same quiet bordered treatment as native inline open actions. Plain text and mixed or invalid JSON get no button.

Choosing the button opens a temporary dialog for that pane only. JSON validity is checked when the card is expanded; YAML conversion starts only after the click and has no configured content limit. Closing the dialog discards the YAML.

## Boundaries

DSH does not expose a button seat inside the existing generic ToolRow. The plugin reproduces that row using public slots, host tokens, and host icon geometry under its own class names. It does not import host UI components or modify session data. Dedicated cards and auto-denied review rows bypass this view entirely.
