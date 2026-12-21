// #4 hardest/easiest, #5 nobody right, #6 traps, #7 answer distribution and guess bias.
import { groupBy, qualified, round, MIN_ANSWERS, MIN_QUESTION_ANSWERS } from './metrics.js';

const OPTIONS = ['a', 'b', 'c'];

// Per question: who picked what. Only questions with enough answers to mean something.
export function questionStats({ questions, answers }, { minAnswers = MIN_QUESTION_ANSWERS } = {}) {
    const byQuestion = groupBy(answers, a => a.questionId);
    return questions
        .filter(q => (byQuestion.get(q.id)?.length ?? 0) >= minAnswers)
        .map(q => {
            const list = byQuestion.get(q.id);
            const picks = Object.fromEntries(OPTIONS.map(o => [o, list.filter(a => a.selectedOption === o).length]));
            return {
                id: q.id,
                questionText: q.questionText,
                correctAnswer: q.correctAnswer,
                correctText: q.options?.[q.correctAnswer],
                options: q.options,
                answers: list.length,
                // isCorrect is what people were scored on
                correctShare: round(list.filter(a => a.isCorrect).length / list.length),
                picks,
            };
        });
}

const brief = ({ id, questionText, correctAnswer, correctText, answers, correctShare }) =>
    ({ id, questionText, correctAnswer, correctText, answers, correctShare });

export function hardestEasiest(stats, n = 10) {
    const sorted = [...stats].sort((a, b) => a.correctShare - b.correctShare || b.answers - a.answers);
    return {
        hardest: sorted.slice(0, n).map(brief),
        easiest: sorted.reverse().slice(0, n).map(brief),
    };
}

export const nobodyRight = (stats) => stats.filter(s => s.correctShare === 0).map(brief);

// A wrong option picked more often than the correct one
export function traps(stats) {
    return stats
        .map(s => {
            const [option, count] = Object.entries(s.picks)
                .filter(([o]) => o !== s.correctAnswer)
                .sort((a, b) => b[1] - a[1])[0];
            return { s, option, count };
        })
        .filter(({ s, count }) => count > s.picks[s.correctAnswer])
        .map(({ s, option, count }) => ({
            ...brief(s),
            trapOption: option,
            trapText: s.options?.[option],
            trapShare: round(count / s.answers),
        }))
        .sort((a, b) => b.trapShare - a.trapShare);
}

export function answerDistribution(data, { minAnswers = MIN_ANSWERS } = {}) {
    const correctOf = new Map(data.questions.map(q => [q.id, q.correctAnswer]));
    const share = (list, pred) => list.length ? round(list.filter(pred).length / list.length) : 0;

    const overall = Object.fromEntries(OPTIONS.map(o => [o, data.questions.filter(q => q.correctAnswer === o).length]));

    const perPerson = qualified(data, minAnswers).map(u => {
        const picks = Object.fromEntries(OPTIONS.map(o => [o, share(u.answers, a => a.selectedOption === o)]));
        const favourite = OPTIONS.reduce((best, o) => (picks[o] > picks[best] ? o : best));
        // How often the favourite was actually right on the questions this person answered
        const correctShare = share(u.answers, a => correctOf.get(a.questionId) === favourite);
        return { name: u.name, picks, favourite, pickShare: picks[favourite], correctShare, bias: round(picks[favourite] - correctShare) };
    }).sort((a, b) => b.bias - a.bias);

    return { correctAnswerCounts: overall, perPerson };
}
