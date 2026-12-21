import { test } from 'node:test';
import assert from 'node:assert/strict';
import { make, days } from './fixture.js';
import { questionStats } from './questions.js';
import { awards, trapVictims } from './awards.js';
import { toCsv } from './csv.js';

test('trapVictims: counts wrong options more popular than the correct one, including tied traps', () => {
    const [d1, d2] = days('2026-01-01', 2);
    const data = make({
        users: ['Alice', 'Bob', 'Cara', 'Dan', 'Eve'],
        correct: { [d1]: 'a', [d2]: 'a' },
        answers: [
            // Day 1: b and c tie at 2, both beat a. Day 2: b has 1 vote, no more than a.
            ['Alice', d1, 'b'], ['Bob', d1, 'b'], ['Cara', d1, 'c'], ['Dan', d1, 'c'], ['Eve', d1, 'a'],
            ['Alice', d2, 'b'], ['Bob', d2, 'a'], ['Cara', d2, 'a'],
        ],
    });
    const counts = Object.fromEntries(trapVictims(data, questionStats(data), { minAnswers: 1 }).map(p => [p.name, p.count]));
    assert.deepEqual(counts, { Alice: 1, Bob: 1, Cara: 1, Dan: 1, Eve: 0 });
});

const base = {
    longestCorrectStreak: [
        { name: 'Alice', length: 5, from: 'x', to: 'y' },
        { name: 'Bob', length: 5, from: 'v', to: 'w' },
        { name: 'Cara', length: 2, from: 'x', to: 'y' },
    ],
    participation: [{ name: 'Alice', daysAnswered: 9, possibleDays: 10 }],
    loneWolf: [{ name: 'Alice', count: 0 }],
    trapVictims: [{ name: 'Bob', count: 3 }],
    mostImproved: [{ name: 'Alice', change: -0.1, first: { month: 'm1', accuracy: 0.5 }, last: { month: 'm2', accuracy: 0.4 } }],
    answerTimes: { perPerson: [
        { name: 'Alice', medianMinutes: 480, medianTime: '08:00' },
        { name: 'Bob', medianMinutes: 900, medianTime: '15:00' },
    ] },
    soulmates: [],
    answerDistribution: { perPerson: [{ name: 'Bob', favourite: 'c', pickShare: 0.5, correctShare: 0.3, bias: 0.2 }] },
};

test('awards: ties list every winner, early bird is the lowest time', () => {
    const a = awards(base);
    assert.deepEqual(a.streakMaster.winners, ['Alice', 'Bob']);
    assert.equal(a.streakMaster.value, 5);
    assert.deepEqual(a.earlyBird.winners, ['Alice']);
    assert.deepEqual(a.nightOwl.winners, ['Bob']);
    assert.equal(a.optionFan.title, 'The "c" Fan');
});

test('awards: nobody wins with zero, negative or missing values', () => {
    const a = awards(base);
    for (const key of ['loneWolf', 'mostImproved', 'soulmates']) {
        assert.deepEqual([a[key].winners, a[key].value], [[], null], key);
    }
});

test('toCsv: BOM, semicolons, decimal comma and quoting', () => {
    assert.equal(toCsv([{ name: 'Jörg', text: 'a; "b"', share: 12.5 }]),
        '﻿name;text;share\r\nJörg;"a; ""b""";12,5\r\n');
});
