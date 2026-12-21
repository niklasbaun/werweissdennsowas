// Year-in-review numbers from the local export (see spec/SPEC-data-export.md).
//
//   cd tools
//   node export-data.mjs   # first, or again for fresher data
//   node analyse.mjs
import fs from 'fs';
import { readRaw, prepare } from './analysis/load.js';
import { participation } from './analysis/metrics.js';
import { streaks } from './analysis/streaks.js';
import { questionStats, hardestEasiest, nobodyRight, traps, answerDistribution } from './analysis/questions.js';
import { weekdayStrength, monthlyForm, answerTimes, accuracyByHour } from './analysis/time.js';
import { soulmates, loneWolf, headToHead } from './analysis/people.js';
import { awards, trapVictims } from './analysis/awards.js';
import { accuracy, byUser } from './analysis/metrics.js';
import { toCsv } from './analysis/csv.js';

// Display names (any case/spacing) or user ids left out of all stats and awards
// JSON array, kept out of git because the repo is public
const EXCLUDED = JSON.parse(fs.readFileSync('./excluded.json', 'utf8'));

const data = prepare(readRaw('./export/raw'), { excluded: EXCLUDED });
console.log(`Range ${data.from} – ${data.to}: ${data.questionDays.length} question days, ${data.answers.length} answers`);
console.log(`Players (${data.users.length}): ${data.users.map(u => u.name).join(', ')}`);

const stats = questionStats(data);
const results = {
    range: { from: data.from, to: data.to, questionDays: data.questionDays.length },
    players: data.users.map(u => u.name),
    ...streaks(data),                             // #1, #2
    participation: participation(data),           // #3
    ...hardestEasiest(stats),                     // #4
    nobodyRight: nobodyRight(stats),              // #5
    traps: traps(stats),                          // #6
    answerDistribution: answerDistribution(data), // #7
    weekdayStrength: weekdayStrength(data),       // #8
    ...monthlyForm(data),                         // #9, #10
    answerTimes: answerTimes(data),               // #11
    accuracyByHour: accuracyByHour(data),         // #12
    soulmates: soulmates(data),                   // #13
    loneWolf: loneWolf(data, stats),              // #14
    headToHead: headToHead(data),                 // #15
    trapVictims: trapVictims(data, stats),        // input for the trap award
};
results.awards = awards(results);                 // #16

fs.writeFileSync('./export/results.json', JSON.stringify(results, null, 2));

const nameOf = new Map(data.users.map(u => [u.id, u.name]));
const questionOf = new Map(data.questions.map(q => [q.id, q]));
const answersOf = byUser(data.answers);
const percent = (share) => share === undefined ? '' : Math.round(share * 1000) / 10;
const find = (list, name) => list.find(p => p.name === name);

fs.writeFileSync('./export/answers.csv', toCsv([...data.answers]
    .sort((a, b) => a.questionId.localeCompare(b.questionId) || nameOf.get(a.userId).localeCompare(nameOf.get(b.userId)))
    .map(a => {
        const q = questionOf.get(a.questionId);
        return {
            date: a.questionId,
            name: nameOf.get(a.userId),
            question: q?.questionText,
            picked: a.selectedOption,
            pickedText: q?.options?.[a.selectedOption],
            correct: q?.correctAnswer,
            correctText: q?.options?.[q.correctAnswer],
            isCorrect: a.isCorrect ? 1 : 0,
            answeredAt: a.timestamp,
        };
    })));

fs.writeFileSync('./export/per-person.csv', toCsv(data.users.map(u => {
    const own = answersOf.get(u.id) ?? [];
    return {
        name: u.name,
        answers: own.length,
        correct: own.filter(a => a.isCorrect).length,
        accuracyPercent: percent(accuracy(own)),
        participationPercent: percent(find(results.participation, u.name)?.share),
        longestCorrectStreak: find(results.longestCorrectStreak, u.name)?.length,
        longestAttendanceStreak: find(results.longestAttendanceStreak, u.name)?.length,
        medianAnswerTime: find(results.answerTimes.perPerson, u.name)?.medianTime,
        bestWeekday: find(results.weekdayStrength, u.name)?.best,
        worstWeekday: find(results.weekdayStrength, u.name)?.worst,
        loneWolf: find(results.loneWolf, u.name)?.count,
        trapsFallenFor: find(results.trapVictims, u.name)?.count,
        score: u.score,
    };
})));
console.log('✅ export/results.json, answers.csv, per-person.csv');

// The app's score also holds the 2025 headstart, whose answers are gone, so a gap is reported, not an error
console.log('\nScore check (app score - correct answers x 10 = headstart):');
for (const u of data.users) {
    const fromAnswers = (answersOf.get(u.id) ?? []).filter(a => a.isCorrect).length * 10;
    console.log(`  ${u.name}: ${u.score} - ${fromAnswers} = ${u.score - fromAnswers}`);
}

console.log('\nAwards:');
for (const { title, winners, reason } of Object.values(results.awards)) {
    console.log(`  ${title}: ${winners.join(', ') || '-'} (${reason})`);
}
