// CSV for German Excel: BOM so umlauts survive, `;` between columns, decimal comma.
const cell = (value) => {
    const text = typeof value === 'number' ? String(value).replace('.', ',') : String(value ?? '');
    return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

// Columns come from the first row's keys
export const toCsv = (rows) => rows.length
    ? '﻿' + [Object.keys(rows[0]), ...rows.map(Object.values)].map(r => r.map(cell).join(';')).join('\r\n') + '\r\n'
    : '';
