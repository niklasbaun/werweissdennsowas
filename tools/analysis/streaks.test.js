import { test } from 'node:test';
import assert from 'node:assert/strict';
import { make } from './fixture.js';
import { streaks } from './streaks.js';

const correct = { '2026-01-01': 'a', '2026-01-02': 'a', '2026-01-03': 'a', '2026-01-05': 'a', '2026-01-06': 'a', '2026-01-07': 'a' };
const data = make({
    users: ['Alice', 'Bob', 'Cara'],
    correct,
    answers: [
        // Alice: wrong on the 3rd, then right until the last day. Sunday the 4th has no question.
        ['Alice', '2026-01-01', 'a'], ['Alice', '2026-01-02', 'a'], ['Alice', '2026-01-03', 'b'],
        ['Alice', '2026-01-05', 'a'], ['Alice', '2026-01-06', 'a'], ['Alice', '2026-01-07', 'a'],
        // Bob: misses the 3rd
        ['Bob', '2026-01-01', 'a'], ['Bob', '2026-01-02', 'a'], ['Bob', '2026-01-05', 'a'],
        ['Cara', '2026-01-01', 'a'],
    ],
});

test('streaks: a wrong answer breaks the correct streak, and a streak can run to the last day', () => {
    const { longestCorrectStreak } = streaks(data, { minAnswers: 2 });
    assert.deepEqual(longestCorrectStreak[0], { name: 'Alice', length: 3, from: '2026-01-05', to: '2026-01-07' });
});

test('streaks: a missed day breaks both streaks', () => {
    const { longestCorrectStreak, longestAttendanceStreak } = streaks(data, { minAnswers: 2 });
    assert.equal(longestCorrectStreak.find(p => p.name === 'Bob').length, 2);
    assert.equal(longestAttendanceStreak.find(p => p.name === 'Bob').length, 2);
});

test('streaks: a day without a question (Sunday) does not break attendance', () => {
    const { longestAttendanceStreak } = streaks(data, { minAnswers: 2 });
    assert.deepEqual(longestAttendanceStreak[0], { name: 'Alice', length: 6, from: '2026-01-01', to: '2026-01-07' });
});

test('streaks: people below the answer threshold are left out', () => {
    const { longestCorrectStreak } = streaks(data, { minAnswers: 2 });
    assert.ok(!longestCorrectStreak.some(p => p.name === 'Cara'));
});
