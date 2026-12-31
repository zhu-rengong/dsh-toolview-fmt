# dsh-toolview-fmt

`dsh-toolview-fmt` adds native-style display controls to generic tool cards while leaving dedicated cards untouched. JSON panes get a three-state display selector, native YAML output panes get a two-state selector, and both get a separate YAML preview button.

It can also control whether JSON tool results are converted to YAML for the model and choose an ordered policy for those results before the model reads them. Display choices and model-facing formatting are independent: the controls never change what the model receives, and the format policy never changes tool inputs.

## Behavior

- The plugin only presents tools that have no dedicated built-in or third-party card. It discovers tool names from the current session and registers its view with a priority that lets every dedicated view win.
- The collapsed row uses the native 24px layout: tool icon, localized title, separator, single-line argument summary, hover chevron, and running shimmer. There is no outer card border or background.
- Expanding shows the native IN/OUT grid with independent scrolling, error coloring, and hover-revealed Inspect.
- Each pane is checked independently. A pane that is one valid JSON document gets a text-only selector with `Pretty`, `Raw`, and `YAML`. A final output pane that is one supported native YAML document gets `Raw` and `YAML`. Both get an icon-only button that opens the YAML preview.
- The selected mode is indicated by highlighted text using the host theme's primary text color. Unselected options use secondary text; neither text options nor the preview icon use pills, borders, or filled backgrounds.
- `YAML` is selected by default. For JSON, `Pretty` shows indented JSON, `Raw` shows the recorded text, and `YAML` shows the converted document inline. For native YAML, `YAML` shows the recorded document with syntax colors and `Raw` shows the same text without colors. Native YAML is never reformatted and has no `Pretty` mode.
- JSON in `Raw` and `Pretty`, converted inline YAML, native YAML in `YAML` mode, and the YAML preview are syntax-colored. Colors come from the host's existing `--shiki-token-*` variables, so light and dark themes switch automatically. Text characters, whitespace, and copying are unchanged.
- The preview icon always opens the full YAML for that pane alone. JSON is converted for the preview; native YAML is shown exactly as recorded. It does not change the selected inline mode.
- Plain text, invalid JSON, unsupported YAML, and mixed content keep their original presentation. Multiple output text blocks are judged as the whole displayed output.
- JSON formatting and YAML conversion happen only after the relevant mode is chosen or the preview is opened. Native YAML requires no conversion. There is no configured length, node, or output limit. Closing the preview discards it.
- Each pane keeps its mode through collapse, re-expand, and scrolling. State resets when the card unmounts or the page reloads.

The generic row is reproduced from host design tokens and geometry because DSH exposes no hook to insert a control into its existing ToolRow. No host components are imported and dedicated cards are never replaced.

The selector is a reusable option-list component. Its keyboard navigation, selection semantics, and text highlighting work for any number of options, so adding a fourth or fifth state only requires adding an entry to the option list.

## Native YAML output

A final output is presented as native YAML only when its whole text is one non-empty YAML mapping or sequence document. Tool inputs are not checked for native YAML, and JSON always takes precedence when a document could be both.

Recognition is deliberate rather than accepting any text that a YAML parser could read as a scalar. The supported subset includes block mappings and sequences, compact and indentless entries, quoted and plain scalars, literal and folded blocks, comments, flow collections, and a single document's `---` or `...` marker. Plain prose, scalar-only documents, a lone block-style `key: value` or `- item` line, multiple documents, mixed text and data, malformed structure, anchors, aliases, tags, and explicit complex keys stay in the original plain presentation.

Recognition checks structure without interpreting scalar types or applying values. Duplicate keys and number spelling are left as written. Unsupported or unconfirmed documents are never partially highlighted. The decision does not change the session text, tool results, or model-facing format policy.

## Model-facing output

Open **Settings → Tool output**, or the same page on this plugin's detail page, to switch automatic JSON-to-YAML conversion and reorder **YAML**, **Formatted JSON**, and **Raw text**. Changes save immediately, apply to future calls for all agents, and do not restart the plugin. The switch is on and the default order is `yaml`, `json`, `raw`.

Turning the switch off skips every YAML candidate and continues with the saved order. It does not remove YAML from the order or disable formatted JSON: with `yaml`, `json`, `raw`, valid JSON becomes formatted JSON; with `yaml`, `raw`, `json`, raw text still stops the search before formatted JSON; with `json`, `yaml`, `raw`, JSON already wins before YAML is reached. Turning the switch back on restores YAML at its saved position. Card display controls and the YAML preview are unaffected.

Each candidate is checked against the whole top-level text, from top to bottom, and the first applicable format stops the search:

- YAML applies, when the switch is on, to a valid JSON document that can be represented as YAML without duplicate keys, ambiguous scalar types, or lossy Unicode and numbers.
- Formatted JSON applies to any valid JSON document. It adds two-space indentation while preserving key order, duplicate keys, escapes, and the original spelling of every number.
- Raw text always applies and leaves the result unchanged. Any format placed after it never runs and is dimmed in the page, though its move buttons remain available so it can be moved back above raw.

With the switch on and the default order, safely representable JSON becomes YAML, other valid JSON falls back to formatted JSON, and non-JSON stays raw. Moving raw text to the top disables all conversion even when the switch is on. JSON placed before YAML always wins for valid JSON. Only the whole top-level output is checked; code blocks and JSON inside strings are not searched or recursively converted.

The page uses the same plugin configuration as manual setup:

```yaml
- insert:
    - id: dsh-toolview-fmt
      name: dsh-toolview-fmt
      config:
        autoConvertYaml: true
        formatOrder: [yaml, json, raw]
```

`autoConvertYaml` is an optional boolean that defaults to `true`. `formatOrder` must be a complete permutation. The former `modelOutput` field is not read or migrated. There are no size, node, or depth limits and no truncation by this plugin. Completed outputs and tool inputs are unchanged.

Only a successful, model-direct call is eligible. Its final content must be exactly one text block containing one complete JSON document. Calls inside `run_code`, tools that own final content through `finalizeContent`, errors, mixed content, and other text are left untouched.

The selected text is the final canonical tool result. The model reads it, and the same text is stored in the session log and shown by generic cards. Converting to YAML changes that call's generic output from JSON controls to native YAML controls without rewriting its text. Dedicated cards continue to use their structured values. Changing the order does not rewrite earlier results. Post-execute policies registered by DSH still take precedence and may truncate or replace the result after this plugin runs.

## Install

Run `npm run build`, then choose **Plugins → Add plugin** in DSH and provide the absolute path to this directory, or pass that path to the plugin manager's `install_bundle` action.

## Use

Expand a call that uses the generic card. On a JSON pane, choose `Pretty`, `Raw`, or `YAML`; on a native YAML output, choose `Raw` or `YAML`. Use the eye icon to open that pane's full YAML preview. Press `Escape`, choose **Close**, or click outside the dialog to dismiss it. Labels follow the active interface language.

## Development

Requires Node.js 24 and DSH `0.4.0-rc.1` or a compatible later release.

```sh
npm install
npm test
npm run build
npm run bench
```

`yaml` is a development-only dependency used to validate generated YAML and check the native YAML recognizer in tests. The browser bundle remains dependency-free. The host uses Schemastery for its validated plugin configuration. `npm test` builds the self-contained `client.js` artifact before running tests. Run `npm run build` after changing source modules, messages, or styles.
