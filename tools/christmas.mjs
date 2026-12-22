// Christmas release: checks, merge to master, web deploy, Firestore migrations, year-in-review.
//
//   cd tools
//   node christmas.mjs        # rehearsal: checks, build and dry runs; nothing is published
//   node christmas.mjs --go   # the real thing
//
// Every step can be repeated, so after a failure fix the cause and run it again.
import fs from 'fs';
import { execSync } from 'child_process';

const GO = process.argv.includes('--go');
const BRANCH = 'christmas-update';
const LIVE_URL = 'https://niklasbaun.github.io/werweissdennsowas/';
const LIVE_TIMEOUT_MIN = 10;

const TOOLS = import.meta.dirname;
const ROOT = `${TOOLS}/..`;
const run = (cmd, cwd = ROOT) => {
    console.log(`$ ${cmd}`);
    execSync(cmd, { cwd, stdio: 'inherit' });
};
const read = (cmd) => execSync(cmd, { cwd: ROOT, encoding: 'utf8' }).trim();
const step = (text) => console.log(`\n=== ${text}`);

step('1. Checks');
if (read('git branch --show-current') !== BRANCH) throw new Error(`Switch to ${BRANCH} first`);
if (read('git status --porcelain')) throw new Error('Commit or stash your changes first');
for (const file of ['serviceAccountKey.json', 'excluded.json']) {
    if (!fs.existsSync(`${TOOLS}/${file}`)) throw new Error(`tools/${file} is missing`);
}
run('git fetch origin');
if (GO) run('git merge --no-edit origin/master');
run('npm run lint');
// Node 20 doesn't expand globs in --test, so list the files here
const tests = fs.readdirSync(`${TOOLS}/analysis`).filter(f => f.endsWith('.test.js')).map(f => `analysis/${f}`);
run(`node --test ${tests.join(' ')}`, TOOLS);
run('npm run build');

step('2. Push the branch and master');
if (GO) run(`git push origin HEAD:${BRANCH} HEAD:master`);
else console.log('(rehearsal: skipped)');

step('3. Deploy the web app');
if (GO) {
    run('npm run deploy');
    // The migrations must wait for the new app: the old one records no period scores
    const bundle = fs.readFileSync(`${ROOT}/dist/index.html`, 'utf8').match(/assets\/index-[\w-]+\.js/)[0];
    const deadline = Date.now() + LIVE_TIMEOUT_MIN * 60_000;
    const isLive = async () => {
        try {
            return (await (await fetch(`${LIVE_URL}?t=${Date.now()}`)).text()).includes(bundle);
        } catch {
            return false; // network hiccup: try again until the deadline
        }
    };
    console.log(`Waiting for ${bundle} on ${LIVE_URL}`);
    while (!(await isLive())) {
        if (Date.now() > deadline) throw new Error('The new version is not live yet. Check GitHub Pages, then run this again');
        await new Promise(resolve => setTimeout(resolve, 10_000));
    }
    console.log('✅ New version is live');
} else {
    console.log('(rehearsal: skipped)');
}

const dry = GO ? '' : ' --dry';
step('4. Fill the period scores');
run(`node backfill-scores.js${dry}`, TOOLS);
step('5. Remove stored emails');
run(`node remove-emails.js${dry}`, TOOLS);

step('6. Year-in-review');
run('node export-data.mjs', TOOLS);
run('node analyse.mjs', TOOLS);

console.log(GO ? '\n🎄 Done' : '\n✅ Rehearsal passed. Run with --go to publish');
