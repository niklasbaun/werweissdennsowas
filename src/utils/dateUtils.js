// Questions change at midnight UTC, so all helpers use the UTC date.

// ID of today's question and answers, e.g. "2026-12-02"
export const getTodayID = () => new Date().toISOString().split('T')[0];

// Today's date for display, e.g. "Mittwoch, 2. Dezember"
export const getTodayDateString = () =>
    new Date().toLocaleDateString('de-DE', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
    });

// Keys of the per-period scores stored on each user, in the `scores` map.
// For "2026-12-02": { year: "y2026", month: "m2026_12", week: "w2026_11_30" }
// The week key is the Monday the week starts on.
export const getPeriodKeys = (dateId = getTodayID()) => {
    const [y, m, d] = dateId.split('-').map(Number);
    const monday = new Date(Date.UTC(y, m - 1, d));
    monday.setUTCDate(d - ((monday.getUTCDay() + 6) % 7));
    return {
        year: `y${y}`,
        month: `m${y}_${String(m).padStart(2, '0')}`,
        week: `w${monday.toISOString().slice(0, 10).replaceAll('-', '_')}`,
    };
};
