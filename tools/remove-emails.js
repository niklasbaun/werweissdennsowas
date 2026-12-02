// One-time cleanup: removes the `email` field from all user documents.
// User documents are readable by other players (leaderboard), and the app reads
// email addresses from Firebase Auth, never from Firestore.
//
//   cd tools
//   node remove-emails.js --dry   # count the documents that still have an email
//   node remove-emails.js
import fs from 'fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const ARTIFACT_ID = process.env.ARTIFACT_ID ?? 'default-app';
const DRY_RUN = process.argv.includes('--dry');

const serviceAccount = JSON.parse(fs.readFileSync('./serviceAccountKey.json', 'utf8'));
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

const users = await db.collection(`artifacts/${ARTIFACT_ID}/public/data/users`).get();
const withEmail = users.docs.filter(userDoc => userDoc.get('email') !== undefined);
console.log(`${withEmail.length} of ${users.size} user documents have an email field`);

if (!DRY_RUN) {
    for (let i = 0; i < withEmail.length; i += 400) {
        const batch = db.batch();
        for (const userDoc of withEmail.slice(i, i + 400)) {
            batch.update(userDoc.ref, { email: FieldValue.delete() });
        }
        await batch.commit();
    }
    console.log(`✅ Removed email from ${withEmail.length} documents`);
}
