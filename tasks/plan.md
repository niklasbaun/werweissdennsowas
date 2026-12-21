# Implementation Plan: Firestore Data Export & Year-in-Review Analysis

Source spec: spec/SPEC-data-export.md

## Overview
Two local Node scripts in `tools/`. `export-data.mjs` dumps Firestore to
`tools/export/raw/*.json` (read-only, emails dropped). `analyse.mjs` loads that
dump, drops the excluded players, runs pure metric functions from
`tools/analysis/metrics.js`, and writes `results.json` + CSVs. The tasks build the
export first (the only step touching real Firebase), then one metric end-to-end,
then the rest in groups.

## Architecture Decisions
- **Export and analysis are separate scripts.** Analysis reruns offline and the
  pre-Christmas refresh is just "run both again".
- **The export normalises Firestore types.** `timestamp` becomes an ISO string, so
  the raw JSON is plain data and tests never need firebase-admin.
- **The loader does the filtering in one place.** It handles the date range
  (2026-01-01..export date; Firestore already holds 2027 questions), the
  excluded names, and the user-id → name mapping. Metrics receive only clean data.
- **One pure function per metric, tested with `node:test`.** No new dependencies.
- **One time helper.** `berlinParts(iso)` → `{ weekday, hour, minutes }` via `Intl`,
  so DST is handled by the platform.

## Task List
See `tasks/todo.md`.

- Phase 1: Foundation. Tasks 1–2, then checkpoint.
- Phase 2: Metrics. Tasks 3–6, then checkpoint.
- Phase 3: Awards & output. Tasks 7–8, then the final checkpoint.

Tasks 3–6 only share `metrics.js` and the loader output shape, so they can run in
any order after Task 2.

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| Display names don't exactly match the exclusion list | High: wrong people in the awards | Case-insensitive match, fail on any unmatched name, print the kept names (must be 5) |
| Email leaks into the export | High | The export whitelists user fields instead of deleting `email`. Verify with a grep for `@` |
| 2027 questions already in Firestore skew the stats | Med | The loader filters question days to the range |
| Answers whose user doc is missing (deleted accounts) | Med | Drop them, with a warning count. They can't be attributed to the 5 anyway |
| Small sample: 5 players, so ties are common | Low | Awards list all tied winners. Thresholds are constants |
| DST shifts the hour stats | Low | `Intl` with Europe/Berlin, plus a test around 29 Mar / 25 Oct 2026 |

## Open Questions
- None blocking. The export needs `tools/serviceAccountKey.json` (already present)
  and is read-only. I'll run it during Task 1 unless you'd rather run it yourself.
