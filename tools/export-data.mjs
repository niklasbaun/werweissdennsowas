// Read-only dump of the quiz data for the year-in-review analysis (see spec/SPEC-data-export.md).
// Writes plain JSON to export/raw/; timestamps become ISO strings, emails never leave Firestore.
//
//   cd tools
//   node export-data.mjs
import fs from 'fs';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const ARTIFACT_ID = process.env.ARTIFACT_ID ?? 'default-app';
const OUT_DIR = './export/raw';

// Whitelist instead of deleting `email`, so any future private field stays out too
const USER_FIELDS = ['displayName', 'score', 'scores', 'createdAt'];

const serviceAccount = JSON.parse(fs.readFileSync('./serviceAccountKey.json', 'utf8'));
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();
const base = `artifacts/${ARTIFACT_ID}/public/data`;

// Firestore Timestamps → ISO strings, recursively
const plain = (value) => {
    if (value instanceof Timestamp) return value.toDate().toISOString();
    if (Array.isArray(value)) return value.map(plain);
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
    }
    return value;
};

const pick = (data, fields) =>
    Object.fromEntries(fields.filter(f => f in data).map(f => [f, data[f]]));

const dump = async (name, shape = (data) => data) => {
    const snap = await db.collection(`${base}/${name}`).get();
    const docs = snap.docs.map(d => ({ id: d.id, ...plain(shape(d.data())) }));
    fs.writeFileSync(`${OUT_DIR}/${name}.json`, JSON.stringify(docs, null, 2));
    console.log(`${name}: ${docs.length}`);
};

fs.mkdirSync(OUT_DIR, { recursive: true });
await dump('users', (data) => pick(data, USER_FIELDS));
await dump('answers');
await dump('questions');
await dump('groups');
fs.writeFileSync(`${OUT_DIR}/meta.json`, JSON.stringify({ exportedAt: new Date().toISOString(), artifactId: ARTIFACT_ID }, null, 2));
console.log(`✅ Written to ${OUT_DIR}`);
