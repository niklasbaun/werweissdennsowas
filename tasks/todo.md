# Tasks: Firestore Data Export & Year-in-Review Analysis

Spec: spec/SPEC-data-export.md · Plan: tasks/plan.md
Test command for all tasks: `cd tools && node --test "analysis/*.test.js"`

## Phase 1: Foundation

- [x] **Task 1: Read-only Firestore export** (S)
  - Acceptance:
    - `node export-data.mjs` writes `export/raw/{answers,questions,users,groups}.json` and prints the count per collection
    - Users contain only whitelisted fields (`id, displayName, score, scores, createdAt`); timestamps are ISO strings
    - `tools/export/` is gitignored
  - Verify: run it, compare counts with the Firebase console, `grep -c @ export/raw/users.json` → 0, `git status` shows no export files
  - Depends on: none
  - Files: `tools/export-data.mjs`, `.gitignore`

- [x] **Task 2: Loader + exclusion + first metric end-to-end (participation, #3)** (M)
  - Acceptance:
    - `load.js` filters to 2026-01-01..export date, removes excluded players and their answers, fails on unknown excluded names, and maps ids → names
    - `analyse.mjs` prints the 5 kept names and writes `results.json` with `participation`
    - Tests cover exclusion, the range filter and participation
  - Verify: tests pass; run `node analyse.mjs` on the real export and check that 5 names are printed
  - Depends on: 1
  - Files: `tools/analysis/load.js`, `tools/analysis/metrics.js`, `tools/analysis/metrics.test.js`, `tools/analyse.mjs`

### Checkpoint A
- [x] Tests pass. The real export plus the analysis run cleanly. Niklas confirms the 5 names. Review before Phase 2.

## Phase 2: Metrics (any order)

- [x] **Task 3: Streaks (#1 correct streak, #2 attendance streak)** (S)
  - Acceptance: streaks have length + from/to; a missed day breaks both; `MIN_ANSWERS` applies
  - Verify: tests for a missed-day break, a wrong-answer break, and a streak running to the last day
  - Files: `metrics.js`, `metrics.test.js`, `analyse.mjs`

- [x] **Task 4: Question stats (#4 hardest/easiest, #5 nobody right, #6 traps, #7 answer distribution + guess bias)** (M)
  - Acceptance: only questions with ≥ 3 answers count; traps include the option text and share; guess bias compares the most-picked option with how often it was correct
  - Verify: tests per metric, including the threshold exclusion
  - Files: `metrics.js`, `metrics.test.js`, `analyse.mjs`

- [x] **Task 5: Time stats (#8 weekday, #9 most improved, #10 best/worst month, #11 early bird/night owl, #12 accuracy by hour)** (M)
  - Acceptance: weekday and hour in Europe/Berlin; month thresholds ≥ 10 answers; weekday threshold ≥ 5 answers
  - Verify: tests, including a timestamp on each side of the DST change
  - Files: `analysis/time.js`, `metrics.js`, `metrics.test.js`, `analyse.mjs`

- [x] **Task 6: People compared (#13 soulmates, #14 lone wolf, #15 head-to-head matrix)** (S)
  - Acceptance: pairs need ≥ 20 shared days; lone wolf uses questions with ≤ 25% correct and ≥ 3 answerers
  - Verify: tests with 3 fake users, where one pair is below the threshold
  - Files: `metrics.js`, `metrics.test.js`, `analyse.mjs`

### Checkpoint B
- [ ] All tests pass. `results.json` has keys for metrics 1–15. Spot-read the numbers with Niklas.

## Phase 3: Awards & output

- [x] **Task 7: Awards (#16)** (S)
  - Acceptance: 8 titles, each with winner(s), value and reason; ties list everyone; "Fell for Every Trap" is computed from trap answers
  - Verify: tests for ties and for the trap count
  - Files: `analysis/awards.js`, `analysis/awards.test.js`, `analyse.mjs`

- [x] **Task 8: CSVs + score sanity check** (S)
  - Acceptance: `answers.csv` (one row per answer, with name, question text and correct flag) and `per-person.csv`; Excel opens the umlauts correctly (UTF-8 BOM, `;` separator); the run checks correct answers × 10 against each player's `score` (no `scores` maps exist in the live data) and warns on a mismatch
  - Verify: open both CSVs in Excel; the sanity check shows no warnings (or the mismatches are explained)
  - Files: `tools/analyse.mjs`, `tools/analysis/csv.js`

### Checkpoint: Complete
- [ ] Every success criterion in the spec is checked
- [x] No excluded name appears in `tools/export/` outputs other than `raw/`
- [x] The full rerun (export + analyse) works with no code changes, ready for the pre-Christmas refresh
