// #16: the awards, one entry per title with winner(s), value and a one-line reason.
import { qualified, MIN_ANSWERS } from './metrics.js';

// Per person: answers that were a wrong option picked more often than the correct one.
// Counts every such option, so a tie between two traps is not decided by the alphabet.
export function trapVictims(data, stats, { minAnswers = MIN_ANSWERS } = {}) {
    const byId = new Map(stats.map(s => [s.id, s]));
    return qualified(data, minAnswers)
        .map(u => ({
            name: u.name,
            count: u.answers.filter(a => {
                const s = byId.get(a.questionId);
                return s && s.picks[a.selectedOption] > s.picks[s.correctAnswer];
            }).length,
        }))
        .sort((a, b) => b.count - a.count);
}

// Everyone sharing the best value wins
function award(title, list, valueOf, reason, { lowest = false, minValue = -Infinity } = {}) {
    const values = list.map(valueOf);
    const value = lowest ? Math.min(...values) : Math.max(...values);
    const winners = list.filter(x => valueOf(x) === value);
    if (!winners.length || value < minValue) return { title, winners: [], value: null, reason: 'No winner' };
    return {
        title,
        winners: winners.map(x => x.name ?? x.pair.join(' & ')),
        value,
        reason: winners.map(reason).join(' / '),
    };
}

const percent = (share) => `${Math.round(share * 100)}%`;

// `r` is the results object with metrics 1-15 plus trapVictims
export function awards(r) {
    const minutes = (p) => p.medianMinutes;
    const fans = r.answerDistribution.perPerson;
    const letters = [...new Set(fans.filter(p => p.bias === fans[0].bias).map(p => p.favourite))];
    return {
        streakMaster: award('Streak Master', r.longestCorrectStreak, p => p.length,
            p => `${p.length} correct answers in a row (${p.from} to ${p.to})`, { minValue: 1 }),
        everPresent: award('Ever Present', r.participation, p => p.daysAnswered,
            p => `answered on ${p.daysAnswered} of ${p.possibleDays} question days`, { minValue: 1 }),
        loneWolf: award('Lone Wolf', r.loneWolf, p => p.count,
            p => `${p.count} correct answers on questions at most 25% got right`, { minValue: 1 }),
        everyTrap: award('Fell for Every Trap', r.trapVictims, p => p.count,
            p => `picked the popular wrong option ${p.count} times`, { minValue: 1 }),
        mostImproved: award('Most Improved', r.mostImproved, p => p.change,
            p => `${percent(p.first.accuracy)} correct in ${p.first.month}, ${percent(p.last.accuracy)} in ${p.last.month}`,
            { minValue: 0.001 }),
        earlyBird: award('Early Bird', r.answerTimes.perPerson, minutes,
            p => `median answer time ${p.medianTime}`, { lowest: true }),
        nightOwl: award('Night Owl', r.answerTimes.perPerson, minutes,
            p => `median answer time ${p.medianTime}`),
        soulmates: award('Soulmates', r.soulmates, p => p.sameShare,
            p => `same option on ${percent(p.sameShare)} of ${p.sharedDays} shared days`),
        optionFan: award(`The "${letters.join('/')}" Fan`, fans, p => p.bias,
            p => `picks ${p.favourite} ${percent(p.pickShare)} of the time, correct ${percent(p.correctShare)}`,
            { minValue: 0.001 }),
    };
}
