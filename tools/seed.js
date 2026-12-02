import fs from 'fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const ARTIFACT_ID = process.env.ARTIFACT_ID ?? 'default-app';

const serviceAccount = JSON.parse(fs.readFileSync('./serviceAccountKey.json', 'utf8'));
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

const DRY_RUN = process.argv.includes('--dry');

const questions = JSON.parse(fs.readFileSync('./questions.json', 'utf8'))
    .filter(q => !q.needsReview);           // only upload reviewed/clean ones

const bad = questions.filter(q => !/^\d{4}-\d{2}-\d{2}$/.test(q.id));
if (bad.length) throw new Error(`Invalid ids: ${bad.map(q => q.id)}`);

if (DRY_RUN) {
    console.log(`Would write ${questions.length} questions`);
    process.exit(0);
}

// Firestore batches hold max 500 writes
for (let i = 0; i < questions.length; i += 400) {
    const batch = db.batch();
    for (const { id, data } of questions.slice(i, i + 400)) {
        batch.set(db.doc(`artifacts/${ARTIFACT_ID}/public/data/questions/${id}`), data);
    }
    await batch.commit();
    console.log(`✅ Committed ${Math.min(i + 400, questions.length)}/${questions.length}`);
}