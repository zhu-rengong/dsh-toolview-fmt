# Benchmark results

## Baseline 0.2.0

Recorded on 2026-12-28 with Node `v24.22.3` on Windows x64, Intel Xeon E5-2690 v4.

Command: `npm run bench`

Harness: 100 ms warmup, 7 samples of at least 180 ms each; values are medians.

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| parse input object | 563 | 1,776,508 |
| parse reference result | 213,502 | 4,684 |
| parse large nested array | 3,880,551 | 258 |
| build JSON result model | 208,335 | 4,800 |
| build plain-text result model | 8,392 | 119,159 |

## Optimization 0.2.1

Same machine, Node version, command, and harness settings. The optimized parser skips `JSON.parse` for strings that contain no escape sequences. Two regex-based scanning variants were measured and rejected because both were slower than direct character scanning.

| Case | Baseline ns/op | Optimized ns/op | Speedup |
| --- | ---: | ---: | ---: |
| parse input object | 563 | 326 | 1.73× |
| parse reference result | 213,502 | 121,138 | 1.76× |
| parse large nested array | 3,880,551 | 1,853,893 | 2.09× |
| build JSON result model | 208,335 | 122,901 | 1.70× |
| build plain-text result model | 8,392 | 9,133 | no material gain |

## Preview case 0.3.0

The view layer adds one case for clipping a large plain-text output to its immediate preview window. Measured with the same environment and harness:

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| clip large plain output | 71 | 14,119,439 |

## Standalone viewer 0.4.0

Recorded on 2026-12-28 with the same Node version, machine, and harness. The viewer replaces the earlier clipping case with JSON formatting and session-call collection:

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| format reference result | 265,054 | 3,773 |
| format large nested array | 6,241,352 | 160 |
| leave plain text unchanged | 6,400 | 156,253 |
| collect 100 viewer calls | 376,368 | 2,657 |

The plain-text case returns before formatting. The reference and nested-array cases include validation, parsing, and whitespace-only formatting.

## On-demand YAML viewer 0.5.0

Recorded on 2026-12-28 with the same Node version, machine, and harness:

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| format reference result to YAML | 481,791 | 2,076 |
| format large nested array to YAML | 7,877,891 | 127 |
| leave plain text unchanged | 7,887 | 126,786 |
| format method-source result to YAML | 99,658 | 10,034 |
| convert selected method-source call | 96,021 | 10,414 |
| collect 100 viewer calls | 8,056 | 124,131 |

Collecting 100 calls now reads metadata only and is about 46.7× faster than the previous eager conversion path (`376,368` ns/op). YAML formatting runs only when its call is selected. The method-source cases use the recorded fixture in `test/fixtures/get-method-source.json`.

## Generic-card button 0.6.0

Same environment and harness. The button adds discovery and preview scheduling, while the measured conversion path is unchanged:

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| format reference result to YAML | 479,320 | 2,086 |
| leave plain text unchanged | 7,736 | 129,272 |
| format method-source result to YAML | 102,072 | 9,797 |
| convert selected method-source call | 97,170 | 10,291 |
| collect 100 viewer calls | 8,311 | 120,329 |

Discovery remains metadata-only. Conversion begins only after a preview opens.

## Native per-pane controls 0.7.0

Measured with the same machine, Node version, and harness:

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| format reference result to YAML | 476,452 | 2,099 |
| format large nested array to YAML | 7,995,139 | 125 |
| format method-source result to YAML | 99,546 | 10,046 |
| analyze method-source input and output panes | 31,412 | 31,835 |
| format method-source input to YAML | 5,508 | 181,548 |
| collect 100 viewer calls | 8,316 | 120,245 |

Expanded cards validate their two panes once to decide whether to show the native-style YAML buttons. YAML formatting still runs only after a specific pane is clicked.

## Three-state pane controls 0.8.0

Measured with the same environment and harness:

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| analyze method-source input and output panes | 29,712 | 33,657 |
| format method-source input to YAML | 5,753 | 173,832 |
| format method-source result to YAML | 102,643 | 9,743 |
| collect 100 viewer calls | 8,554 | 116,898 |

Pane analysis only parses and validates. Pretty JSON and YAML are generated on demand by the selected control.

## Syntax-colored text 0.9.0

Same environment and harness:

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| tokenize raw reference JSON | 168,430 | 5,937 |
| tokenize pretty reference JSON | 364,082 | 2,747 |
| tokenize large JSON array | 3,717,720 | 269 |
| tokenize method-source YAML | 58,438 | 17,112 |

Tokenization runs once per displayed text and language, is cached in the view, and is lossless: concatenating all tokens reproduces the input.

## Model-facing results 0.10.0

Recorded on 2026-12-29 with Node `v24.22.3` on Windows x64, Intel Xeon E5-2690 v4. Command: `npm run bench`. The same 100 ms warmup, 7 samples of at least 180 ms, and median reporting apply.

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| model: format reference result as JSON | 339,504 | 2,945 |
| model: format reference result as YAML | 665,761 | 1,502 |
| model: format large nested array as JSON | 8,682,314 | 115 |
| model: format large nested array as YAML | 12,153,507 | 82 |
| model: format method-source result as YAML | 127,253 | 7,858 |
| model: format deeply nested arrays as YAML | 1,598,593 | 626 |
| model: leave plain text unchanged | 6,700 | 149,247 |

The model path performs its own iterative parse and conservative YAML safety checks, so it is slower than the human preview path, which uses the older recursive formatter and relaxes YAML uniqueness and number constraints. The deeply nested case is 5,000 nested arrays: it completes without recursion. The plain-text case still pays for strict JSON validation and returns no conversion.

## Ordered model formats 0.11.0

Recorded on 2026-12-29 with the same environment and harness. The model cases now use the ordered candidate chain.

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| model: default order formats reference result | 622,350 | 1,607 |
| model: default order falls back to formatted JSON | 469,175 | 2,131 |
| model: default order formats large nested array | 11,334,506 | 88 |
| model: JSON-first order formats reference result | 320,011 | 3,125 |
| model: format method-source result | 115,392 | 8,666 |
| model: format deeply nested arrays | 1,603,257 | 624 |
| model: default order rejects plain text | 6,241 | 160,234 |
| model: raw-first order short-circuits plain text | 77 | 12,925,167 |

The default reference case runs YAML analysis first. The JSON-first case pays only for parsing and indentation. Raw-first returns before parsing, so even the large plain-text case only performs one order check.

## Native YAML output 0.12.0

Recorded on 2026-12-29 with Node `v24.22.3` on Windows x64, Intel Xeon E5-2690 v4. Command: `npm run bench`. The same 100 ms warmup, 7 samples, and median reporting apply.

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| recognize generated YAML output | 115,615 | 8,649 |
| leave prose outside YAML candidates | 539,427 | 1,854 |
| tokenize method-source YAML | 88,251 | 11,331 |

Recognition of the generated method-source document includes the complete structural scan. The prose case still splits the whole 156 KB output into lines, but exits on the first line before attempting further structure. YAML tokenization now recognizes quoted keys, flow punctuation, and inline comments, so the existing method-source tokenization case moved from 58,438 ns/op in 0.9.0 to 88,251 ns/op here; tokenization remains lossless and runs once per displayed text.

## YAML conversion switch 0.13.0

Recorded on 2026-12-31 with Node `v24.22.3` on Windows x64, Intel Xeon E5-2690 v4. Command: `npm run bench`. The same 100 ms warmup, 7 samples, and median reporting apply.

| Case | ns/op | ops/s |
| --- | ---: | ---: |
| model: default order formats reference result | 740,522 | 1,350 |
| model: YAML off falls back to formatted JSON | 385,340 | 2,595 |
| model: YAML off stops at raw before JSON | 92 | 10,897,711 |

Skipping YAML avoids its safety analysis, so the same reference result reaches formatted JSON about 1.9× faster while preserving the saved order. When raw precedes JSON, the skipped YAML candidate returns before JSON parsing. No conversion algorithm changed in this release.
