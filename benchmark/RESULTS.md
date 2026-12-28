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
