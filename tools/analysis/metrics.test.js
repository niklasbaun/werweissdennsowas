import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepare } from './load.js';
import { participation } from './metrics.js';

const raw = () => ({
    meta: { exportedAt: '2026-01-05T12:00:00.000Z' },
    users: [
        { id: 'u1', displayName: 'Alice' },
        { id: 'u2', displayName: 'Bob ' },
        { id: 'u3', displayName: 'Zoe' },
    ],
    questions: ['2025-12-31', '2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05', '2026-01-06']
        .map(id => ({ id, correctAnswer: 'a', options: { a: 'x', b: 'y', c: 'z' }, questionText: id })),
    answers: [
        ['u1', '2025-12-31'], ['u1', '2026-01-01'], ['u1', '2026-01-02'], ['u1', '2026-01-05'],
        ['u2', '2026-01-02'], ['u2', '2026-01-03'],
        ['u3', '2026-01-01'],
    ].map(([userId, questionId]) => ({ userId, questionId, selectedOption: 'a', isCorrect: true, timestamp: `${questionId}T08:00:00Z` })),
});

test('prepare: keeps only the date range up to the export day', () => {
    const data = prepare(raw());
    assert.deepEqual(data.questionDays, ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05']);
    assert.ok(data.answers.every(a => a.questionId >= '2026-01-01'));
});

test('prepare: removes excluded players and their answers, case- and space-insensitive', () => {
    const data = prepare(raw(), { excluded: ['zoe', 'BOB'] });
    assert.deepEqual(data.users.map(u => u.name), ['Alice']);
    assert.ok(data.answers.every(a => a.userId === 'u1'));
});

test('prepare: excludes by user id too', () => {
    assert.deepEqual(prepare(raw(), { excluded: ['u3'] }).users.map(u => u.id), ['u1', 'u2']);
});

test('prepare: fails on an excluded name that matches nobody', () => {
    assert.throws(() => prepare(raw(), { excluded: ['zoe', 'nobody'] }), /nobody/);
});

test('participation: counts days since the first answer, ignoring days before it', () => {
    const [alice, bob] = participation(prepare(raw(), { excluded: ['zoe'] }));
    assert.deepEqual(alice, { name: 'Alice', daysAnswered: 3, firstAnswer: '2026-01-01', possibleDays: 4, share: 0.75 });
    assert.deepEqual(bob, { name: 'Bob', daysAnswered: 2, firstAnswer: '2026-01-02', possibleDays: 3, share: 0.667 });
});
