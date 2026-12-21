// Test data in the shape `prepare` returns, without going through the raw export.
//   correct: { '2026-01-01': 'a', ... }   one question per day
//   answers: [['Alice', '2026-01-01', 'a', '08:00Z'], ...]   time is optional, UTC by default
export function make({ users, correct, answers }) {
    const questions = Object.keys(correct).sort().map(id => ({
        id,
        correctAnswer: correct[id],
        options: { a: `${id} A`, b: `${id} B`, c: `${id} C` },
        questionText: `Q ${id}`,
    }));
    return {
        users: users.map(name => ({ id: name, name, score: 0 })),
        questions,
        questionDays: questions.map(q => q.id),
        answers: answers.map(([userId, questionId, selectedOption, time = '08:00Z']) => ({
            userId,
            questionId,
            selectedOption,
            isCorrect: correct[questionId] === selectedOption,
            timestamp: time.includes('T') ? time : `${questionId}T${time.replace('Z', ':00Z')}`,
        })),
    };
}

// n consecutive dates starting at `from`
export const days = (from, n) => Array.from({ length: n }, (_, i) => {
    const d = new Date(`${from}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
});
