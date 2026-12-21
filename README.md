# Wer weiß denn sowas?

A daily quiz app in German. Every day there is one new multiple-choice question. Players answer it once, earn points for a correct answer and compete on a shared leaderboard.

Live web version: https://niklasbaun.github.io/werweissdennsowas

## Features

- **One question per day.** The question is chosen by the current UTC date, and a countdown shows the time left until the next one at midnight UTC.
- **One answer per user.** A correct answer is worth **+10 points**. After answering, players see the correct option and how the community voted, as percentages.
- **Leaderboard** ranking players by score for all time, this week, this month or this year.
- **Groups** with invite codes: create a group or join one in Settings, then compare scores with just its members on the leaderboard.
- **Accounts** with email and password: sign up, log in and reset a forgotten password (Firebase Auth).
- **Settings** to change account details and password, manage groups, and schedule a daily reminder notification on mobile.
- **Android and iOS apps** built from the same code with Capacitor.

## Tech stack

| Area | Technology |
|---|---|
| Frontend | React 19, React Router (`HashRouter`), Vite, Tailwind CSS |
| Backend | Firebase Authentication and Cloud Firestore |
| Mobile | Capacitor 8 (Android, iOS), `@capacitor/local-notifications` |
| Hosting | GitHub Pages (`gh-pages`) |

## Project structure

```
src/
  App.jsx                 Routes, protected and public route guards
  hooks/firebaseConfig.js Firebase setup, exports auth, db and ARTIFACT_ID
  pages/
    LoginPage.jsx         Login and password reset
    SignUpPage.jsx        Registration
    QuestionsPage.jsx     Daily question, countdown, results and vote stats
    LeaderboardPage.jsx   Ranking for everyone or one group, per period
    SettingsPage.jsx      Account settings and daily reminder
  components/
    GroupsSection.jsx     Create, join and leave groups (part of Settings)
  utils/
    dateUtils.js          Today's question ID, date text, score period keys
    groups.js             Group functions: create, join, leave, load
tools/
  extract.mjs             Reads questions from the photos into questions.json
  rename-scans.mjs        Sorts calendar photos and names them by date
  seed.js                 Uploads questions to Firestore
  backfill-scores.js      One-time fill of per-period scores from past answers
  remove-emails.js        One-time removal of stored email addresses from user documents
  export-data.mjs         Read-only Firestore export for the year-in-review
  analyse.mjs             Year-in-review numbers, awards and CSVs from the export
  christmas.mjs           Christmas release: checks, merge, deploy, migrations, review
firestore.rules           Firestore security rules
android/, ios/            Capacitor native projects
```

## Data model

All data is stored in Firestore under `artifacts/{ARTIFACT_ID}/public/data/`:

| Collection | Document ID | Contents |
|---|---|---|
| `questions` | `YYYY-MM-DD` | `questionText`, `options` (`a`, `b`, `c`), `correctAnswer`, `explanation` |
| `answers` | `{YYYY-MM-DD}_{uid}` | `userId`, `questionId`, `selectedOption`, `isCorrect`, `timestamp` |
| `users` | `{uid}` | `displayName`, `score` (all time), `scores` (per period), `groups` (invite codes) |
| `groups` | invite code, e.g. `K7XQ2M` | `name`, `createdBy`, `createdAt`, `members` (user IDs) |

`ARTIFACT_ID` defaults to `default-app`.

**Period scores.** A correct answer adds 10 points to `score` and to three entries of the `scores` map: the year, the month and the week (named after its Monday, in UTC). For example, an answer on 2 December 2026 adds to `y2026`, `m2026_12` and `w2026_11_30`. This lets the leaderboard ask Firestore for the top 10 of a period without loading every answer.

**Groups.** The invite code is the group's document ID. Anyone signed in who knows a code can open and join that group, but groups cannot be listed. See `firestore.rules`.

**Security rules.** `firestore.rules` holds the rules the app expects. Publish them in the Firebase console under Firestore Database → Rules.

## Getting started

Requirements: Node.js 20 or later and npm.

```bash
npm install
npm run dev       # start the dev server
npm run build     # production build into dist/
npm run preview   # serve the production build locally
npm run lint
```

The Firebase project is configured in `src/hooks/firebaseConfig.js`. To use your own project, replace the config there.

## Deployment

### Web (GitHub Pages)

```bash
npm run deploy    # builds, then publishes dist/ to the gh-pages branch
```

### Mobile (Capacitor)

```bash
npm run build
npx cap sync          # copy dist/ and plugins into the native projects
npx cap open android  # or: npx cap open ios
```

Then build and run from Android Studio or Xcode. The app ID is `com.niklasbaun.dailyquiz`.

## Migrating existing scores

Users who answered before per-period scores existed need a one-time backfill. With `tools/serviceAccountKey.json` in place:

```bash
cd tools
node backfill-scores.js --dry   # show the scores it would write
node backfill-scores.js
```

It recalculates every user's `scores` map from their correct answers, so it is safe to run again.

## Year-in-review

```bash
cd tools
node export-data.mjs   # Firestore → export/raw/ (read-only, without emails)
node analyse.mjs       # → export/results.json, answers.csv, per-person.csv
```

`tools/excluded.json` lists the display names to leave out, as a JSON array (`[]` for nobody). It is not committed.

`tools/export/` holds player data and is not committed. The metrics are defined in `spec/SPEC-data-export.md`.

## Christmas release

```bash
cd tools
node christmas.mjs        # rehearsal: checks, build and dry runs, publishes nothing
node christmas.mjs --go   # merge to master, deploy, fill period scores, remove emails, year-in-review
```

## Adding questions

The questions come from a printed German quiz calendar (2027). Each page has the question on the front and the answer with an explanation on the back. There is one page per weekday; Saturday and Sunday share one page. Its question is used on Saturday, and Sunday has no question.

All commands run in `tools/`, which needs a `.env` file:

```
BASE_URL=https://chat-ai.academiccloud.de/v1
API_KEY=...
MODEL=qwen3.5-397b-a17b
ARTIFACT_ID=default-app
```

`MODEL` must accept images. The `/models` endpoint lists each model's input types.

### 1. Photograph and sort

Photograph every page of a month in calendar order, front first, then back. Put the photos in a folder whose name starts with the month number, such as `01_Jan`. Then copy them into `tools/scans/` with names by date:

```bash
node rename-scans.mjs "C:/.../WWDS/01_Jan" 2027 --dry   # show which photo becomes which date
node rename-scans.mjs "C:/.../WWDS/01_Jan" 2027
```

The order comes from the capture time at the start of each phone filename. The script stops without copying if the number of photos is not exactly two per page. The originals are not changed, and `scans/manifest.json` records which photo became which date.

### 2. Extract the questions

```bash
node --env-file=.env extract.mjs --limit=1   # test with one page
node --env-file=.env extract.mjs             # all new pages
```

The model reads both sides of each page into `questions.json`. A page is marked `needsReview` when:

- a field is missing or unreadable (`??`),
- the day printed on the front is not the expected date, or the category differs between front and back, which means the photos are out of order,
- the answer text on the back does not match the correct option.

Fix those entries by hand and delete their `needsReview` field. Later runs only read new pages and pages still marked `needsReview`. `--redo` reads every page again and overwrites your fixes.

### 3. Upload to Firestore

Put a Firebase service account key in `tools/serviceAccountKey.json`, then run:

```bash
node --env-file=.env seed.js --dry   # show how many questions would be written
node --env-file=.env seed.js         # upload
```

Entries still marked `needsReview` are skipped. Writes are batched, 400 per batch.

> **Never commit secrets.** `tools/.env` and `tools/serviceAccountKey.json` are listed in `.gitignore`. Keep them out of the repository.
