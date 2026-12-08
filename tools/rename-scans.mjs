// Copies one month of calendar photos into ./scans with names by date:
//   2027-01-01_front.jpg, 2027-01-01_back.jpg, ...
// and adds each page to ./scans/manifest.json. The originals are not changed.
//
//   cd tools
//   node rename-scans.mjs "C:\...\WWDS\01_Jan" 2027 --dry   # show the mapping
//   node rename-scans.mjs "C:\...\WWDS\01_Jan" 2027
//
// Assumptions, checked where possible:
// - Phone filenames start with the capture time in milliseconds (13 digits);
//   sorting by it gives the order the photos were taken in.
// - Each page was photographed front first, then back.
// - One page per weekday; Saturday and Sunday share one page. If a month ends on a
//   Saturday, that page also holds Sunday the 1st, and belongs to the earlier month's folder.
// The number of photos must be exactly 2 × the number of pages, otherwise nothing is copied.
import fs from 'fs';
import path from 'path';

const [sourceDir, yearArg] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const DRY_RUN = process.argv.includes('--dry');
const SCANS_DIR = './scans';
const MANIFEST = path.join(SCANS_DIR, 'manifest.json');

if (!sourceDir || !/^\d{4}$/.test(yearArg ?? '')) {
    console.error('Usage: node rename-scans.mjs <month folder, e.g. ...\\01_Jan> <year> [--dry]');
    process.exit(1);
}
const year = Number(yearArg);
const month = Number(path.basename(sourceDir).match(/^(\d{2})/)?.[1]);
if (!(month >= 1 && month <= 12)) {
    console.error(`Folder name must start with the month number, e.g. "01_Jan": ${path.basename(sourceDir)}`);
    process.exit(1);
}

const iso = (d) => d.toISOString().slice(0, 10);

// Calendar pages of the month: each page lists the dates it covers
function monthPages() {
    const pages = [];
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (let day = 1; day <= days; day++) {
        const date = new Date(Date.UTC(year, month - 1, day));
        const weekday = date.getUTCDay(); // 0 = Sunday, 6 = Saturday
        // Sunday is on Saturday's page; a Sunday on the 1st is on the previous month's last page
        if (weekday === 0) continue;
        const dates = [iso(date)];
        // Saturday's page also holds Sunday, even when Sunday is the 1st of the next month
        if (weekday === 6) dates.push(iso(new Date(Date.UTC(year, month - 1, day + 1))));
        pages.push(dates);
    }
    return pages;
}

const photos = fs.readdirSync(sourceDir)
    .filter(f => /\.jpe?g$/i.test(f))
    .map(name => {
        const ms = /^\d{13}/.test(name) ? Number(name.slice(0, 13)) : NaN;
        return { name, time: Number.isNaN(ms) ? fs.statSync(path.join(sourceDir, name)).mtimeMs : ms };
    })
    .sort((a, b) => a.time - b.time);

const pages = monthPages();
if (photos.length !== pages.length * 2) {
    console.error(`❌ ${photos.length} photos, but ${String(month).padStart(2, '0')}/${year} has ${pages.length} pages, so ${pages.length * 2} photos are expected.`);
    console.error('   Check for missing, repeated or extra photos. Nothing was copied.');
    process.exit(1);
}

const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {};
if (!DRY_RUN) fs.mkdirSync(SCANS_DIR, { recursive: true });

pages.forEach((dates, i) => {
    const id = dates[0];
    const front = photos[2 * i];
    const back = photos[2 * i + 1];
    console.log(`${dates.join(' + ').padEnd(23)} front ${front.name}  back ${back.name}`);
    if (DRY_RUN) return;
    fs.copyFileSync(path.join(sourceDir, front.name), path.join(SCANS_DIR, `${id}_front.jpg`));
    fs.copyFileSync(path.join(sourceDir, back.name), path.join(SCANS_DIR, `${id}_back.jpg`));
    manifest[id] = { dates, front: front.name, back: back.name };
});

if (DRY_RUN) {
    console.log(`\nWould copy ${photos.length} photos for ${pages.length} pages into ${SCANS_DIR}`);
} else {
    fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
    console.log(`\n✅ Copied ${photos.length} photos for ${pages.length} pages into ${SCANS_DIR}`);
}
