import { test } from 'node:test';
import assert from 'node:assert/strict';
import { make, days } from './fixture.js';
import { questionStats } from './questions.js';
import { soulmates, loneWolf, headToHead } from './people.js';

const d = days('2026-01-01', 4);
const data = make({
    users: ['Alice', 'Bob', 'Cara', 'Dan'],
    correct: Object.fromEntries(d.map(x => [x, 'a'])),
    answers: [
        // Alice and Bob always pick the same; Cara differs; Dan answers only once
        ...d.map((x, i) => ['Alice', x, i === 0 ? 'a' : 'b']),
        ...d.map((x, i) => ['Bob', x, i === 0 ? 'a' : 'b']),
        ...d.map((x, i) => ['Cara', x, i === 0 ? 'b' : 'a']),
        ['Dan', d[0], 'a'],
    ],
});

test('soulmates: share of shared days with the same option', () => {
    const result = soulmates(data, { minAnswers: 2, minShared: 2 });
    assert.deepEqual(result[0], { pair: ['Alice', 'Bob'], sharedDays: 4, sameShare: 1 });
    assert.equal(result.at(-1).sameShare, 0);
    assert.ok(!result.some(p => p.pair.includes('Dan')));
});

test('soulmates: pairs with too few shared days are left out', () => {
    assert.deepEqual(soulmates(data, { minAnswers: 2, minShared: 5 }), []);
});

test('loneWolf: correct answers on questions at most 25% got right', () => {
    // Days 2-4: only Cara is right (1 of 3 = 33%) → not rare enough at 25%; rare at 34%
    const stats = questionStats(data);
    assert.equal(loneWolf(data, stats, { minAnswers: 2 })[0].count, 0);
    const [top] = loneWolf(data, stats, { minAnswers: 2, maxShare: 0.34 });
    assert.deepEqual([top.name, top.count], ['Cara', 3]);
});

test('headToHead: wins when one is right and the other wrong, plus a matrix', () => {
    const { pairs, matrix } = headToHead(data, { minAnswers: 2, minShared: 2 });
    const aliceCara = pairs.find(p => p.pair.join() === 'Alice,Cara');
    assert.deepEqual(aliceCara.wins, { Alice: 1, Cara: 3 });
    assert.equal(aliceCara.bothRight + aliceCara.bothWrong, 0);
    assert.equal(matrix.Cara.Alice, '3:1');
    assert.equal(matrix.Alice.Cara, '1:3');
});
