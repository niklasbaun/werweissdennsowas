// #8 weekday strength, #9 most improved, #10 best/worst month, #11 early bird/night owl, #12 accuracy by hour.
// Clock times are Europe/Berlin; the question day itself is UTC, like the app.
import { accuracy, groupBy, qualified, round, MIN_ANSWERS } from './metrics.js';

export const MIN_WEEKDAY_ANSWERS = 5;
export const MIN_MONTH_ANSWERS = 10;
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const berlin = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

// Minutes after local midnight of the question's day. An answer after local midnight
// to the previous day's question gives 24:xx, so it counts as late, not early.
export function answerMinutes(timestamp, questionId) {
    const p = Object.fromEntries(berlin.formatToParts(new Date(timestamp)).map(x => [x.type, x.value]));
    const minutes = Number(p.hour) * 60 + Number(p.minute);
    return `${p.year}-${p.month}-${p.day}` > questionId ? minutes + 24 * 60 : minutes;
}

export const clock = (minutes) =>
    `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(Math.round(minutes % 60)).padStart(2, '0')}`;

export const weekdayOf = (day) => WEEKDAYS[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7];

const median = (xs) => {
    const s = [...xs].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

export function weekdayStrength(data, { minAnswers = MIN_ANSWERS, minPerDay = MIN_WEEKDAY_ANSWERS } = {}) {
    return qualified(data, minAnswers)
        .map(u => {
            const days = [...groupBy(u.answers, a => weekdayOf(a.questionId))]
                .filter(([, list]) => list.length >= minPerDay)
                .map(([weekday, list]) => ({ weekday, answers: list.length, accuracy: accuracy(list) }))
                .sort((a, b) => WEEKDAYS.indexOf(a.weekday) - WEEKDAYS.indexOf(b.weekday));
            if (!days.length) return null;
            const byAcc = [...days].sort((a, b) => b.accuracy - a.accuracy);
            const best = byAcc[0];
            const worst = byAcc.at(-1);
            return { name: u.name, best: best.weekday, worst: worst.weekday, gap: round(best.accuracy - worst.accuracy), days };
        })
        .filter(Boolean)
        .sort((a, b) => b.gap - a.gap);
}

// #9 and #10: accuracy per month, among months with enough answers
export function monthlyForm(data, { minAnswers = MIN_ANSWERS, minPerMonth = MIN_MONTH_ANSWERS } = {}) {
    const people = qualified(data, minAnswers).map(u => {
        const months = [...groupBy(u.answers, a => a.questionId.slice(0, 7))]
            .filter(([, list]) => list.length >= minPerMonth)
            .map(([month, list]) => ({ month, answers: list.length, accuracy: accuracy(list) }))
            .sort((a, b) => a.month.localeCompare(b.month));
        return { name: u.name, months };
    }).filter(p => p.months.length);

    const bestWorstMonth = people.map(({ name, months }) => {
        const byAcc = [...months].sort((a, b) => b.accuracy - a.accuracy);
        return { name, best: byAcc[0], worst: byAcc.at(-1), months };
    });

    const mostImproved = people
        .filter(p => p.months.length >= 2)
        .map(({ name, months }) => ({
            name,
            first: months[0],
            last: months.at(-1),
            change: round(months.at(-1).accuracy - months[0].accuracy),
        }))
        .sort((a, b) => b.change - a.change);

    return { mostImproved, bestWorstMonth };
}

export function answerTimes(data, { minAnswers = MIN_ANSWERS } = {}) {
    const people = qualified(data, minAnswers)
        .map(u => {
            const m = median(u.answers.map(a => answerMinutes(a.timestamp, a.questionId)));
            return { name: u.name, medianMinutes: m, medianTime: clock(m) };
        })
        .sort((a, b) => a.medianMinutes - b.medianMinutes);
    return { earlyBird: people[0] ?? null, nightOwl: people.at(-1) ?? null, perPerson: people };
}

// #12: overall accuracy per local hour. "Fast" can only mean early in the day,
// because the app doesn't record when the question was opened.
export function accuracyByHour({ answers }) {
    return [...groupBy(answers, a => Math.floor(answerMinutes(a.timestamp, a.questionId) / 60) % 24)]
        .map(([hour, list]) => ({ hour, answers: list.length, accuracy: accuracy(list) }))
        .sort((a, b) => a.hour - b.hour);
}
