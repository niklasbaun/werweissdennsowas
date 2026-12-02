// Reads the question of each calendar page from its two photos and writes questions.json.
// Expects the photos and manifest.json made by rename-scans.mjs in ./scans.
//
//   cd tools
//   node --env-file=.env extract.mjs           # pages not yet in questions.json, plus those marked needsReview
//   node --env-file=.env extract.mjs --redo    # all pages again (overwrites manual fixes)
//   node --env-file=.env extract.mjs --limit=1 # only the first page to read, for a test
//
// Entries you have checked and fixed by hand: remove their needsReview field,
// and later runs leave them alone.
import fs from 'fs';
import path from 'path';
import OpenAI from 'openai';

const client = new OpenAI({
    baseURL: process.env.BASE_URL,   // your GWDG endpoint
    apiKey: process.env.API_KEY,
});
const MODEL = process.env.MODEL;   // e.g. "qwen3.5-397b-a17b" – check the exact name in your API

const SCANS_DIR = './scans';
const OUTPUT = 'questions.json';
const REDO = process.argv.includes('--redo');
const LIMIT = Number(process.argv.find(a => a.startsWith('--limit='))?.split('=')[1]) || Infinity;

const PROMPT = `You get two photos of one page of a German daily quiz calendar ("Wer weiß denn sowas?").
The photos may be rotated.
Image 1 is the FRONT: a category ("KATEGORIE"), a question, options A, B and C, and the date of the page
(day number with weekday, e.g. "Mo 04"; weekend pages show two days, e.g. "Sa 02" and "So 03").
Image 2 is the BACK: the same category, "Richtig ist Antwort X:" followed by the answer text, then an explanation.
Ignore the small month overview grid and the logos.

Transcribe EXACTLY, keep German spelling, umlauts, ß and quotation marks, fix only obvious OCR errors.
Join words that are only split by a line break. Return ONLY JSON, no markdown:
{"front": {"category": "...", "days": [4], "questionText": "...", "options": {"a": "...", "b": "...", "c": "..."}},
 "back": {"category": "...", "correctAnswer": "a|b|c", "answerText": "...", "explanation": "..."}}
"days" are the day numbers printed on the front. If something is unreadable, use "??" at that spot.`;

const toDataUrl = (f) => `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}`;
const normalize = (s) => (s ?? '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '');

function validate(page, r) {
    const errs = [];
    const { front = {}, back = {} } = r;
    if (!front.questionText?.trim()) errs.push('no question');
    for (const k of ['a', 'b', 'c']) if (!front.options?.[k]?.trim()) errs.push(`option ${k} missing`);
    if (!['a', 'b', 'c'].includes(back.correctAnswer)) errs.push('bad correctAnswer');
    if (!back.explanation?.trim()) errs.push('no explanation');
    if (JSON.stringify(r).includes('??')) errs.push('unreadable parts');

    // Checks that the two photos belong together and to this date
    const expectedDays = page.dates.map(d => Number(d.slice(8, 10)));
    if (JSON.stringify(front.days) !== JSON.stringify(expectedDays)) {
        errs.push(`front shows day(s) ${front.days}, expected ${expectedDays}`);
    }
    if (normalize(front.category) !== normalize(back.category)) {
        errs.push(`category differs: front "${front.category}", back "${back.category}"`);
    }
    const option = normalize(front.options?.[back.correctAnswer]);
    const answer = normalize(back.answerText);
    if (option && answer && !option.includes(answer) && !answer.includes(option)) {
        errs.push(`answer text on back does not match option ${back.correctAnswer}`);
    }
    return errs;
}

const manifest = JSON.parse(fs.readFileSync(path.join(SCANS_DIR, 'manifest.json'), 'utf8'));
const existing = fs.existsSync(OUTPUT) ? JSON.parse(fs.readFileSync(OUTPUT, 'utf8')) : [];
const results = new Map(existing.map(q => [q.id, q]));

const todo = Object.keys(manifest).sort().filter(id => REDO || !results.has(id) || results.get(id).needsReview)
    .slice(0, LIMIT);
console.log(`${todo.length} pages to read`);

for (const id of todo) {
    const page = manifest[id];
    try {
        const res = await client.chat.completions.create({
            model: MODEL,
            temperature: 0,
            messages: [{
                role: 'user',
                content: [
                    { type: 'text', text: PROMPT },
                    { type: 'image_url', image_url: { url: toDataUrl(path.join(SCANS_DIR, `${id}_front.jpg`)) } },
                    { type: 'image_url', image_url: { url: toDataUrl(path.join(SCANS_DIR, `${id}_back.jpg`)) } },
                ],
            }],
        });
        const raw = res.choices[0].message.content.replace(/```json|```/g, '').trim();
        const r = JSON.parse(raw);
        if (r.back?.correctAnswer) r.back.correctAnswer = r.back.correctAnswer.toLowerCase();

        const errors = validate(page, r);
        results.set(id, {
            id,
            dates: page.dates,
            data: {
                category: r.front?.category,
                questionText: r.front?.questionText,
                options: r.front?.options,
                correctAnswer: r.back?.correctAnswer,
                explanation: r.back?.explanation,
            },
            ...(errors.length && { needsReview: errors }),
        });
        console.log(errors.length ? `⚠️  ${id}: ${errors.join('; ')}` : `✅ ${id}`);
    } catch (e) {
        console.log(`❌ ${id}: ${e.message}`);
    }
    // Save after every page, so an interrupted run keeps what it has
    fs.writeFileSync(OUTPUT, JSON.stringify([...results.values()].sort((a, b) => a.id.localeCompare(b.id)), null, 2));
}

const review = [...results.values()].filter(q => q.needsReview).length;
console.log(`\nDone. ${results.size} pages in ${OUTPUT}, ${review} need review.`);
