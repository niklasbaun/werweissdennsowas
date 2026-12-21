import { test } from 'node:test';
import assert from 'node:assert/strict';
import { make, days } from './fixture.js';
import { answerMinutes, clock, weekdayOf, weekdayStrength, monthlyForm, answerTimes, accuracyByHour } from './time.js';

test('answerMinutes: Berlin time on both sides of the DST change', () => {
    assert.equal(answerMinutes('2026-03-28T08:00:00Z', '2026-03-28'), 9 * 60);   // CET, UTC+1
    assert.equal(answerMinutes('2026-03-29T08:00:00Z', '2026-03-29'), 10 * 60);  // CEST, UTC+2
    assert.equal(answerMinutes('2026-10-25T08:00:00Z', '2026-10-25'), 9 * 60);   // back to CET
});

test('answerMinutes: after local midnight, the previous day\'s question counts as 24:xx', () => {
    assert.equal(answerMinutes('2026-03-28T23:30:00Z', '2026-03-28'), 24 * 60 + 30);
    assert.equal(clock(24 * 60 + 30), '00:30');
});

test('weekdayOf: uses the question date', () => {
    assert.equal(weekdayOf('2026-01-05'), 'Monday');
    assert.equal(weekdayOf('2026-01-10'), 'Saturday');
});

test('weekdayStrength: best and worst weekday, only weekdays with enough answers', () => {
    // Mondays 5-26 Jan + 2 Feb: all right. Tuesdays 6 Jan - 3 Feb: all wrong. One Wednesday (too few).
    const mondays = ['2026-01-05', '2026-01-12', '2026-01-19', '2026-01-26', '2026-02-02'];
    const tuesdays = ['2026-01-06', '2026-01-13', '2026-01-20', '2026-01-27', '2026-02-03'];
    const correct = Object.fromEntries([...mondays, ...tuesdays, '2026-01-07'].map(d => [d, 'a']));
    const data = make({
        users: ['Alice'],
        correct,
        answers: [...mondays.map(d => ['Alice', d, 'a']), ...tuesdays.map(d => ['Alice', d, 'b']), ['Alice', '2026-01-07', 'a']],
    });
    const [alice] = weekdayStrength(data, { minAnswers: 1 });
    assert.equal(alice.best, 'Monday');
    assert.equal(alice.worst, 'Tuesday');
    assert.equal(alice.gap, 1);
    assert.deepEqual(alice.days.map(d => d.weekday), ['Monday', 'Tuesday']);
});

test('monthlyForm: most improved and best/worst month, skipping thin months', () => {
    const jan = days('2026-01-01', 10);
    const feb = days('2026-02-01', 10);
    const mar = days('2026-03-01', 3); // too few answers
    const correct = Object.fromEntries([...jan, ...feb, ...mar].map(d => [d, 'a']));
    const data = make({
        users: ['Alice'],
        correct,
        answers: [
            ...jan.map((d, i) => ['Alice', d, i < 3 ? 'a' : 'b']), // 30%
            ...feb.map((d, i) => ['Alice', d, i < 8 ? 'a' : 'b']), // 80%
            ...mar.map(d => ['Alice', d, 'b']),                     // 0%, too few to count
        ],
    });
    const { mostImproved, bestWorstMonth } = monthlyForm(data, { minAnswers: 1 });
    assert.equal(mostImproved[0].change, 0.5);
    assert.equal(bestWorstMonth[0].best.month, '2026-02');
    assert.equal(bestWorstMonth[0].worst.month, '2026-01');
});

test('answerTimes and accuracyByHour: medians in Berlin time', () => {
    const correct = { '2026-01-01': 'a', '2026-01-02': 'a', '2026-01-03': 'a' };
    const data = make({
        users: ['Early', 'Late'],
        correct,
        answers: [
            ['Early', '2026-01-01', 'a', '05:00Z'], ['Early', '2026-01-02', 'a', '06:00Z'], ['Early', '2026-01-03', 'b', '07:00Z'],
            ['Late', '2026-01-01', 'b', '20:00Z'], ['Late', '2026-01-02', 'a', '21:00Z'], ['Late', '2026-01-03', 'a', '2026-01-03T23:30:00Z'],
        ],
    });
    const { earlyBird, nightOwl } = answerTimes(data, { minAnswers: 1 });
    assert.deepEqual([earlyBird.name, earlyBird.medianTime], ['Early', '07:00']);
    assert.deepEqual([nightOwl.name, nightOwl.medianTime], ['Late', '22:00']);
    const hours = accuracyByHour(data);
    assert.deepEqual(hours.find(h => h.hour === 6), { hour: 6, answers: 1, accuracy: 1 });
    assert.deepEqual(hours.find(h => h.hour === 0), { hour: 0, answers: 1, accuracy: 1 }); // 00:30 local
});
