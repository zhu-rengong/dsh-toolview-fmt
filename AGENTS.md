# Engineering rules

## Commits
- After a batch passes its checks, commit all of its changes locally; do not push.
- Title: `<version> <type>: <summary>`. Include the version only when the batch increments package.json; otherwise use `<type>: <summary>`.
- Types: feat, fix, perf, refactor, test, docs, chore. List each change on its own `- ` line in the body.
- Follow SemVer. Bump for features and fixes; do not bump for docs, tests, or internal-only changes.

## Code
- Make names and structure self-explanatory. Do not write comments or doc comments by default.
- Only for exceptionally complex, hard-to-follow code that has been thoroughly reasoned through may a few comments explain intent or cause. Never restate the implementation.

## Tests and performance
- Give every independent logic unit or feature lightweight, fast, repeatable automated tests and benchmarks. Correctness comes first; then record baseline performance.
- With identical conditions, low risk, and stable results, look for a solution that is 1–10× faster than baseline (100%–1000% improvement). Do not contort code for the target when gains are not credible.
- Record benchmark environment, command, and results. Never substitute estimates for measurements.

## Dependencies and sources
- Before each batch, inspect repository state, dependencies, DSH version, and available updates. If something is outdated or updates exist, explain impact and recommendations first; do not upgrade without approval.
- Implement only from DSH docs, public interfaces, and observed behavior. Never consult or copy another plugin's implementation.

## Language
- This rule covers every Git-tracked file in the workspace: code, identifiers, comments, tests, benchmarks, docs, package metadata, and all other checked-in text.
- Write those files in English, except localization resources containing translated user-facing copy. Only those resources may contain non-English text.
- Write commit messages in English. Keep conversation replies in Chinese and do not check planning notes into the repository.
