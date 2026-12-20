// Smoke tests for Mahjong Hand Finder.
// Runs the real app (mahjong.html) with a made-up practice card and checks
// the main flows: tile entry, ranking, Mahjong, Charleston, dead tiles,
// call helper, joker swap, pinning, big tiles, new game, practice deal,
// the card file on GitHub and offline use.
//
//   cd mahjong/tests && npm install && npx playwright install chromium
//   npm test                      (or: node smoke.mjs)
//
// Screenshots go to mahjong/tests/out/.
import { chromium, webkit } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');           // the mahjong/ folder
const out = path.join(here, 'out');
fs.mkdirSync(out, { recursive: true });
const FIXTURE = fs.readFileSync(path.join(here, 'fixture_card.json'), 'utf8');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
  if (!p.startsWith('/mahjong/')) { res.writeHead(404); return res.end(); }
  p = p.slice('/mahjong/'.length) || 'index.html';
  // the real card is locked, so tests use the practice card instead
  if (p === 'mahjong_hands.json') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(FIXTURE); }
  if (p === 'mahjong_cards.json') { res.writeHead(404); return res.end(); }
  const f = path.join(root, p);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, body) => {
    if (err) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
    res.end(body);
  });
});
await new Promise(r => server.listen(0, r));
const BASE = `http://localhost:${server.address().port}/mahjong/`;
const APP = BASE + 'mahjong.html';

let passed = 0, failed = 0;
const results = [];
async function test(name, fn) {
  try { await fn(); passed++; results.push(`  ✓ ${name}`); }
  catch (e) { failed++; results.push(`  ✗ ${name}\n      ${String(e && e.message || e).split('\n')[0]}`); }
}
function ok(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }

const browserName = process.env.BROWSER || 'chromium';
const browser = await (browserName === 'webkit' ? webkit : chromium).launch();

async function fresh(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: opts.sw ? 'allow' : 'block' });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.route('**/fonts.g*/**', r => r.abort());
  await page.goto(APP);
  await page.waitForFunction(() => document.querySelector('#cardsrc') && /from|saved/.test(document.querySelector('#cardsrc').textContent));
  return { ctx, page };
}
const add = async (page, tiles) => { for (const t of tiles) await page.click(`#picker .t[data-t="${t}"]`); };
const topHand = page => page.evaluate(() => { const d = document.querySelector('#results .hand'); return d ? d.querySelector('.nm').textContent + ' | ' + d.querySelector('.away').textContent : ''; });

// 1. Card file in the repo is valid
await test('mahjong_hands.json in the repo is valid JSON (locked or plain)', async () => {
  const j = JSON.parse(fs.readFileSync(path.join(root, 'mahjong_hands.json'), 'utf8'));
  ok(j.encrypted ? (j.encrypted.data && j.encrypted.salt && j.encrypted.iv) : Array.isArray(j.sections), 'unexpected shape');
});
await test('mahjong_cards.json (if any) lists files that exist', async () => {
  const f = path.join(root, 'mahjong_cards.json');
  if (!fs.existsSync(f)) return;
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  ok(Array.isArray(j.cards) && j.cards.length, 'no cards');
  for (const c of j.cards) ok(fs.existsSync(path.join(root, c.file)), `${c.file} is missing`);
  ok(j.cards.some(c => c.file === j.default), 'default card is not in the list');
});

const { ctx, page } = await fresh();

await test("What's new: not on a first visit; shown once to returning players; Settings brings it back", async () => {
  ok(await page.isHidden('#news'), 'shown on a first visit');
  await page.evaluate(() => localStorage.setItem('mj.seennews', 'old'));
  await page.reload(); await page.waitForTimeout(800);
  ok(await page.isVisible('#news'), 'not shown after an update');
  ok((await page.locator('#news li').count()) >= 20, 'too few items');
  await page.click('#newsok');
  ok(await page.isHidden('#news'), 'Got it did not close it');
  await page.reload(); await page.waitForTimeout(800);
  ok(await page.isHidden('#news'), 'shown again after Got it');
  await page.click('#setbtn'); await page.waitForSelector('#setdlg:not([hidden])'); await page.click('#setnews');
  ok(await page.isVisible('#news'), 'See what\'s new did not show it');
  await page.click('#newsok');
});

await test('page loads the practice card with no errors', async () => {
  ok((await page.textContent('#cardsrc')).includes('Practice hands'), 'card did not load');
  ok(!(await page.$$eval('#errs li', l => l.length)), 'card has pattern errors');
});

await test('a complete hand shows Mahjong!', async () => {
  await add(page, ['1B', '1B', '3B', '3B', '3B', '5B', '5B', '5B', '5B', '7C', '7C', '7C', '9C', '9C']);
  ok((await topHand(page)).includes('Mahjong!'), await topHand(page));
});

await test('I won saves the hand to the game log', async () => {
  ok(await page.isVisible('.wonbtn'), 'no I won button on a Mahjong hand');
  await page.click('.wonbtn');
  ok((await page.textContent('#logsum')).includes('1 win'), await page.textContent('#logsum'));
  await page.click('#gamelog summary'); await page.click('#logundo');
  ok((await page.textContent('#logsum')).includes('no wins'), 'remove last win failed');
});

await test('VoiceOver labels use tile names', async () => {
  ok((await page.getAttribute('#rack .t', 'aria-label')).startsWith('Remove 1 Bam'), await page.getAttribute('#rack .t', 'aria-label'));
  ok((await page.getAttribute('#count', 'aria-label')) === '14 of 14 tiles', 'count label');
  ok((await page.textContent('#srtop')).startsWith('Best hand:'), 'best hand not announced');
});

await test('ranking: one tile short is 1 away and lists what is still needed', async () => {
  await page.click('#rack .t >> nth=13');
  ok((await topHand(page)).includes('1 away'), await topHand(page));
  ok((await page.textContent('#results .hand .need')).includes('9'), 'still need line missing 9 Crak');
});

await test('View opens the card at the #1 pick, even from another hand', async () => {
  await page.click('#results .view >> nth=2');
  await page.waitForSelector('#modal:not([hidden])');
  const seen = await page.evaluate(() => {
    const row = document.querySelector('#mpages .rk.r1').closest('.srow');
    const r = row.getBoundingClientRect(), p = row.closest('.pg').getBoundingClientRect(), b = document.querySelector('#mpages').getBoundingClientRect();
    return r.top >= p.top - 1 && r.bottom <= p.bottom + 1 && r.left >= b.left - 1 && r.right <= b.right + 1;
  });
  await page.click('#mclose');
  ok(seen, '#1 pick is not in view');
});

await test('Charleston suggests 3 tiles and never a joker', async () => {
  await page.click('#newgame');
  await add(page, ['F', 'F', '2B', '0', '2B', '6B', '2C', '2C', '2C', 'J', '6D', '6D', '6D', 'N']);
  const t = await page.evaluate(() => [...document.querySelector('.pass .tiles').querySelectorAll('.t')].map(x => x.textContent));
  ok(t.length === 3, 'got ' + t.length);
  ok(!t.some(x => x.includes('Joker')), 'suggested a joker');
});

await test('pass tiles are rack size and they leave the rack only after Confirm', async () => {
  const w = sel => page.evaluate(s => document.querySelector(s).getBoundingClientRect().width, sel);
  ok(Math.abs((await w('#rack .t')) - (await w('.pass .t'))) < 1, 'pass tile is not rack size');
  const n = await page.$$eval('#rack .t', l => l.length);
  const best = () => page.$$eval('.pass .tiles', b => [...b[0].querySelectorAll('.t')].map(x => x.dataset.t).join());
  const before = await best();
  ok(await page.isDisabled('#passgo'), 'Confirm is on with nothing chosen');
  await page.click('.pass .t >> nth=0');
  ok((await page.$$eval('#rack .t', l => l.length)) === n, 'tile left the rack before Confirm');
  ok((await best()) === before, 'suggestions changed before Confirm');
  await page.click('#passno');
  ok((await page.locator('.pass .t.sel').count()) === 0, 'Cancel left a tile chosen');
  for (const i of [0, 1, 2]) await page.click(`.pass .t >> nth=${i}`);
  ok((await page.textContent('#passgo')).includes('3 tiles'), await page.textContent('#passgo'));
  await page.screenshot({ path: path.join(out, `confirm-${browserName}.png`) });
  await page.click('#passgo');
  ok((await page.$$eval('#rack .t', l => l.length)) === n - 3, '3 tiles not removed');
  ok((await page.textContent('.pass .taphint')).includes('Took off'), 'does not say what was taken off');
  await page.click('#undo');
  ok((await page.$$eval('#rack .t', l => l.length)) === n, 'undo did not put it back');
});

await test('hand probability: a percent and dot by each hand at 13 tiles, updated by dead tiles, and off in Settings', async () => {
  const { ctx, page } = await fresh();
  const read = () => page.$$eval('#results .hand', l => l.map(d => { const p = d.querySelector('.prob'); return { away: d.querySelector('.away').textContent, t: p && p.textContent, c: p && p.className, a: p && p.getAttribute('aria-label') }; }));
  const done = () => page.waitForSelector('#results[data-prob="done"]', { timeout: 15000 });
  const val = t => t === '<1%' ? 0 : parseInt(t);
  // 13 tiles, one Flower short of FF 2026 2222 6666
  await add(page, ['2B', '0', '2B', '6B', '2C', '2C', '2C', '2C', '6D', '6D', '6D', '6D']);
  ok(!(await page.locator('.prob').count()), 'shown before 13 tiles');
  await add(page, ['F']); await done();
  const a = await read(), top = a[0];
  ok(top.away === '1 away' && /^\d+%$/.test(top.t), JSON.stringify(top));
  ok(val(top.t) >= 90 && /\bhi\b/.test(top.c), 'one of 7 Flowers left should be very likely: ' + top.t);
  ok(top.a === `Estimated chance of making this hand: ${parseInt(top.t)} percent`, top.a);
  ok(a.every(x => !x.t || x.c.includes(val(x.t) >= 25 ? 'hi' : val(x.t) >= 8 ? 'mid' : 'lo')), 'a dot color does not match its percent');
  ok(a.some(x => x.t && val(x.t) < 8 && /\blo\b/.test(x.c)), 'no long shot is red');
  await page.evaluate(() => scrollTo(0, document.querySelector('#results .hand').getBoundingClientRect().top + scrollY - document.querySelector('.dock').offsetHeight - 30));
  await page.screenshot({ path: path.join(out, `probability-${browserName}.png`) });
  await page.click('#mdead'); await add(page, ['F', 'F', 'F', 'F', 'F', 'F']); await done();
  const b = (await read())[0];
  ok(b.away === '1 away' && val(b.t) < val(top.t) - 15, `one Flower left should be less likely: ${top.t} then ${b.t}`);
  await page.click('#mrack'); await page.click('#rack .t >> nth=0');
  ok(!(await page.locator('.prob').count()), 'still shown at 12 tiles');
  await page.click('#undo'); await done();
  ok((await read())[0].t === b.t, 'the same tiles should give the same percent');
  await page.click('#setbtn'); await page.click('.stab:has-text("During play")'); await page.click('.sw:has(input[data-f="prob"])'); await page.click('#setclose');
  ok(!(await page.locator('.prob').count()), 'off in Settings but still shown');
  ok(!page.errors.length, page.errors.join('; '));
  await ctx.close();
});

await test('dead tiles mark a hand Dead when its pair can no longer be made', async () => {
  await page.click('#newgame');
  await add(page, ['2B', '2B', '0', '6B', '2C', '2C', '2C', '2C', '6D', '6D', '6D', '6D', 'N', 'J']);
  await page.click('#mdead');
  for (let i = 0; i < 8; i++) await page.click('#picker .t[data-t="F"]');
  const dead = await page.$$eval('#results .hand .away', l => l.filter(x => x.textContent === 'Dead').length);
  ok(dead >= 1, 'no hand marked Dead');
  await page.click('#mrack');
});

await test('call helper says to call a tile that completes an exposed group', async () => {
  await page.click('#newgame');
  await add(page, ['F', 'F', '2B', '2B', '2B', '4B', '4B', '4B', '4B', '6B', '6B', '6B', 'N']);
  await page.click('#mdead'); await page.click('#picker .t[data-t="6B"]');
  const box = await page.$eval('#results', r => (r.querySelector('.callbox') || {}).textContent || 'no call box: ' + r.textContent.slice(0, 300));
  ok(box.includes('Call it'), box);
  await page.click('#callit');
  ok((await page.$$eval('#rack .t', l => l.length)) === 14, 'called tile not moved to rack');
  // the called group is locked as exposed; unlock it so the tests below see the whole card
  ok((await page.evaluate(() => localStorage.getItem('mj.exp'))) === '[["6B","6B","6B","6B"]]', 'the called group was not locked: ' + await page.evaluate(() => localStorage.getItem('mj.exp')));
  ok((await page.$$eval('#rack .t.xp', l => l.length)) === 4 && (await page.$eval('#results', r => (r.querySelector('.xnote') || {}).textContent || '')).includes('Exposed'), 'the locked group does not show: ' + (await page.textContent('#results')).slice(0, 300));
  await page.click('#xpose'); await page.locator('#rack .t.xp').first().click(); await page.click('#xpose');
  ok((await page.evaluate(() => localStorage.getItem('mj.exp'))) === '[]' && (await page.$$eval('#rack .t', l => l.length)) === 14, 'unlocking lost a tile or kept the group');
  await page.click('#mrack');
});

await test('joker swap alert appears for a tile you hold', async () => {
  await page.click('#mjx'); await page.click('#picker .t[data-t="N"]');
  ok((await page.textContent('.callbox.swap')).includes('Swap your North'), 'no swap alert');
  await page.click('.swapit');
  ok((await page.$$eval('#rack .t', l => l.filter(x => x.textContent.includes('Joker')).length)) === 1, 'joker not added');
  await page.click('#mrack');
});

await test('pin keeps the chosen hand on top', async () => {
  await page.click('#results .pinb >> nth=2');
  ok(await page.isVisible('.hand.pinned .pinlab'), 'pinned label missing');
  ok(await page.evaluate(() => document.querySelector('#results .hand').classList.contains('pinned')), 'pinned hand not first');
  await page.click('#results .pinb >> nth=0');
});

await test('Hide C, Hide pairs and Match #1 are one row of buttons that light up', async () => {
  for (const w of [320, 360, 375, 431, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    const b = await page.$$eval('.tog', l => l.map(x => { const r = x.getBoundingClientRect(); return [r.top, r.right, r.height]; }));
    ok(b.length === 3 && b.every(x => x[0] === b[0][0]), `not one row at ${w}: ${JSON.stringify(b)}`);
    ok(b.every(x => x[1] <= w && x[2] >= 44), `off screen or too small to tap at ${w}: ${JSON.stringify(b)}`);
  }
  const color = () => page.$eval('#conctog', x => getComputedStyle(x).backgroundColor), off = await color();
  await page.click('#conctog');
  ok(await page.isChecked('#hidec') && (await color()) !== off, 'tapping Hide C did not turn it on');
  await page.locator('.togs').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(out, `pills-${browserName}.png`) });
  await page.focus('#hidec'); await page.keyboard.press('Space');
  ok(!(await page.isChecked('#hidec')) && (await color()) === off, 'the space key did not turn it off');
});

await test('hide concealed hands', async () => {
  await page.check('#hidec');
  const names = await page.$$eval('#results .hand .cl .cc', l => l.length);
  ok(names === 0, 'a C hand is still shown');
  await page.uncheck('#hidec');
});

await test('hide hands that have pairs', async () => {
  await page.check('#hidep');
  if (await page.isVisible('#more')) await page.click('#more');
  const names = await page.$$eval('#results .hand .cl', l => l.map(x => [...x.querySelectorAll('.pt')].map(p => p.textContent).join(' ')));
  ok(names.length === 3, 'expected the 3 hands with no pair, got ' + names.join(' / '));
  ok(!names.some(n => /\b(FF|11|22|99)\b/.test(n)), 'a hand with a pair is still shown: ' + names.join(' / '));
  await page.uncheck('#hidep');
});

await test('Match my rack to the #1 hand: groups, faded tiles still needed, spare tiles below, kept after a reload', async () => {
  const read = sel => page.$$eval(sel, l => l.map(x => x.querySelector('b').textContent + x.querySelector('i').textContent[0]).join(' '));
  const own = '#rack .t:not(.want)', rackH = () => page.$eval('#rack', r => r.offsetHeight);
  await page.click('#newgame');
  await add(page, ['F', 'F', '2B', '2B', '2B', '4B', '4B', '4B', '6B', '6B', 'N', 'J']);
  const std = await read(own);
  await page.check('#matchtop');
  // each rack group matches the #1 hand's group: same size, same tiles faded, jokers where that hand puts them
  const groups = sel => page.$$eval(sel, l => l.map(g => [...g.querySelectorAll('.t')].map(x => x.matches('.want,.no') ? '-' : x.matches('.jk,.J') ? 'J' : x.querySelector('b').textContent).join('')).join(' '));
  const rack = await groups('#rack .rg'), hand = (await groups('#results .pat .grp')).split(' ').slice(0, rack.split(' ').length).join(' ');
  ok(rack && rack === hand, `rack ${rack} / hand ${hand}`);
  ok(await page.evaluate(() => new Set([...document.querySelectorAll('#rack .rg .t')].map(t => Math.round(t.offsetHeight))).size === 1), 'rack tiles are not all the same height');
  ok(rack.includes('-'), 'no faded tiles for what is still needed');
  ok((await read(own)).split(' ').sort().join() === std.split(' ').sort().join(), 'tiles lost or added');
  ok((await read('#rack .rx .t')) === 'NN', 'spare tiles: ' + await read('#rack .rx .t'));
  await page.screenshot({ path: path.join(out, `match-${browserName}.png`) });
  const h = await rackH();
  await page.click('#rack .want >> nth=0', { force: true });
  ok((await page.locator(own).count()) === 12, 'tapping a faded tile changed the rack');
  await page.click('#rack .rx .t');
  ok(!(await read(own)).includes('NN'), 'tapping the spare took off a different tile');
  ok((await rackH()) === h, 'rack height jumped when a tile came off');
  await page.click('#undo'); const got = await read('#rack .t');
  await page.reload(); await page.waitForTimeout(800);
  ok((await read('#rack .t')) === got, 'not kept after a reload');
  await page.uncheck('#matchtop');
  ok((await read('#rack .t')) === std, 'unchecking did not bring back the usual rack');
});

await test('practice deal gives 14 tiles and New game clears them (Undo restores)', async () => {
  await page.click('#deal');
  ok((await page.$$eval('#rack .t', l => l.length)) === 14, 'deal not 14');
  await page.click('#newgame');
  ok((await page.$$eval('#rack .t', l => l.length)) === 0, 'not cleared');
  await page.click('#undo');
  ok((await page.$$eval('#rack .t', l => l.length)) === 14, 'undo did not restore');
});

await test('bigger tiles setting is remembered', async () => {
  await page.click('#setbtn'); await page.click('.stab:has-text("Display")'); await page.click('.sw:has(input[data-f="big"])'); await page.click('#setclose');
  await page.reload(); await page.waitForTimeout(800);
  ok(await page.evaluate(() => document.body.classList.contains('big')), 'big mode not kept');
  await page.screenshot({ path: path.join(out, `big-${browserName}.png`) });
  await page.click('#setbtn'); await page.click('.stab:has-text("Display")'); await page.click('.sw:has(input[data-f="big"])'); await page.click('#setclose');
});

await test('Settings: Simple hides the helpers and still ranks hands', async () => {
  await page.click('#newgame');
  await add(page, ['F', 'F', '2B', '2B', '2B', '4B', '4B', '4B', '4B', '6B', '6B', '6B', 'N']);
  await page.click('#setbtn'); await page.click('#psimple'); await page.click('#setclose');
  ok(!(await page.isVisible('.mode')), 'mode switch still shown');
  ok(!(await page.isVisible('#deal')), 'deal still shown');
  ok((await page.locator('.pass').count()) === 0, 'pass box still shown');
  ok((await page.locator('#results .hand').count()) > 0, 'no hands ranked');
  ok((await page.locator('#results .need').count()) > 0, 'still need missing');
  await page.screenshot({ path: path.join(out, `simple-${browserName}.png`) });
});

await test('Settings: Everything brings them back, and the call helper needs Dead tiles', async () => {
  await page.click('#setbtn'); await page.click('#pall');
  await page.click('.stab:has-text("During play")');
  ok((await page.locator('#spanel .sw').count()) === 7, 'During play tab should show 7 switches');
  await page.click('.sw:has(input[data-f="dead"])');
  ok(!(await page.isChecked('input[data-f="call"]')), 'call helper left on without dead tiles');
  await page.click('.sw:has(input[data-f="call"])');
  ok(await page.isChecked('input[data-f="dead"]'), 'dead tiles not turned back on');
  await page.click('#setclose');
  ok(await page.isVisible('.mode'), 'mode switch missing');
  ok((await page.locator('.pass').count()) === 1, 'pass box missing');
});

await test('admin tabs: Admin button, six tabs, one panel at a time', async () => {
  await page.click('#setbtn');
  ok(await page.isHidden('#setlogin'), 'a player can see Ask for the password');
  await page.click('#admsign');
  await page.fill('#lpw', 'admin123'); await page.fill('#lpw2', 'admin123'); await page.press('#lpw2', 'Enter');
  await page.waitForTimeout(600);
  ok(await page.isVisible('#setlogin') && await page.isHidden('#admsign'), 'Settings did not open again with the admin section');
  await page.screenshot({ path: path.join(out, `admin-${browserName}.png`) });
  await page.click('#admtools');
  ok(await page.isVisible('#adminjump'), 'Admin button missing'); await page.waitForTimeout(700);
  ok((await page.locator('.atab').count()) === 6, 'expected 6 tabs');
  for (const t of ['hands', 'publish', 'cards', 'backups', 'help', 'builder']) {
    await page.click('#atab-' + t);
    const shown = await page.$$eval('.apanel', l => l.filter(p => !p.hidden).map(p => p.id));
    ok(shown.length === 1 && shown[0] === 'apanel-' + t, `tab ${t} shows ${shown}`);
  }
  await page.click('#adminout');
  ok(!(await page.isVisible('#adminjump')), 'Admin button still shown after sign out');
});

await test('Admin in Settings asks for the password every time; 5 taps no longer do; a wrong password stays out', async () => {
  for (let i = 0; i < 5; i++) await page.click('#apptitle');
  ok(await page.isHidden('#lock'), 'title taps still open admin sign-in');
  await page.click('#setbtn');
  ok(await page.isVisible('#setdlg'), 'Settings did not open');
  await page.click('#admsign');
  ok(await page.isVisible('#lock') && await page.isHidden('#setdlg'), 'no password box');
  await page.fill('#lpw', 'wrong-one'); await page.press('#lpw', 'Enter');
  await page.waitForFunction(() => document.querySelector('#lerr').textContent);
  ok(!(await page.evaluate(() => document.body.classList.contains('admin'))), 'wrong password signed in');
  await page.keyboard.press('Escape');
  await page.click('#setbtn'); await page.click('#admsign');
  await page.fill('#lpw', 'admin123'); await page.press('#lpw', 'Enter');
  await page.waitForSelector('#setdlg:not([hidden])');
  await page.click('#admout');
  ok(await page.isVisible('#admsign') && await page.isHidden('#setlogin'), 'sign out left the admin section open');
  await page.click('#setclose');
});

await test('pull bar on the rack shows the title after scrolling down', async () => {
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(200);
  ok(await page.isHidden('#grip'), 'bar shown while the title is visible');
  await page.evaluate(() => scrollTo(0, 1500)); await page.waitForTimeout(300);
  ok(await page.isVisible('#grip'), 'bar missing after scrolling');
  const y = await page.evaluate(() => scrollY);
  await page.click('#grip'); await page.waitForTimeout(600);
  const st = await page.evaluate(() => ({ peek: document.body.classList.contains('peek'), top: document.querySelector('header').getBoundingClientRect().top, y: scrollY, pos: getComputedStyle(document.querySelector('header')).position }));
  ok(st.peek && Math.abs(st.top) < 1, 'title not shown ' + JSON.stringify(st));
  ok(Math.abs(st.y - y) < 2, `page jumped from ${y} to ${st.y}`);
  await page.click('#grip'); await page.waitForTimeout(200);
  ok(!(await page.evaluate(() => document.body.classList.contains('peek'))), 'title not hidden again');
});

await test('Share hand link opens the same rack, and Undo brings yours back', async () => {
  await page.click('#newgame'); await add(page, ['2B', '2B', '4B', 'N']);
  const link = await page.evaluate(() => { navigator.share = undefined; return null; });
  await page.evaluate(() => navigator.clipboard.writeText = async t => { window.__copied = t; });
  await page.click('#share');
  const url = await page.evaluate(() => window.__copied);
  ok(url && url.includes('#hand=2B.2B.4B.N'), 'bad link ' + url);
  await page.click('#newgame'); await add(page, ['E']);
  await page.goto(url); await page.waitForTimeout(800);
  ok((await page.$$eval('#rack .t', l => l.length)) === 4, 'shared rack not opened');
  ok(!(await page.evaluate(() => location.hash)), 'link left in the address bar');
  await page.click('#undo');
  ok((await page.$$eval('#rack .t', l => l.length)) === 1, 'undo did not bring back own tiles');
});

await test('Practice: deal, arrange, choose, compare with the same answer as Play, streak, and the real rack comes back', async () => {
  const { ctx, page } = await fresh();
  const tiles = sel => page.$$eval(sel, l => l.map(x => x.querySelector('b').textContent + x.querySelector('i').textContent));
  // the same "random" tiles every time the seed is set
  const seed = n => page.evaluate(n => { let x = n; Math.random = () => (x = (x * 16807) % 2147483647) / 2147483647; }, n);
  const mark = async want => { for (const t of want) { const i = await page.$$eval('#prack .t', (l, t) => l.findIndex(x => !x.classList.contains('sel') && x.querySelector('b').textContent + x.querySelector('i').textContent === t), t); await page.locator('#prack .t').nth(i).click(); } };
  await add(page, ['1B', '1B', '2C']); const real = await tiles('#rack .t');
  await page.click('#mprac'); await seed(4242); await page.click('[data-full=""]');
  ok((await page.$$('#prack .t')).length === 13, 'did not deal 13');
  for (const s of ['#results', '#picker', '#rack', '#undo']) ok(!(await page.isVisible(s)), `${s} shows in Practice`);
  ok(await page.isDisabled('#pcheck'), 'compare is on before any picks');
  // drag the first tile to the last place
  const before = await tiles('#prack .t'), a = await page.locator('#prack .t').first().boundingBox(), z = await page.locator('#prack .t').last().boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down(); await page.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 8 }); await page.mouse.up();
  ok((await tiles('#prack .t')).join() === [...before.slice(1), before[0]].join(), 'drag did not move the tile');
  ok(!(await page.$('#prack .sel')) && !(await page.$('.pghost')), 'drag marked a tile or left a copy behind');
  // round 1: any three tiles that aren't jokers
  await mark((await tiles('#prack .t')).filter(t => t !== 'JJoker').slice(0, 3));
  // each page tab shows only that page's sections, and together they hold the whole card
  const perPage = [], nTabs = await page.locator('.ptabs button').count();
  for (let k = 0; k < nTabs; k++) { const b = page.locator('.ptabs button').nth(k); await b.click(); ok((await b.getAttribute('aria-selected')) === 'true', 'tab not selected'); perPage.push(await page.$$eval('#plist h4', l => l.map(x => x.textContent))); }
  const secs = JSON.parse(FIXTURE).sections.slice().sort((x, y) => x.sectionorder - y.sectionorder), want = [...new Set(secs.map(x => x.page))].sort((x, y) => x - y).map(p => secs.filter(x => x.page === p).map(x => x.name));
  ok(want.length > 1 && JSON.stringify(perPage) === JSON.stringify(want), 'pages: ' + JSON.stringify(perPage));
  ok(!(await page.locator('#practice .prob, #pchance').count()), 'percents give the answer away before Compare');
  await page.locator('#plist button').last().click(); await page.click('#pcheck');
  // both hands show a percent, on one line with the rank, and the chance line agrees with them
  await page.waitForFunction(() => { const c = document.querySelector('#pchance'); return c && !/Working/.test(c.textContent); }, null, { timeout: 15000 });
  const pcts = await page.$$eval('#practice .pcol .prob', l => l.map(x => x.textContent)), line = await page.textContent('#pchance');
  ok(pcts.length === 2 && pcts.every(t => /^(<1|\d+)%$/.test(t)), 'percents: ' + pcts);
  ok(await page.$$eval('#practice .pcol .prob', l => l.every(x => { const n = x.textContent === '<1%' ? 0 : parseInt(x.textContent); return x.classList.contains(n >= 25 ? 'hi' : n >= 8 ? 'mid' : 'lo'); })), 'a dot color does not match its percent');
  ok(/about the same/.test(line) || pcts.every(t => line.includes(t)), line + ' vs ' + pcts);
  ok(await page.$$eval('.pcol h4', l => l.every(h => h.scrollWidth <= h.clientWidth && h.offsetHeight < 34)), 'the heading wraps or overflows');
  await page.screenshot({ path: path.join(out, `practice-chance-${browserName}.png`) });
  const top = await page.textContent('.pcol:nth-child(2) .hn'), topLine = await page.textContent('.pcol:nth-child(2) .cl'), app = await tiles('.pcol:nth-child(2) .ptiles .t');
  ok(app.length === 3 && (await page.$$('.pcol')).length === 2, 'no comparison');
  const ranks = await page.$$eval('.pcol .prank', l => l.map(x => { const r = x.getBoundingClientRect(), h = x.parentNode.getBoundingClientRect(); return r.width > 10 && r.left > h.left && r.right < h.left + h.width / 2 && r.top >= h.top - 2 && r.bottom <= h.bottom + 2 ? x.textContent : 'not beside the name'; })); ok(/^#\d+$/.test(ranks[0]) && ranks[1] === '#1', 'ranks: ' + ranks);
  const fit = await page.evaluate(() => { const d = document.querySelector('.dock').getBoundingClientRect().bottom, r = [...document.querySelectorAll('.pcol')].map(x => x.getBoundingClientRect()), one = [...document.querySelectorAll('.pcol .pat')].every(p => new Set([...p.querySelectorAll('.t')].map(t => Math.round(t.getBoundingClientRect().top))).size === 1); return { top: r[0].top >= d, bottom: r[1].bottom, one }; });
  ok(fit.top && fit.bottom <= 700 && fit.one, 'comparison does not fit without scrolling: ' + JSON.stringify(fit));
  // round 2: same tiles, MJ Finder's own answer
  await seed(4242); await page.click('#pnext'); ok((await tiles('#prack .t')).join() === before.join(), 'seeded deal differs');
  await mark(app);
  let idx = -1;
  for (let k = 0; k < perPage.length && idx < 0; k++) { await page.locator('.ptabs button').nth(k).click(); idx = await page.$$eval('#plist button', (l, want) => l.findIndex(b => b.textContent === want), topLine); }
  await page.locator('#plist button').nth(idx).click(); await page.click('#pcheck');
  ok(/^3 of 3 good passes, same hand/.test(await page.textContent('#pscore')), 'matching answer not scored 3 of 3: ' + await page.textContent('#pscore'));
  ok(+(await page.textContent('#pstreak')) >= 1, 'streak did not go up');
  await page.screenshot({ path: path.join(out, 'practice.png'), fullPage: true });
  // Play agrees about the same tiles, and the real rack was kept
  await page.click('#mplay'); ok((await tiles('#rack .t')).join() === real.join(), 'real rack changed');
  await page.click('#clear'); for (const t of before) await page.evaluate(t => [...document.querySelectorAll('#picker .t')].find(x => x.querySelector('b').textContent + x.querySelector('i').textContent === t).click(), t);
  ok((await topHand(page)).startsWith(top + ' |'), 'Play has a different top hand'); ok((await tiles('#results .pass .tiles:first-of-type .t')).slice(0, 3).join() === app.join(), 'Play suggests different passes');
  // Play works out its own percents for the same 13 tiles and gets the same answer for MJ Finder's hand
  await page.waitForSelector('#results[data-prob="done"]', { timeout: 15000 });
  ok((await page.textContent('#results .hand .prob')) === pcts[1], 'Play and Practice give different percents');
  await page.reload(); ok(await page.isVisible('#rack') && !(await page.isVisible('#prack')), 'did not open in Play');
  ok(!page.errors.length, page.errors.join()); await ctx.close();
});
await test('Practice: both Charlestons and the courtesy pass, or stopping after the first, then every pass is scored', async () => {
  const { ctx, page } = await fresh();
  const tiles = sel => page.$$eval(sel, l => l.map(x => x.querySelector('b').textContent + x.querySelector('i').textContent));
  // the app keeps its state private, so this test serves a copy that also hands it out, to check all four racks
  await page.route(/mahjong\.html/, async r => { const mark = '/* ---------- settings: which features are on', b = fs.readFileSync(path.join(root, 'mahjong.html'), 'utf8'); ok(b.split(mark).length === 2, 'test hook not found'); await r.fulfill({ contentType: 'text/html', body: b.replace(mark, 'Object.assign(window,{PR,counts,charleston,pTop,pRank,pGo});' + mark) }); });
  await page.reload(); await page.waitForFunction(() => window.PR && pRank({}).length > 0);
  const whole = () => page.evaluate(() => { const c = {}; [...PR.tiles.map(x => x.t), ...PR.opp.flat()].forEach(t => c[t] = (c[t] || 0) + 1); return JSON.stringify(Object.entries(c).sort()); });
  // pass MJ Finder's own answer for this rack, n tiles, and check what comes back from the player in seat `from` (0 right, 1 across, 2 left)
  const pass = async (n, from, label, start) => {
    const exp = await page.evaluate(([n, from]) => { const best = r => { const c = counts(r); return charleston(pTop(pRank(c)), c).slice(0, n).sort(); }; return { mine: best(PR.tiles.map(x => x.t)), got: best(PR.opp[from]), ids: PR.tiles.map(x => x.t) }; }, [n, from]);
    const left = exp.mine.slice();
    for (let i = 0; i < 13; i++) { const j = left.indexOf(exp.ids[i]); if (j >= 0) { left.splice(j, 1); await page.locator('#prack .t').nth(i).click(); } }
    ok((await page.textContent('#ppass')) === label, `button says ${await page.textContent('#ppass')}, not ${label}`);
    await page.click('#ppass');
    const now = await page.evaluate(() => ({ n: PR.tiles.length, ids: new Set(PR.tiles.map(x => x.id)).size, opp: PR.opp.map(o => o.length), got: PR.tiles.filter(x => PR.got.includes(x.id)).map(x => x.t).sort(), sel: PR.sel.size }));
    ok(now.n === 13 && now.ids === 13 && now.opp.join() === '13,13,13' && !now.sel, 'racks: ' + JSON.stringify(now));
    ok(now.got.join() === exp.got.join() && !now.got.includes('J'), `received ${now.got}, expected ${exp.got}`);
    ok((await page.$$('#prack .t.new')).length === n && (await page.$$('.pgot .t')).length === n, 'received tiles are not shown');
    ok((await whole()) === start, 'a tile was lost or made up');
    ok(!(await page.locator('#practice .prob, #pscore').count()), 'the answer shows before the end');
  };
  const WAY = [['Right', 'to the right', 2], ['Across', 'across', 1], ['Left', 'to the left', 0]];
  const round = async (order, title, start) => { for (const k of order) {
    ok((await page.textContent('.psteps .now')) === WAY[k][0] && (await page.textContent('.pround-n')) === title, 'wrong step');
    ok(await page.isDisabled('#ppass') && !(await page.$('#pcheck')), 'can pass with nothing marked, or compare early');
    await pass(3, WAY[k][2], 'Pass 3 ' + WAY[k][1], start);
  } };
  const finish = async (good, names) => {
    await page.locator('#prack .t').first().click(); ok(!(await page.$('#prack .sel')), 'can still mark tiles at the end');
    ok(await page.isDisabled('#pcheck'), 'compare is on before choosing a hand');
    await page.locator('#plist button').first().click(); await page.click('#pcheck');
    ok((await page.textContent('#pscore')).startsWith(`${good} of ${good} good passes`), await page.textContent('#pscore'));
    const got = await page.$$eval('.pround h4', l => l.map(x => x.firstChild.textContent.trim())); ok(got.join() === names.join(), 'passes listed: ' + got);
    ok(JSON.parse(await page.evaluate(() => localStorage.getItem('mj.practice'))).hits >= good, 'passes not counted');
  };
  await page.click('#mprac');
  ok(await page.getAttribute('[data-full="1"]', 'aria-pressed') === 'true', 'Full Charleston is not the default');
  // round 1: both Charlestons, then a courtesy pass of 2
  let start = await whole(); await round([0, 1, 2], 'First Charleston', start);
  await page.locator('#prack .t').first().click(); ok(!(await page.$('#prack .sel')), 'can mark tiles before choosing to go on');
  await page.screenshot({ path: path.join(out, `charleston-ask-${browserName}.png`) });
  await page.click('#pmore'); await round([2, 1, 0], 'Second Charleston', start);
  ok(/Courtesy/.test(await page.textContent('#pstage')), 'no courtesy pass after the second Charleston');
  const offer = await page.evaluate(() => PR.offer); ok(offer >= 0 && offer <= 3, 'offer ' + offer);
  ok((await page.textContent('#ppass')) === (offer ? 'No courtesy pass' : 'Continue'), 'cannot skip the courtesy pass');
  // the offer depends on the deal, so set it to 2 and check it is the limit
  await page.evaluate(() => { PR.offer = 2; }); await page.locator('#plist button').first().click(); await page.click('#prepick');
  await page.screenshot({ path: path.join(out, `charleston-courtesy-${browserName}.png`) });
  const plain = await page.evaluate(() => PR.tiles.map((x, i) => [x.t, i]).filter(x => x[0] !== 'J').slice(0, 3).map(x => x[1]));
  for (const i of plain) await page.locator('#prack .t').nth(i).click();
  ok((await page.$$('#prack .sel')).length === 2, 'can pass more than the player across wants'); for (const i of plain.slice(0, 2)) await page.locator('#prack .t').nth(i).click();
  await pass(2, 1, 'Pass 2 across', start);
  await finish(20, ['1. Right', '2. Across', '3. Left', '4. Left', '5. Across', '6. Right', 'Courtesy pass']);
  await page.waitForFunction(() => { const c = document.querySelector('#pchance'); return !c || !/Working/.test(c.textContent); }, null, { timeout: 15000 });
  await page.locator('.pround summary').first().click();
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page scrolls sideways');
  await page.screenshot({ path: path.join(out, `charleston-result-${browserName}.png`), fullPage: true });
  ok(JSON.parse(await page.evaluate(() => localStorage.getItem('mj.practice'))).tot === 20, 'passes not counted');
  // round 2: stop after the first, and the player across doesn't want to trade
  await page.click('#pnext'); start = await whole(); await round([0, 1, 2], 'First Charleston', start);
  await page.click('#pstop'); ok(/Courtesy/.test(await page.textContent('#pstage')), 'no courtesy pass after stopping');
  await page.evaluate(() => { PR.offer = 0; }); await page.locator('#plist button').first().click(); await page.click('#prepick');
  ok((await page.textContent('#ppass')) === 'Continue', 'no way past a refused courtesy pass'); await page.click('#ppass');
  await finish(9, ['1. Right', '2. Across', '3. Left']);
  // a round saved by an older version counts 3 passes
  await page.evaluate(() => localStorage.setItem('mj.practice', '{"rounds":2,"hits":3,"streak":1,"best":1}')); await page.click('#pnext');
  ok(/Good passes 50%/.test(await page.textContent('.pstats')), await page.textContent('.pstats'));
  // One pass is remembered
  await page.click('[data-full=""]'); ok(!(await page.$('#ppass')) && await page.$('#pcheck'), 'One pass did not open');
  await page.reload(); await page.click('#mprac'); ok(await page.getAttribute('[data-full=""]', 'aria-pressed') === 'true', 'One pass was not remembered');
  await page.setViewportSize({ width: 320, height: 640 }); await page.click('[data-full="1"]');
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'too wide on a small phone');
  ok(!page.errors.length, page.errors.join()); await ctx.close();
});
await test('Game: a whole turn on one screen, with call and throw advice, and your own discards counted', async () => {
  const { ctx, page } = await fresh(); await page.evaluate(() => { window.saved = k => JSON.parse(localStorage.getItem(k)); });
  const st = k => page.evaluate(k => JSON.parse(localStorage.getItem(k)), k), pad = t => page.click(`#gpad .t[data-t="${t}"]`), adv = () => page.textContent('#gadv');
  const fits = async () => page.evaluate(() => ({ bottom: Math.round(document.querySelector('.ghands').getBoundingClientRect().bottom), h: innerHeight, wide: document.documentElement.scrollWidth > innerWidth, n: document.querySelectorAll('.gmh').length, y: scrollY }));
  await page.click('#mgame');
  for (const x of ['#picker', '#results', '#rack', '#apptitle']) ok(!(await page.isVisible(x)), x + ' shows in Game');
  for (const t of ['1B', '1B', '2B', '3B', '3B', '4C', '5C', '6C', '7D', '8D', 'F', 'F', 'J']) await pad(t);
  ok((await page.getAttribute('#gthey', 'aria-pressed')) === 'true', 'not watching discards at 13 tiles');
  // others throw: advice about that tile, nothing on the rack changes
  await pad('9D'); ok((await st('mj.dead')).join() === '9D' && (await st('mj.hand')).length === 13, 'a discard was not marked dead');
  ok(/call/i.test(await adv()), 'no call advice: ' + await adv());
  // a stray tap on the rack must not lose a tile
  await page.locator('#grack .t').first().click(); ok((await st('mj.hand')).length === 13, 'a tap on the rack lost a tile');
  // my turn: draw, then take the suggested throw
  await page.click('#gdrew'); await pad('2D'); ok((await st('mj.hand')).length === 14, 'the draw was not added');
  const go = await page.getAttribute('#grack .go', 'data-t'); ok(go && go !== 'J' && /Throw the/.test(await adv()), 'no throw advice: ' + await adv());
  ok(await page.isDisabled('#gdrew'), 'can draw twice');
  await page.screenshot({ path: path.join(out, `game-throw-${browserName}.png`) });
  await page.click('#gthrew');
  ok((await st('mj.hand')).length === 13 && (await st('mj.dead')).sort().join() === ['9D', go].sort().join(), 'the throw was not counted as dead');
  ok((await page.getAttribute('#gthey', 'aria-pressed')) === 'true', 'did not go back to watching');
  await page.click('#gundo'); ok((await st('mj.hand')).length === 14 && (await st('mj.dead')).join() === '9D', 'Undo did not bring the throw back');
  // throw a different tile by tapping the rack
  const other = await page.evaluate(g => [...document.querySelectorAll('#grack .t')].map(x => x.dataset.t).find(t => t && t !== g && t !== 'J'), go);
  await page.locator(`#grack .t[data-t="${other}"]`).first().click(); ok((await st('mj.dead')).includes(other), 'a tile tapped on the rack was not thrown');
  // everything fits, on a tall phone and a short one
  for (const [w, h] of [[390, 760], [375, 667], [430, 850]]) { await page.setViewportSize({ width: w, height: h }); const f = await fits(); ok(f.n === 3 && f.bottom <= h && !f.wide && f.y === 0, `does not fit ${w}x${h}: ${JSON.stringify(f)}`); await page.screenshot({ path: path.join(out, `game-${w}-${browserName}.png`) }); }
  // percents show and match Play; a reload comes back to Game
  await page.waitForFunction(() => { const p = [...document.querySelectorAll('#game .prob')]; return p.length && document.querySelector('#results').dataset.prob === 'done' && p.every(x => /%/.test(x.textContent)); }, null, { timeout: 15000 });
  const line = await page.textContent('#game .gmh .cl'), pct = await page.textContent('#game .prob');
  await page.reload(); ok(await page.isVisible('#grack'), 'a reload left Game');
  await page.waitForSelector('.gmh'); await page.click('#mplay'); await page.waitForSelector('#results .hand');
  ok(!(await page.isVisible('#game')) && (await page.textContent('#results .hand .cl')) === line, 'Play ranks a different hand first');
  await page.waitForSelector('#results[data-prob="done"]', { timeout: 15000 }); ok((await page.textContent('#results .hand .prob')) === pct, 'Play and Game give different percents');
  // in Play, confirming one tile from a full rack is a discard too
  await page.click('#picker .t[data-t="9C"]'); const was = (await st('mj.dead')).length;
  await page.locator('#results .pass .t').first().click(); await page.click('#passgo');
  ok((await st('mj.hand')).length === 13 && (await st('mj.dead')).length === was + 1, 'a confirmed discard in Play was not counted');
  ok(!page.errors.length, page.errors.join()); await ctx.close();
});
await test('Game: calling a discard, winning, and Simple settings still count discards', async () => {
  const { ctx, page } = await fresh();
  // build a finished hand from the practice card, hold back one tile, and have someone throw it
  const pad = t => page.click(`#gpad .t[data-t="${t}"]`);
  const full = ['1B', '1B', '3B', '3B', '3B', '5B', '5B', '5B', '5B', '7C', '7C', '7C', '9C', '9C']; await page.click('#mgame');
  const last = full.find(t => t !== 'J'), rest = full.slice(); rest.splice(rest.indexOf(last), 1); for (const t of rest) await pad(t);
  await pad(last); ok(/Call it for Mahjong/.test(await page.textContent('#gadv')), await page.textContent('#gadv'));
  await page.click('#gcall'); ok(/Mahjong!/.test(await page.textContent('#gadv')), 'not a win after the call');
  await page.click('#gwon'); ok(JSON.parse(await page.evaluate(() => localStorage.getItem('mj.log'))).length === 1, 'the win was not logged');
  await page.click('#gnew'); ok(await page.evaluate(() => localStorage.getItem('mj.hand') === '[]' && localStorage.getItem('mj.dead') === '[]'), 'New game did not clear');
  await page.evaluate(() => localStorage.setItem('mj.settings', JSON.stringify({ preset: 'simple' }))); await page.reload(); await page.waitForTimeout(500);
  await page.click('#mgame'); for (const t of rest) await pad(t); await pad(last); ok(/Call it for Mahjong/.test(await page.textContent('#gadv')), 'Simple settings turned off the call advice');
  ok(!page.errors.length, page.errors.join()); await ctx.close();
});
await test('Game: card page labels, and locking exposed groups rules out hands and never throws from them', async () => {
  const { ctx, page } = await fresh(); const pad = t => page.click(`#gpad .t[data-t="${t}"]`), adv = () => page.textContent('#gadv'), st = k => page.evaluate(k => JSON.parse(localStorage.getItem(k)), k);
  await page.click('#mgame');
  for (const t of ['2C', '2C', '3C', '3C', '3C', '4C', '4C', '4C', '4C', 'F', 'F', 'N', 'W']) await pad(t);
  // each hand says where it is on the printed card
  ok(await page.$$eval('.gmh .gn', l => l.length && l.every(x => /^Page \d+, \S/.test(x.textContent))), 'no page label: ' + await page.$$eval('.gmh .gn', l => l.map(x => x.textContent).join(' / ')));
  const before = await page.$$eval('.gmh .gn', l => l.map(x => x.textContent));
  // someone throws a 2 Crak: calling it locks the group as exposed
  await pad('2C'); ok(/Call it/.test(await adv()) && /exposed/.test(await adv()), 'no call advice: ' + await adv());
  await page.click('#gcall'); const ex = await st('mj.exp');
  ok(ex.length === 1 && ex[0].length >= 3 && ex[0].every(t => t === '2C' || t === 'J'), 'the called group was not locked: ' + JSON.stringify(ex));
  ok((await page.$$eval('#grack .t.xp', l => l.length)) === ex[0].length, 'the locked tiles do not show on the rack');
  // the throw never comes from the exposed group, and a tap on it does not throw it
  const go = await page.getAttribute('#grack .go', 'data-t'); ok(go && !(await page.$('#grack .t.xp.go')), 'the suggested throw is in the exposed group');
  await page.locator('#grack .t.xp').first().click(); ok((await st('mj.hand')).length === 14 && /exposed/.test(await adv()), 'a tap on an exposed tile threw it');
  // every hand left has a matching group, and none is concealed
  const names = await page.$$eval('.gmh', l => l.map(x => x.textContent));
  ok(names.length && names.every(n => !/ C \d/.test(n)), 'a concealed hand is still shown');
  await page.screenshot({ path: path.join(out, `game-exposed-${browserName}.png`) });
  // lock a second group by hand, then unlock it; Undo brings back the state before
  await page.click('#gthrew'); await page.click('#gxp'); ok(/Expose/.test(await adv()) && await page.isDisabled('#xglock'), 'Expose did not start');
  for (const t of ['4C', '4C', '4C', '4C']) await page.locator(`#grack .t[data-t="${t}"]:not(.xp):not(.sel)`).first().click();
  await page.click('#xglock'); ok((await st('mj.exp')).length === 2 && (await page.$$eval('#grack .t.xp', l => l.length)) === ex[0].length + 4, 'locking by hand did not work');
  await page.click('#gxp'); await page.locator('#grack .t.xp').last().click(); await page.click('#gxp');
  ok((await st('mj.exp')).length === 1, 'unlocking did not work');
  await page.click('#gundo'); ok((await st('mj.exp')).length === 2, 'Undo did not bring the group back');
  // Play shows the same lock and hides what can't be made; New game clears it
  await page.click('#mplay'); await page.waitForSelector('#results .hand');
  ok((await page.textContent('.xnote')).includes('Exposed') && (await page.$$eval('#rack .t.xp', l => l.length)) === ex[0].length + 4, 'Play does not show the exposed groups');
  ok(await page.$$eval('#results .hand .nm', l => l.every(x => /^Page \d+, /.test(x.textContent))), 'Play has no page labels');
  await page.screenshot({ path: path.join(out, `play-exposed-${browserName}.png`) });
  const pass = await page.$$eval('#results .pass .t', l => l.map(x => x.dataset.t)); ok(!pass.includes('4C') && !pass.includes('2C'), 'Play suggests passing an exposed tile: ' + pass);
  await page.click('#newgame'); ok((await st('mj.exp')).length === 0, 'New game kept the exposed groups');
  ok(before.length === 3, 'Game did not show 3 hands'); ok(!page.errors.length, page.errors.join()); await ctx.close();
});
await test('no page errors', async () => { ok(!page.errors.length, page.errors.join(' | ')); });
await page.screenshot({ path: path.join(out, `app-${browserName}.png`), fullPage: true });
await ctx.close();

await test('starting settings in the card file reach a new player', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  const card = JSON.parse(FIXTURE); card.settings = { preset: 'simple', need: true, conc: true, guru: true, pass3: false, safe: false, chance: false, pin: false, dead: false, call: false, jx: false, deal: false };
  await page.route('**/mahjong_hands.json', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify(card) }));
  await page.route('**/fonts.g*/**', r => r.abort());
  await page.goto(APP); await page.waitForTimeout(1200);
  ok(!(await page.isVisible('.mode')), 'did not follow the card settings');
  await page.click('#setbtn'); await page.waitForSelector('#setdlg:not([hidden])');
  ok((await page.getAttribute('#psimple', 'aria-pressed')) === 'true', 'Simple not shown as chosen');
  const ver = await page.textContent('#setver');
  ok(/^Mahjong Hand Finder v\d+\.\d+ · 2026 card · build \d{8}-\d{4}$/.test(ver), 'version not shown in Settings: ' + ver);
  const help = await page.$$eval('.helpgrid a', l => l.map(a => a.href));
  ok(help.length === 3 && help.every(h => h.startsWith('https://apexfoundryworks.com/mahjong/')), 'help links wrong: ' + help);
  await page.click('#shareapp'); await page.waitForTimeout(200);
  ok(/apexfoundryworks\.com\/mahjong|copied/.test(await page.textContent('#sharemsg')), 'Share the app gave no message');
  ok(!page.errors.length, page.errors.join(' | '));
  await ctx.close();
});

await test('Publish without a password uploads a plain card, and publishing locked again asks for the new password twice', async () => {
  const { webcrypto: c } = await import('node:crypto'); const b = x => Buffer.from(x).toString('base64');
  const salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
  const base = await c.subtle.importKey('raw', Buffer.from('card-pass-1'), 'PBKDF2', false, ['deriveKey']);
  const key = await c.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 1000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  let repo = JSON.stringify({ locked: true, encrypted: { iter: 1000, salt: b(salt), iv: b(iv), data: b(await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, Buffer.from(FIXTURE))) } });
  const puts = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await ctx.newPage(); page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
  await page.route('**/fonts.g*/**', r => r.abort());
  await page.route('**/mahjong/mahjong_hands.json', r => r.fulfill({ contentType: 'application/json', body: FIXTURE }));
  await page.route('https://api.github.com/**', r => {
    const u = new URL(r.request().url()), m = r.request().method();
    if (m === 'PUT') { const body = JSON.parse(r.request().postData()); puts.push({ path: u.pathname, text: Buffer.from(body.content, 'base64').toString('utf8') });
      if (u.pathname.endsWith('/mahjong/mahjong_hands.json')) repo = puts.at(-1).text;
      return r.fulfill({ contentType: 'application/json', body: '{"content":{"sha":"new"}}' }); }
    if (u.pathname.endsWith('/mahjong/backups')) return r.fulfill({ contentType: 'application/json', body: '[]' });
    if (u.pathname.endsWith('/mahjong/mahjong_hands.json')) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ sha: 'old', content: Buffer.from(repo).toString('base64') }) });
    return r.fulfill({ status: 404, body: '{}' });
  });
  await page.addInitScript(() => localStorage.setItem('mj.ghtoken', 'github_pat_' + 'x'.repeat(30)));
  await page.goto(APP); await page.waitForTimeout(1200);
  await page.click('#setbtn'); await page.click('#admsign');
  await page.fill('#lpw', 'admin123'); await page.fill('#lpw2', 'admin123'); await page.press('#lpw2', 'Enter');
  await page.waitForSelector('#setdlg:not([hidden])'); await page.click('#admtools'); await page.waitForTimeout(700);
  await page.click('#atab-publish');
  ok(await page.isVisible('#ghpw') && !(await page.isChecked('#ghopen')), 'Publish should start locked, with the password box');
  await page.click('.sw:has(#ghopen)');
  ok(await page.isHidden('#ghpw'), 'password box still shown without a password');
  const msg = () => page.textContent('#ghmsg');
  await page.click('#ghpub'); await page.waitForFunction(() => /Confirm publish/.test(document.querySelector('#ghpub').textContent));
  ok(/anyone with the link/.test(await msg()), 'no warning before publishing without a password: ' + await msg());
  await page.click('#ghpub'); await page.waitForFunction(() => /Published/.test(document.querySelector('#ghmsg').textContent));
  ok(/without a password/.test(await msg()), 'done message: ' + await msg());
  const main = puts.find(x => x.path.endsWith('/mahjong/mahjong_hands.json')), bk = puts.find(x => x.path.includes('/backups/'));
  ok(bk && JSON.parse(bk.text).encrypted, 'the locked file was not backed up first');
  const plain = JSON.parse(main.text);
  ok(!plain.encrypted && Array.isArray(plain.sections) && plain.sections.length, 'uploaded card is not plain');
  // lock it again: the file on GitHub has no password, so the new one is typed twice
  await page.click('.sw:has(#ghopen)');
  await page.fill('#ghpw', 'card-pass-2'); await page.click('#ghpub');
  await page.waitForFunction(() => !document.querySelector('#ghpw2row').hidden);
  ok(/no password now/.test(await msg()), 'did not ask to type the new password again: ' + await msg());
  await page.fill('#ghpw2', 'card-pass-2'); await page.click('#ghpub');
  await page.waitForFunction(() => /Confirm publish/.test(document.querySelector('#ghpub').textContent)); await page.click('#ghpub');
  await page.waitForFunction(() => /Published/.test(document.querySelector('#ghmsg').textContent));
  ok(JSON.parse(repo).encrypted, 'publishing with a password did not lock the card');
  ok(!page.errors.length, page.errors.join(' | '));
  await ctx.close();
});

await test('Ask for the password: off by default and stays signed in, even after a card update; on asks again', async () => {
  const { webcrypto: c } = await import('node:crypto'); const b = x => Buffer.from(x).toString('base64');
  const lock = async pw => { const salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
    const base = await c.subtle.importKey('raw', Buffer.from(pw), 'PBKDF2', false, ['deriveKey']);
    const key = await c.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 1000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    return JSON.stringify({ locked: true, encrypted: { iter: 1000, salt: b(salt), iv: b(iv), data: b(await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, Buffer.from(FIXTURE))) } }); };
  let body = await lock('test-pass-1');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route('**/fonts.g*/**', r => r.abort());
  await ctx.route('**/mahjong_hands.json', r => r.fulfill({ contentType: 'application/json', body }));
  // a new tab has an empty session, like closing the app and opening it again
  const open = async () => { const p = await ctx.newPage(); await p.goto(APP); await p.waitForTimeout(900); return p; };
  const loaded = p => p.waitForFunction(() => /hands loaded/.test(document.querySelector('#cardmsg').textContent), null, { timeout: 5000 });
  const unlock = async (p, pw) => { await p.fill('#lpw', pw); await p.press('#lpw', 'Enter'); await loaded(p); };
  const flip = async p => { await p.click('#setbtn'); if (await p.isVisible('#admsign')) { await p.click('#admsign'); await p.fill('#lpw', 'admin123'); if (await p.isVisible('#lpw2')) await p.fill('#lpw2', 'admin123'); await p.press('#lpw', 'Enter'); await p.waitForSelector('#setdlg:not([hidden])'); }
    await p.click('.sw:has(#setlogin)'); await p.click('#setclose'); };
  // off by default: asks once, then stays signed in
  let p = await open(); ok(await p.isVisible('#lock'), 'a locked card did not ask the first time'); await unlock(p, 'test-pass-1'); await p.close();
  p = await open(); ok(!(await p.isVisible('#lock')), 'default (off): asked again'); await loaded(p); await p.close();
  body = await lock('test-pass-1');
  p = await open(); ok(!(await p.isVisible('#lock')), 'off: asked after a card update with the same password'); await loaded(p); await p.close();
  body = await lock('test-pass-2');
  p = await open(); ok(await p.isVisible('#lock'), 'a changed password did not ask'); await unlock(p, 'test-pass-2'); await p.close();
  // turned on: asks in every new session
  p = await open(); await loaded(p); await flip(p); await p.waitForTimeout(300); await p.close();
  p = await open(); ok(await p.isVisible('#lock'), 'turned on: did not ask'); await unlock(p, 'test-pass-2'); await p.close();
  p = await open(); ok(await p.isVisible('#lock'), 'on: a new session did not ask'); await unlock(p, 'test-pass-2');
  // turned off again: stays signed in
  await flip(p); await p.waitForTimeout(300); await p.close();
  p = await open(); ok(!(await p.isVisible('#lock')), 'turned back off: still asked'); await loaded(p);
  await ctx.close();
});

if (browserName === 'chromium') {
  await test('opens offline after one visit', async () => {
    const { ctx, page } = await fresh({ sw: true });
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
    await page.reload(); await page.waitForTimeout(1000);
    await ctx.setOffline(true);
    const p2 = await ctx.newPage();
    await p2.goto(APP); await p2.waitForTimeout(1200);
    ok((await p2.title()).includes('Mahjong'), 'did not open offline');
    ok((await p2.$$eval('#picker .t', l => l.length)) > 30, 'picker missing offline');
    await ctx.close();
  });
}

await browser.close(); server.close();
console.log(`Mahjong Hand Finder smoke tests (${browserName})\n` + results.join('\n') + `\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
