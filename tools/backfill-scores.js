// One-time migration: fills each user's `scores` map (per year, month and week)
// from their correct answers, so the leaderboard periods work for past answers.
// Recalculates from scratch, so it is safe to run more than once.
//
//   cd tools
//   node backfill-scores.js --dry   # print what would be written
//   node backfill-scores.js
import fs from 'fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getPeriodKeys } from '../src/utils/dateUtils.js';

const ARTIFACT_ID = process.env.ARTIFACT_ID ?? 'default-app';
const DRY_RUN = process.argv.includes('--dry');

const serviceAccount = JSON.parse(fs.readFileSync('./serviceAccountKey.json', 'utf8'));
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();
const base = `artifacts/${ARTIFACT_ID}/public/data`;

const answers = await db.collection(`${base}/answers`).where('isCorrect', '==', true).get();
console.log(`${answers.size} correct answers found`);

// userId -> { y2026: 120, m2026_12: 40, w2026_11_30: 10, ... }
const scoresByUser = new Map();
for (const answerDoc of answers.docs) {
    const { userId, questionId } = answerDoc.data();
    if (!userId || !/^\d{4}-\d{2}-\d{2}$/.test(questionId ?? '')) {
        console.warn(`⚠️  Skipping answer ${answerDoc.id}: missing userId or questionId`);
        continue;
    }
    const scores = scoresByUser.get(userId) ?? {};
    for (const key of Object.values(getPeriodKeys(questionId))) {
        scores[key] = (scores[key] ?? 0) + 10;
    }
    scoresByUser.set(userId, scores);
}

let batch = db.batch();
let pending = 0;
let written = 0;
for (const [userId, scores] of scoresByUser) {
    const ref = db.doc(`${base}/users/${userId}`);
    if (!(await ref.get()).exists) {
        console.warn(`⚠️  Skipping ${userId}: no user document`);
        continue;
    }
    if (DRY_RUN) {
        console.log(userId, scores);
        continue;
    }
    batch.update(ref, { scores }); // replaces the whole map with the recalculated one
    written++;
    if (++pending === 400) {
        await batch.commit();
        batch = db.batch();
        pending = 0;
    }
}
if (pending) await batch.commit();

console.log(DRY_RUN ? `Would update ${scoresByUser.size} users` : `✅ Updated ${written} users`);
