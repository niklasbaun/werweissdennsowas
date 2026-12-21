// #1 longest correct streak, #2 longest attendance streak.
// Streaks run over question days, so Sundays (no question) don't break them.
import { qualified, MIN_ANSWERS } from './metrics.js';

export function longestRun(questionDays, hit) {
    let best = { length: 0, from: null, to: null };
    let run = 0;
    questionDays.forEach((day, i) => {
        run = hit(day) ? run + 1 : 0;
        if (run > best.length) best = { length: run, from: questionDays[i - run + 1], to: day };
    });
    return best;
}

export function streaks(data, { minAnswers = MIN_ANSWERS } = {}) {
    const people = qualified(data, minAnswers).map(u => {
        const answered = new Set(u.answers.map(a => a.questionId));
        const correct = new Set(u.answers.filter(a => a.isCorrect).map(a => a.questionId));
        return {
            name: u.name,
            correct: longestRun(data.questionDays, d => correct.has(d)),
            attendance: longestRun(data.questionDays, d => answered.has(d)),
        };
    });
    const ranked = (key) => people
        .map(p => ({ name: p.name, ...p[key] }))
        .sort((a, b) => b.length - a.length);
    return { longestCorrectStreak: ranked('correct'), longestAttendanceStreak: ranked('attendance') };
}
