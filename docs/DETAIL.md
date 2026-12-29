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

The **Tool output** page in Settings, also available from the plugin detail page, orders three candidates: YAML, formatted JSON, and raw text. The default order is YAML, formatted JSON, raw. Moving a row saves the complete `formatOrder` permutation immediately and changes later tool results without restarting the plugin.

The whole top-level output is checked from top to bottom, and the first applicable candidate stops the search. YAML applies only when the JSON document can be represented without ambiguity or loss. Formatted JSON applies to every valid JSON document and preserves key order, duplicate keys, escapes, and original number spelling. Raw text always applies. Formats after raw never run and are dimmed with an explanatory note, but can still be moved above raw to enable them again. Moving raw to the front disables conversion. Only the top-level document is considered; embedded or nested JSON is not extracted.

The same policy is available manually through `formatOrder`; it replaces the earlier `modelOutput` field without compatibility migration. Only a successful direct call whose entire result is one text block containing valid JSON is eligible. Tool inputs, errors, mixed content, `run_code` sub-dispatches, and tools with their own content finalization are untouched.

Conversion uses iterative parsing and traversal, so no artificial size, node, or depth limit exists. The selected text is the canonical result shared by the model, session log, and generic card. It is not a separate model-only copy. A generic output pane containing YAML no longer offers the JSON pane selector. Changes affect future calls only, and downstream DSH policies can still replace or truncate the result.
