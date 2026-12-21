// #13 soulmates, #14 lone wolf, #15 head-to-head.
import { pairs, qualified, round, MIN_ANSWERS } from './metrics.js';

export const MIN_SHARED_DAYS = 20;
export const LONE_WOLF_MAX_SHARE = 0.25;

// For each pair of qualified people: their answers on days both answered
function sharedDays(data, minAnswers, minShared) {
    const people = qualified(data, minAnswers)
        .map(u => ({ name: u.name, byDay: new Map(u.answers.map(a => [a.questionId, a])) }));
    return pairs(people)
        .map(([a, b]) => ({
            a: a.name,
            b: b.name,
            days: [...a.byDay.keys()].filter(d => b.byDay.has(d)).map(d => [a.byDay.get(d), b.byDay.get(d)]),
        }))
        .filter(p => p.days.length >= minShared);
}

export function soulmates(data, { minAnswers = MIN_ANSWERS, minShared = MIN_SHARED_DAYS } = {}) {
    return sharedDays(data, minAnswers, minShared)
        .map(({ a, b, days }) => ({
            pair: [a, b],
            sharedDays: days.length,
            sameShare: round(days.filter(([x, y]) => x.selectedOption === y.selectedOption).length / days.length),
        }))
        .sort((x, y) => y.sameShare - x.sameShare);
}

// Correct answers on questions that at most 25% of answerers got right
export function loneWolf(data, stats, { minAnswers = MIN_ANSWERS, maxShare = LONE_WOLF_MAX_SHARE } = {}) {
    const rare = new Set(stats.filter(s => s.correctShare <= maxShare).map(s => s.id));
    return qualified(data, minAnswers)
        .map(u => {
            const hits = u.answers.filter(a => a.isCorrect && rare.has(a.questionId)).map(a => a.questionId);
            return { name: u.name, count: hits.length, questions: hits.sort() };
        })
        .sort((x, y) => y.count - x.count);
}

// On shared days: how often each was right while the other was wrong
export function headToHead(data, { minAnswers = MIN_ANSWERS, minShared = MIN_SHARED_DAYS } = {}) {
    const results = sharedDays(data, minAnswers, minShared).map(({ a, b, days }) => ({
        pair: [a, b],
        sharedDays: days.length,
        wins: {
            [a]: days.filter(([x, y]) => x.isCorrect && !y.isCorrect).length,
            [b]: days.filter(([x, y]) => y.isCorrect && !x.isCorrect).length,
        },
        bothRight: days.filter(([x, y]) => x.isCorrect && y.isCorrect).length,
        bothWrong: days.filter(([x, y]) => !x.isCorrect && !y.isCorrect).length,
    }));

    // matrix[A][B] = "A's wins : B's wins", ready for a table slide
    const matrix = {};
    for (const { pair: [a, b], wins } of results) {
        (matrix[a] ??= {})[b] = `${wins[a]}:${wins[b]}`;
        (matrix[b] ??= {})[a] = `${wins[b]}:${wins[a]}`;
    }
    return { pairs: results, matrix };
}
