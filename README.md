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
  extract.mjs             Turns calendar page scans into question JSON
  seed.js                 Uploads questions to Firestore
  backfill-scores.js      One-time fill of per-period scores from past answers
  remove-emails.js        One-time removal of stored email addresses from user documents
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

## Adding questions

The questions come from a printed German quiz calendar. Each page has the question on the front and the answer with an explanation on the back.

### 1. Extract questions from scans

Put the scans in `tools/scans/`, named `YYYY-MM-DD_front.jpg` and `YYYY-MM-DD_back.jpg`. Then create `tools/.env` with the settings for an OpenAI-compatible API that has a vision model:

```
BASE_URL=https://your-endpoint/v1
API_KEY=...
MODEL=...
```

Then run:

```bash
cd tools
node --env-file=.env extract.mjs
```

The script sends both sides of each page to the model and checks the JSON that comes back. Entries with missing fields, an invalid answer key or unreadable parts (`??`) are marked `needsReview`. Check and fix those entries by hand before uploading.

### 2. Upload to Firestore

Put a Firebase service account key in `tools/serviceAccountKey.json` and the reviewed questions in `tools/questions.json`. Then run:

```bash
cd tools
node seed.js --dry   # show how many questions would be written
node seed.js         # upload
```

Entries still marked `needsReview` are skipped. Writes are batched, 400 per batch.

> **Never commit secrets.** `tools/.env` and `tools/serviceAccountKey.json` are listed in `.gitignore`. Keep them out of the repository.
