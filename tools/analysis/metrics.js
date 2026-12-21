// Shared helpers and thresholds for the metrics in spec/SPEC-data-export.md. No I/O.

export const MIN_ANSWERS = 20;          // per person, for any per-person ranking
export const MIN_QUESTION_ANSWERS = 3;  // per question, for question stats

export const round = (x, digits = 3) => Math.round(x * 10 ** digits) / 10 ** digits;

export const groupBy = (list, key) => {
    const map = new Map();
    for (const item of list) {
        const k = key(item);
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(item);
    }
    return map;
};

export const byUser = (answers) => groupBy(answers, a => a.userId);

export const accuracy = (answers) =>
    answers.length ? round(answers.filter(a => a.isCorrect).length / answers.length) : 0;

// Users with enough answers to be ranked, each with their own answers attached
export const qualified = ({ users, answers }, minAnswers = MIN_ANSWERS) => {
    const grouped = byUser(answers);
    return users
        .map(u => ({ ...u, answers: grouped.get(u.id) ?? [] }))
        .filter(u => u.answers.length >= minAnswers);
};

// Every unordered pair of items
export const pairs = (list) => list.flatMap((a, i) => list.slice(i + 1).map(b => [a, b]));

// #3: days answered, and share of question days since the person's first answer
export function participation({ users, answers, questionDays }) {
    const grouped = byUser(answers);
    return users
        .map(u => {
            const days = (grouped.get(u.id) ?? []).map(a => a.questionId).sort();
            const first = days[0] ?? null;
            const possible = first ? questionDays.filter(d => d >= first).length : 0;
            return {
                name: u.name,
                daysAnswered: days.length,
                firstAnswer: first,
                possibleDays: possible,
                share: possible ? round(days.length / possible) : 0,
            };
        })
        .sort((a, b) => b.daysAnswered - a.daysAnswered);
}
