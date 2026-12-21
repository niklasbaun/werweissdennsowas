import { test } from 'node:test';
import assert from 'node:assert/strict';
import { make } from './fixture.js';
import { questionStats, hardestEasiest, nobodyRight, traps, answerDistribution } from './questions.js';

const data = make({
    users: ['Alice', 'Bob', 'Cara'],
    correct: { '2026-01-01': 'a', '2026-01-02': 'a', '2026-01-03': 'c', '2026-01-05': 'b' },
    answers: [
        ['Alice', '2026-01-01', 'a'], ['Bob', '2026-01-01', 'a'], ['Cara', '2026-01-01', 'b'], // 2/3 right, no trap
        ['Alice', '2026-01-02', 'a'], ['Bob', '2026-01-02', 'b'], ['Cara', '2026-01-02', 'b'], // trap: b beats a
        ['Alice', '2026-01-03', 'a'], ['Bob', '2026-01-03', 'a'], ['Cara', '2026-01-03', 'b'], // nobody right
        ['Alice', '2026-01-05', 'a'], ['Bob', '2026-01-05', 'a'],                               // only 2 answers
    ],
});
const stats = questionStats(data);

test('questionStats: questions with fewer than 3 answers are left out', () => {
    assert.deepEqual(stats.map(s => s.id), ['2026-01-01', '2026-01-02', '2026-01-03']);
    assert.deepEqual(stats[0].picks, { a: 2, b: 1, c: 0 });
});

test('hardestEasiest: sorted by share of correct answers', () => {
    const { hardest, easiest } = hardestEasiest(stats);
    assert.deepEqual(hardest.map(q => q.id), ['2026-01-03', '2026-01-02', '2026-01-01']);
    assert.equal(easiest[0].id, '2026-01-01');
    assert.equal(easiest[0].correctShare, 0.667);
});

test('nobodyRight: only questions with zero correct answers', () => {
    assert.deepEqual(nobodyRight(stats).map(q => q.id), ['2026-01-03']);
});

test('traps: a wrong option picked more often than the correct one', () => {
    const result = traps(stats);
    assert.deepEqual(result.map(t => [t.id, t.trapOption, t.trapShare]), [
        ['2026-01-02', 'b', 0.667],
        ['2026-01-03', 'a', 0.667],
    ]);
    assert.equal(result[0].trapText, '2026-01-02 B');
});

test('answerDistribution: counts correct options and finds the guess bias', () => {
    const { correctAnswerCounts, perPerson } = answerDistribution(data, { minAnswers: 3 });
    assert.deepEqual(correctAnswerCounts, { a: 2, b: 1, c: 1 });
    // Cara always picks b, which was never right on her questions → strongest bias
    assert.deepEqual([perPerson[0].name, perPerson[0].favourite, perPerson[0].bias], ['Cara', 'b', 1]);
    // Alice always picks a; a was right on 2 of her 4 questions
    assert.deepEqual(perPerson.find(p => p.name === 'Alice'), { name: 'Alice', picks: { a: 1, b: 0, c: 0 }, favourite: 'a', pickShare: 1, correctShare: 0.5, bias: 0.5 });
});
