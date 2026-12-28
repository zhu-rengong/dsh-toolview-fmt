# Tool YAML preview

This plugin adds display controls to calls that use DSH's generic card. Dedicated built-in and third-party cards remain unchanged.

## Row and panes

The generic row follows the native presentation: a 24px process row with the tool icon, localized title, separator dot, argument summary, and hover chevron. Running rows use native text shimmer, failed rows use the error color, and stopped rows use the warning color. No outer border or background surrounds the row.

Expanding shows the native-style input and output code surface: a fixed label gutter, code text, independent scrolling up to 150px, and a half-pixel divider. Inspect appears under the panes on hover or keyboard focus.

## Per-pane controls

Input and output are evaluated independently. A pane whose whole text parses as JSON receives two controls at its right:

- A three-state selector: Pretty, Raw, YAML. Raw is the initial mode. Pretty formats the JSON, Raw shows the recorded text, and YAML converts that pane to inline YAML.
- A YAML preview icon. It opens the dialog for that pane and never changes the inline mode.

The controls are mutually exclusive within the selector; no control is disabled in another mode. Switching is immediate and keeps each pane independent. JSON validation runs when the card is expanded. Pretty JSON and YAML are generated only when first selected; preview YAML is generated on click. There is no configured size limit.

## Boundaries

DSH does not expose a button seat inside the existing generic ToolRow. The plugin reproduces that row using public slots, host tokens, and host icon geometry under its own class names. It does not import host UI components or modify session data. Dedicated cards and auto-denied review rows bypass this view entirely.
