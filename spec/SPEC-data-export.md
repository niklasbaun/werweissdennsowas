# Spec: Firestore Data Export & Year-in-Review Analysis — V1

Status: approved (2026-12-15)

## Objective

Pull all quiz data out of Firestore and turn it into numbers and award winners
for a year-in-review presentation to the group of players.

- **User:** Niklas (app owner) runs it locally and builds the slides.
- **Success:** One command exports the data and one command produces a
  `results.json` (plus CSVs) answering every question below. Each answer includes
  the names and figures to put on a slide. Nothing in Firestore changes.

The work has two steps, each a separate script, so the analysis can be rerun
offline without touching Firebase:

1. **Export:** read `users`, `answers`, `questions` (and `groups`) and write
   them to local JSON with emails removed.
2. **Analyse:** read the local JSON and compute the metrics.

### Data available today (verified against Firestore and the code)

| Collection | Fields used |
|---|---|
| `answers` | `userId`, `questionId` (`YYYY-MM-DD`), `selectedOption` (`a`/`b`/`c`), `isCorrect`, `timestamp` (Firestore Timestamp) |
| `questions` | doc id = date, `correctAnswer`, `options.{a,b,c}`, `questionText`, `explanation`. **No `category`** on the 2026 questions |
| `users` | `displayName`, `score`, `scores`, `createdAt` (ISO string), `email` on older docs (**must be dropped**) |
| `groups` | `name`, `members`. Exported only; not analysed in V1 |

There is no question on Sundays (49 days in 2026), so Sundays are not question days
and don't break streaks. One answer per user per day is guaranteed by the doc id `{questionId}_{uid}`.
Answers can only be given on the question's own day (UTC, see `src/utils/dateUtils.js`).

### Definitions (the metrics)

**Who is included:** the analysis covers the 5 core players only. Users whose
`displayName` is listed in `tools/excluded.json` (not committed)
(case-insensitive, trimmed) are removed **entirely**, including their answers, so
question stats (hardest, traps, lone wolf) only reflect the 5. The script fails if an
excluded name matches no user (catches typos and renames), and it prints the names
it kept so you can confirm there are 5.

**Time range:** question days from **2026-01-01** up to and including the export
date. You'll export again shortly before Christmas for fresher data, so every
number is recomputed from the latest export.

All "per person" metrics also require at least **20 answers**
(`MIN_ANSWERS`). All thresholds are constants at the top of the analysis script.
"Question days" means the dates of questions in Firestore within that range.

**Streaks & consistency**
1. *Longest correct streak:* the most consecutive question days answered
   correctly. A wrong answer **or a missed day** ends the streak. Output the
   length and the start and end dates.
2. *Longest attendance streak:* the most consecutive question days with any answer.
3. *Participation:* the number of days answered, and the share of question days
   since the person's first answer.

**Questions**
4. *Hardest / easiest:* the top 10 of each by % correct. Only questions with
   ≥ 3 answers count.
5. *Nobody got it right:* questions with ≥ 3 answers and 0 correct.
6. *Trap questions:* a wrong option that was picked more often than the correct
   one. Output the question, the trap option's text and its share.
7. *Answer distribution:* how often `a`/`b`/`c` was the correct answer, overall
   and per person. A person's *guess bias* is the option they pick most, compared
   with how often that option was actually correct (e.g. "picks a 52%, a is
   correct 33%").

**Time** (weekday and hour use **Europe/Berlin** local time. The day boundary
stays UTC like the app.)

8. *Weekday strength* (weekday of the question's date, so a Monday question
   answered at 00:30 on Tuesday still counts as Monday): accuracy per person per weekday (≥ 5 answers per weekday),
   plus each person's best and worst weekday and the gap between them.
9. *Most improved:* accuracy in a person's last qualifying month minus their
   first qualifying month (≥ 10 answers in the month).
10. *Best / worst month per person:* by accuracy, among months with ≥ 10 answers.
11. *Early bird / night owl:* each person's median local answer time of day.
    Answers after local midnight that still belong to the previous day's question
    count as 24:xx, so they don't win "early bird".
    The earliest median is the early bird and the latest is the night owl.
12. *Speed vs. accuracy:* accuracy grouped by local answer hour (overall). The app
    doesn't record when a question was opened, so "fast" means *early in the day*,
    not reaction time.

**People compared** (pairs need ≥ 20 shared answer days)

13. *Soulmates:* the pair with the highest share of days where they picked the
    same option.
14. *Lone wolf:* the number of correct answers a person gave on questions where
    ≤ 25% of answerers were correct (≥ 3 answerers).
15. *Head-to-head:* for every pair, on shared days, how often each was right
    while the other was wrong. Output as a matrix.

**Awards**
16. `awards` in `results.json` maps each title to a winner, a value and a
    one-line reason:
    Streak Master (1), Ever Present (3), Lone Wolf (14), Fell for Every Trap
    (most wrong answers that were the trap option on trap questions), Most Improved (9),
    Early Bird / Night Owl (11), Soulmates (13), The "a" Fan (strongest guess bias, 7).
    Ties: list all winners.

## Tech Stack

- Node 22 (ESM `.mjs`, same as `tools/extract.mjs`)
- `firebase-admin` 13 (already a dependency), using `tools/serviceAccountKey.json`
- Tests: built-in `node:test` + `node:assert`. **No new dependencies.**
- Timezone handling: built-in `Intl.DateTimeFormat` with `timeZone: 'Europe/Berlin'`

## Commands

```
cd tools
node export-data.mjs             # Firestore → export/raw/*.json (read-only)
node analyse.mjs                 # export/raw → export/results.json + export/*.csv
node --test "analysis/*.test.js"            # unit tests for the metric functions
```

`ARTIFACT_ID` env var defaults to `default-app`, like the other tools.

## Project Structure

```
tools/export-data.mjs        → read-only Firestore dump, drops `email`
tools/analyse.mjs            → loads raw JSON, calls metrics, writes results
tools/analysis/load.js       → raw JSON → normalised answers/questions/users
tools/analysis/metrics.js    → shared helpers + thresholds, participation
tools/analysis/{streaks,questions,time,people}.js → pure metric functions (no I/O)
tools/analysis/*.test.js     → one test file per module; fixture.js builds test data
tools/export/                → output, gitignored (contains player data)
  raw/answers.json, questions.json, users.json, groups.json
  results.json               → all metrics + awards
  answers.csv                → one row per answer, with name + question text, for spreadsheets
  per-person.csv             → one row per person, key stats
```

## Code Style

Match the existing tools: ESM, 4-space indent, short English comments that say
why, constants at the top. Metrics are pure functions that take normalised
arrays and return plain data, so they can be tested without Firebase.

```js
// Most consecutive question days answered correctly; a miss or wrong answer resets.
export function longestCorrectStreak(answers, questionDays) {
    const correct = new Set(answers.filter(a => a.isCorrect).map(a => a.questionId));
    let best = { length: 0, from: null, to: null };
    let run = 0;
    questionDays.forEach((day, i) => {
        run = correct.has(day) ? run + 1 : 0;
        if (run > best.length) best = { length: run, from: questionDays[i - run + 1], to: day };
    });
    return best;
}
```

## Testing Strategy

- `tools/analysis/metrics.test.js` with `node:test`, using small hand-built
  datasets (3–4 fake users, about 10 days). One or more tests per metric, covering
  the edge cases: missed days breaking streaks, thresholds excluding people,
  ties, the Berlin/UTC hour conversion around the DST change.
- Export script: verified manually (record counts are printed and compared with
  the Firebase console). Also check that the output contains no `@` in any user field.
- No coverage target. Every metric function has at least one test.

## Boundaries

- **Always:** use read-only Firestore calls in the export (`get` only); drop `email`
  from users; keep thresholds as named constants; run `node --test "analysis/*.test.js"`
  before committing.
- **Ask first:** adding any npm dependency (e.g. a chart or CSV library);
  changing what the app writes to Firestore (e.g. storing question-open time);
  committing any exported data.
- **Never:** write, update or delete in Firestore; commit `tools/export/` or
  `serviceAccountKey.json`; put emails or raw UIDs into slide-facing output
  (`results.json` uses display names, and the UID only as a fallback when a name is missing).

## Success Criteria

- [ ] `node export-data.mjs` finishes, prints the count per collection, and the
      counts match the Firebase console. No Firestore writes happen.
- [ ] `export/raw/users.json` contains no `email` field and no `@`.
- [ ] `tools/export/` is in `.gitignore`.
- [ ] `node analyse.mjs` runs offline and writes `results.json` with a key for each
      of metrics 1–16, and the two CSVs.
- [ ] Every metric respects its threshold, and people/questions below it are excluded.
- [ ] Excluded players and their answers appear nowhere in `results.json` or the
      CSVs, and the run prints exactly the 5 remaining names.
- [ ] Rerunning export + analyse just before Christmas needs no code change.
- [ ] `node --test "analysis/*.test.js"` passes, with at least one test per metric.
- [ ] Spot check: each player's correct answers × 10 is compared with their
      `score`, and any difference is printed. (No user has a `scores` map in the live
      data. `score` is 0–30 points higher for most players because of the
      2025 headstart questions, whose answers are no longer in Firestore. So the
      check prints the difference as "headstart" and does not fail.)

## Out of Scope (Deferred)

- **Category King:** the 2026 questions in Firestore have no `category`. The
  2027 questions in `questions.json` do, so this can come next year.
- **True answer speed:** needs the app to record when the question was opened.
  That's an app change, so it gets its own delta spec.
- **Charts and slides:** V2. Built from `results.json` once the numbers are agreed.
- **Group-vs-group comparison:** groups are exported but not analysed.
- **Scheduled or automatic exports:** one manual run per presentation is enough.

## Decisions (resolved questions)

1. A missed day breaks the correct-answer streak.
2. Stats and awards cover the 5 core players. The excluded names are in
   `tools/excluded.json`. The thresholds stay as written.
3. The range is 2026-01-01 until the export. A re-export is planned shortly before Christmas.
4. Europe/Berlin is used for weekday and hour.
5. The award titles stay as they are. They may be renamed in the presentation itself.
