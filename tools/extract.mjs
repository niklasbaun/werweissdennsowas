

import fs from 'fs';
import path from 'path';
import OpenAI from 'openai';

const client = new OpenAI({
    baseURL: process.env.BASE_URL,   // your GWDG endpoint
    apiKey: process.env.API_KEY,
});
const MODEL = process.env.MODEL;   // e.g. "qwen3.5-397b-a17b" – check the exact name in your API

const SCANS_DIR = './scans';
const PROMPT = `You get two scans of a German daily quiz calendar page:
the FRONT (question + options a, b, c) and the BACK (correct answer + explanation).
Transcribe EXACTLY, keep German spelling, umlauts and ß, fix only obvious OCR errors.
Return ONLY JSON, no markdown:
{"questionText": "...", "options": {"a": "...", "b": "...", "c": "..."},
 "correctAnswer": "a|b|c", "explanation": "..."}
If something is unreadable, use "??" at that spot.`;

const toDataUrl = (f) =>
    `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;

function validate(d) {
    const errs = [];
    if (!d.questionText?.trim()) errs.push('no question');
    for (const k of ['a', 'b', 'c']) if (!d.options?.[k]?.trim()) errs.push(`option ${k} missing`);
    if (!['a', 'b', 'c'].includes(d.correctAnswer)) errs.push('bad correctAnswer');
    if (!d.explanation?.trim()) errs.push('no explanation');
    if (JSON.stringify(d).includes('??')) errs.push('unreadable parts');
    return errs;
}

const dates = [...new Set(fs.readdirSync(SCANS_DIR).map(f => f.slice(0, 10)))].sort();
const results = [];

for (const date of dates) {
    const front = path.join(SCANS_DIR, `${date}_front.jpg`);
    const back = path.join(SCANS_DIR, `${date}_back.jpg`);
    try {
        const res = await client.chat.completions.create({
            model: MODEL,
            temperature: 0,
            messages: [{
                role: 'user',
                content: [
                    { type: 'text', text: PROMPT },
                    { type: 'image_url', image_url: { url: toDataUrl(front) } },
                    { type: 'image_url', image_url: { url: toDataUrl(back) } },
                ],
            }],
        });
        const raw = res.choices[0].message.content.replace(/```json|```/g, '').trim();
        const data = JSON.parse(raw);
        const errors = validate(data);
        results.push({ id: date, data, ...(errors.length && { needsReview: errors }) });
        console.log(errors.length ? `⚠️  ${date}: ${errors}` : `✅ ${date}`);
    } catch (e) {
        console.log(`❌ ${date}: ${e.message}`);
    }
}

fs.writeFileSync('questions.json', JSON.stringify(results, null, 2));