import { arrayRemove, arrayUnion, doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, ARTIFACT_ID } from '../hooks/firebaseConfig.js';

// Groups live at groups/{inviteCode}: the invite code is the document ID.
// Each group stores its members; each user stores the codes of their groups.

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
const CODE_LENGTH = 6;

export const groupRef = (code) => doc(db, 'artifacts', ARTIFACT_ID, 'public', 'data', 'groups', code);
export const userRef = (uid) => doc(db, 'artifacts', ARTIFACT_ID, 'public', 'data', 'users', uid);

export const normalizeCode = (code) => code.trim().toUpperCase().replace(/\s+/g, '');

function randomCode() {
    const values = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
    return Array.from(values, v => CODE_ALPHABET[v % CODE_ALPHABET.length]).join('');
}

export async function createGroup(uid, name) {
    const trimmed = name.trim();
    if (!trimmed) throw new Error('Bitte gib einen Gruppennamen ein.');
    if (trimmed.length > 40) throw new Error('Der Gruppenname darf höchstens 40 Zeichen lang sein.');

    for (let attempt = 0; attempt < 5; attempt++) {
        const code = randomCode();
        if ((await getDoc(groupRef(code))).exists()) continue;

        const batch = writeBatch(db);
        batch.set(groupRef(code), {
            name: trimmed,
            createdBy: uid,
            createdAt: serverTimestamp(),
            members: [uid]
        });
        batch.set(userRef(uid), { groups: arrayUnion(code) }, { merge: true });
        await batch.commit();
        return code;
    }
    throw new Error('Es konnte kein Einladungscode erzeugt werden. Bitte versuche es erneut.');
}

export async function joinGroup(uid, rawCode) {
    const code = normalizeCode(rawCode);
    if (code.length !== CODE_LENGTH) throw new Error(`Der Einladungscode hat ${CODE_LENGTH} Zeichen.`);

    const snap = await getDoc(groupRef(code));
    if (!snap.exists()) throw new Error('Es gibt keine Gruppe mit diesem Code.');
    if (snap.data().members?.includes(uid)) throw new Error('Du bist bereits in dieser Gruppe.');

    const batch = writeBatch(db);
    batch.update(groupRef(code), { members: arrayUnion(uid) });
    batch.set(userRef(uid), { groups: arrayUnion(code) }, { merge: true });
    await batch.commit();
    return snap.data().name;
}

export async function leaveGroup(uid, code) {
    const batch = writeBatch(db);
    batch.update(groupRef(code), { members: arrayRemove(uid) });
    batch.set(userRef(uid), { groups: arrayRemove(code) }, { merge: true });
    await batch.commit();
}

// Loads name and member count of each group code; groups that no longer exist are skipped.
export async function loadGroups(codes) {
    const snaps = await Promise.all(codes.map(code => getDoc(groupRef(code))));
    return snaps
        .filter(snap => snap.exists())
        .map(snap => ({ code: snap.id, name: snap.data().name, memberCount: snap.data().members?.length ?? 0 }))
        .sort((a, b) => a.name.localeCompare(b.name, 'de'));
}
