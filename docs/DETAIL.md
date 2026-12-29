# Tool YAML preview

This plugin adds display controls to calls that use DSH's generic card. Dedicated built-in and third-party cards remain unchanged.

It can optionally make the same JSON available to the model as formatted JSON or YAML. Display and model formatting are separate choices.

## Row and panes

The generic row follows the native presentation: a 24px process row with the tool icon, localized title, separator dot, argument summary, and hover chevron. Running rows use native text shimmer, failed rows use the error color, and stopped rows use the warning color. No outer border or background surrounds the row.

Expanding shows the native-style input and output code surface: a fixed label gutter, code text, independent scrolling up to 150px, and a half-pixel divider. Inspect appears under the panes on hover or keyboard focus.

## Per-pane controls

Input and output are evaluated independently. A pane whose whole text parses as JSON receives two controls at its right:

- A text-only selector: Pretty, Raw, YAML. YAML is the initial mode. Pretty formats the JSON, Raw shows the recorded text, and YAML converts that pane to inline YAML. The selected item is highlighted with the host theme's primary text color; other items use the secondary color. There is no pill, border, or filled track.
- A YAML preview icon with no visible label. It opens the dialog for that pane and never changes the inline mode.

The controls are mutually exclusive within the selector; no control is disabled in another mode. Switching is immediate and keeps each pane independent. JSON validation runs when the card is expanded. Pretty JSON and YAML are generated only when first selected; preview YAML is generated on click. There is no configured size limit.

The selector is a generic option-list component driven by an options array, with roving focus and arrow, Home, and End navigation. Adding a fourth or fifth state only needs another option entry.

## Syntax colors

Valid JSON in Pretty or Raw, inline YAML, and the YAML preview use syntax coloring from the host's existing `--shiki-token-*` variables. Keys, strings, numbers, keywords, punctuation, literal blocks, and comments map to the existing light and dark theme palette; no fixed color values are added. Raw mode remains character-for-character identical and only gains color spans. Plain text stays uncolored. Failed output keeps the semantic error color, and selecting or copying text still yields the original characters.

## Boundaries

DSH does not expose a button seat inside the existing generic ToolRow. The plugin reproduces that row using public slots, host tokens, and host icon geometry under its own class names. It does not import host UI components or modify session data. Dedicated cards and auto-denied review rows bypass this view entirely.

## Model-facing results

The plugin row accepts `modelOutput: off | json | yaml`, defaulting to `off`. When enabled, a successful direct tool call whose entire result is one text block holding one valid JSON document is rewritten before the model sees it. Tool inputs, error results, mixed content, `run_code` sub-dispatches, and tools with their own content finalization are unchanged.

Formatted JSON preserves key order, duplicate keys, escapes, and original number spelling. YAML conversion is limited to documents whose values can be represented without ambiguity; duplicate keys, unsafe numbers, and unrepresentable Unicode leave the original text intact. Conversion uses iterative parsing and traversal, so valid documents are not skipped for being large or deeply nested and no artificial size limit exists.

The rewritten content is the canonical result: the model, session log, and generic card all receive it. It is not a separate model-only copy. With `yaml` selected, a generic output pane contains YAML and no longer offers the JSON pane selector. Changes affect future calls only, and downstream DSH policies can still replace or truncate the result.
