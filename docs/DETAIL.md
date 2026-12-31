# Tool YAML preview

This plugin adds display controls to calls that use DSH's generic card. Dedicated built-in and third-party cards remain unchanged.

It can optionally make the same JSON available to the model as formatted JSON or YAML and lets the user disable the JSON-to-YAML conversion. Display and model formatting are separate choices.

## Row and panes

The generic row follows the native presentation: a 24px process row with the tool icon, localized title, separator dot, argument summary, and hover chevron. Running rows use native text shimmer, failed rows use the error color, and stopped rows use the warning color. No outer border or background surrounds the row.

Expanding shows the native-style input and output code surface: a fixed label gutter, code text, independent scrolling up to 150px, and a half-pixel divider. Inspect appears under the panes on hover or keyboard focus.

## Per-pane controls

Input and output are evaluated independently. A pane whose whole text parses as JSON receives two controls at its right:

- A text-only selector: Pretty, Raw, YAML. YAML is the initial mode. Pretty formats the JSON, Raw shows the recorded text, and YAML converts that pane to inline YAML. The selected item is highlighted with the host theme's primary text color; other items use the secondary color. There is no pill, border, or filled track.
- A YAML preview icon with no visible label. It opens the dialog for that pane and never changes the inline mode.

An output pane whose whole text is one supported native YAML mapping or sequence receives the same preview icon and a two-state selector: Raw and YAML. YAML is the initial mode and colors the recorded document. Raw shows the same characters without syntax colors. There is no Pretty mode and no conversion or reformatting. A pane that looks like a YAML scalar, a short prose message, or a single-line block-style entry is not treated as native YAML.

The controls are mutually exclusive within the selector; no control is disabled in another mode. Switching is immediate and keeps each pane independent. JSON and native YAML checks run when the card is expanded. Pretty JSON and converted YAML are generated only when first selected; preview YAML for JSON is generated on click. Native YAML needs no generation. There is no configured size limit.

The selector is a generic option-list component driven by an options array, with roving focus and arrow, Home, and End navigation. Adding a fourth or fifth state only needs another option entry.

## Syntax colors

Valid JSON in Pretty or Raw, inline or native YAML in YAML mode, and the YAML preview use syntax coloring from the host's existing `--shiki-token-*` variables. Keys, strings, numbers, keywords, punctuation, literal blocks, and comments map to the existing light and dark theme palette; no fixed color values are added. Enabling or disabling color never changes characters. Native YAML in Raw mode and plain text stay uncolored. Failed output keeps the semantic error color, and selecting or copying text still yields the original characters.

## Native YAML recognition

Only a complete final output is considered. Inputs continue to use JSON controls. JSON is checked first and keeps its existing mode set. If the output is not JSON, a conservative structural recognizer accepts one non-empty YAML document rooted in a mapping or sequence.

The accepted subset covers block mappings and sequences, compact and indentless entries, quoted and plain scalars, literal and folded blocks, comments, flow collections, and a single document's `---` or `...` marker. It rejects scalar roots, ordinary prose, a lone block-style `key: value` or `- item` entry, mixed content, multiple documents, malformed structure, and unsupported advanced YAML such as anchors, aliases, tags, and explicit complex keys. Documents with multiple text blocks are judged from their joined visible text.

The recognizer checks structure without decoding values. Duplicate keys and scalar spelling are preserved, and no YAML-to-JSON conversion exists. The scanner is iterative and has no configured size or nesting limit. Unconfirmed input falls back to the original plain presentation.

## Boundaries

DSH does not expose a button seat inside the existing generic ToolRow. The plugin reproduces that row using public slots, host tokens, and host icon geometry under its own class names. It does not import host UI components or modify session data. Native YAML display is presentational only: the preview for a native document is its recorded text, while a JSON preview is converted on demand. Dedicated cards and auto-denied review rows bypass this view entirely.

## Model-facing results

The **Tool output** page in Settings, also available from the plugin detail page, has an **Automatically convert JSON to YAML** switch and orders three candidates: YAML, formatted JSON, and raw text. The switch is on and the default order is YAML, formatted JSON, raw. Changes save immediately and affect later tool results without restarting the plugin.

Turning the switch off skips the YAML candidate wherever it appears and continues down the order. The YAML entry stays in place and its move buttons remain available, so it can be repositioned for when the switch is turned back on. The disabled YAML row is dimmed and says that it is skipped. Formatted JSON is still automatic when it is reached before raw text: YAML, JSON, raw yields formatted JSON; YAML, raw, JSON yields raw; JSON, YAML, raw is unchanged. Card display controls and previews are not affected.

The whole top-level output is checked from top to bottom, and the first applicable candidate stops the search. YAML applies only when the switch is on and the JSON document can be represented without ambiguity or loss. Formatted JSON applies to every valid JSON document and preserves key order, duplicate keys, escapes, and original number spelling. Raw text always applies. Formats after raw never run and are dimmed with an explanatory note, but can still be moved above raw to enable them again. Moving raw to the front disables conversion even when the YAML switch is on. Only the top-level document is considered; embedded or nested JSON is not extracted.

The same policy is available manually through the boolean `autoConvertYaml` and the `formatOrder` permutation; `formatOrder` replaces the earlier `modelOutput` field without compatibility migration. Only a successful direct call whose entire result is one text block containing valid JSON is eligible. Tool inputs, errors, mixed content, `run_code` sub-dispatches, and tools with their own content finalization are untouched.

Conversion uses iterative parsing and traversal, so no artificial size, node, or depth limit exists. The selected text is the canonical result shared by the model, session log, and generic card. It is not a separate model-only copy. A converted generic output is recognized as native YAML and gets the Raw/YAML selector and YAML preview without changing its text. Changes affect future calls only, and downstream DSH policies can still replace or truncate the result.
