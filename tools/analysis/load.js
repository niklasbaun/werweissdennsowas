// Turns the raw export into the clean data every metric works on:
// date range applied, excluded players and their answers removed, names attached.
import fs from 'fs';

export const RANGE_START = '2026-01-01';

export function readRaw(dir) {
    const read = (name) => JSON.parse(fs.readFileSync(`${dir}/${name}.json`, 'utf8'));
    return {
        meta: read('meta'),
        users: read('users'),
        answers: read('answers'),
        questions: read('questions'),
    };
}

const norm = (s) => String(s ?? '').trim().toLowerCase();

// `excluded` holds display names or user ids. An entry matching nobody is a typo
// or a rename, and would silently let someone into the awards, so it fails.
export function prepare(raw, { excluded = [], from = RANGE_START } = {}) {
    const to = raw.meta.exportedAt.slice(0, 10);

    const unmatched = excluded.filter(e => !raw.users.some(u => u.id === e || norm(u.displayName) === norm(e)));
    if (unmatched.length) {
        const names = raw.users.map(u => u.displayName.trim()).join(', ');
        throw new Error(`Excluded names match no user: ${unmatched.join(', ')}. Users are: ${names}`);
    }
    const isExcluded = (u) => excluded.some(e => u.id === e || norm(u.displayName) === norm(e));

    const users = raw.users
        .filter(u => !isExcluded(u))
        .map(u => ({ id: u.id, name: u.displayName.trim() || u.id, score: u.score ?? 0 }));
    const userIds = new Set(users.map(u => u.id));

    const inRange = (day) => day >= from && day <= to;
    const questions = raw.questions
        .filter(q => inRange(q.id))
        .map(({ id, correctAnswer, options, questionText }) => ({ id, correctAnswer, options, questionText }))
        .sort((a, b) => a.id.localeCompare(b.id));

    const answers = raw.answers
        .filter(a => userIds.has(a.userId) && inRange(a.questionId))
        .map(({ userId, questionId, selectedOption, isCorrect, timestamp }) =>
            ({ userId, questionId, selectedOption, isCorrect, timestamp }));

    return {
        from,
        to,
        users,
        answers,
        questions,
        // Days that had a question (there is none on Sundays); streaks run over these
        questionDays: questions.map(q => q.id),
        droppedUsers: raw.users.length - users.length,
    };
}
