// Checks for the g7ops round-1 fixes (screens-ops.js, styles-ops.css).
// Run from the repo root:  node tests/prototype-ops/ops-fix1.check.cjs
// Needs Playwright (preinstalled) and internet for fonts and photos, like shoot.py.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const PROTO = process.env.PROTO || path.join(ROOT, 'design/prototype-v2'); // PROTO=<dir> runs the same checks on another copy (e.g. the base)
const src = readFileSync(path.join(PROTO, 'screens-ops.js'), 'utf8');
const IDS = [...src.matchAll(/^desk\('((?:venue|admin)-[\w-]+)'/gm)].map(m => m[1]);

(async () => {
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1480, height: 1000 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
const open = async (id, theme = 'light') => {
  await page.goto(`file://${PROTO}/index.html?screen=${id}&theme=${theme}&shoot=1`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForSelector('.ops', { timeout: 20000 });
  await page.waitForTimeout(700);
};

let fails = 0, n = 0;
const ok = (name, cond, detail = '') => { n++; if (!cond) fails++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  <- ' + detail}`); };

/* ---- 1 (major): a guess can never be published as a fact ---- */
await open('venue-menu');
let r = await page.evaluate(() => {
  const btns = [...document.querySelectorAll('.o-cf button')];
  const selRows = [...document.querySelectorAll('tr.sel, tbody tr')].slice(0, 2);
  return {
    texts: btns.map(b => b.textContent.trim()),
    disabledGate: btns.some(b => /Set 4 marks first/.test(b.textContent) && b.disabled),
    confirmPresent: btns.some(b => /Confirm 2 dishes/.test(b.textContent)),
    foot: document.querySelector('.o-cf .fn')?.textContent.trim(),
    guessesInSelected: selRows.map(tr => tr.querySelectorAll('.o-al.s').length),
    guessesWired: [...document.querySelectorAll('tbody .o-al.s')].every(e => e.dataset.go === 'venue-menu-marks'),
  };
});
ok('venue-menu: Confirm is disabled and reads "Set 4 marks first" while selected rows hold "?"', r.disabledGate && !r.confirmPresent, JSON.stringify(r.texts));
ok('venue-menu: foot copy tells the venue to set every ? to Contains or None', r.foot === 'Set every ? to Contains or None, then confirm.', r.foot);
ok('venue-menu: the 4 guesses on the 2 selected rows are tappable and lead to the set state', r.guessesInSelected[0] === 2 && r.guessesInSelected[1] === 2 && r.guessesWired, JSON.stringify(r.guessesInSelected));
await open('venue-menu-marks');
r = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('tbody tr')].slice(0, 2);
  const c = [...document.querySelectorAll('.o-cf button')].find(b => /Confirm 2 dishes/.test(b.textContent));
  return { guesses: rows.map(tr => tr.querySelectorAll('.o-al.s').length), enabled: c && !c.disabled, go: c?.dataset.go };
});
ok('venue-menu-marks: no "?" left on the selected rows, Confirm 2 dishes enabled, leads to the confirmed view', r.guesses[0] === 0 && r.guesses[1] === 0 && r.enabled && r.go === 'venue-menu-confirmed', JSON.stringify(r));
await open('venue-menu');
const glyph = await page.evaluate(() => {
  const o = document.querySelector('.o-al.s'); const R = o.getBoundingClientRect();
  const rg = document.createRange(); rg.selectNodeContents(o); const T = rg.getBoundingClientRect();
  return Math.abs((T.top + T.height / 2) - (R.top + R.height / 2));
});
ok('venue-menu: the "?" glyph sits within 1.5px of the ring centre', glyph <= 1.5, glyph.toFixed(2));
const heads = await page.evaluate(() => { const h = [...document.querySelectorAll('th.o-alg-col')].map(e => e.getBoundingClientRect().width); return h; });
ok('venue-menu: allergen columns are 64px wide', heads.every(w => Math.abs(w - 64) < 1), heads.join(','));

/* ---- 2 (major): every main screen's filled primary goes somewhere; every screen is reachable ---- */
const MAIN = ['venue-menu-marks', 'venue-bookings', 'venue-reviews', 'venue-remove', 'admin-queue', 'admin-takedowns', 'admin-desk', 'admin-sources-purge'];
for (const id of MAIN) {
  await open(id);
  const bad = await page.evaluate(() => [...document.querySelectorAll('.ops button.btn')]
    .filter(b => !/\b(ghost|plain|tinted|icon|disabled)\b/.test(b.className) && !b.disabled && !b.dataset.go).map(b => b.textContent.trim()));
  const primaries = await page.evaluate(() => [...document.querySelectorAll('.ops button.btn')].filter(b => !/\b(ghost|plain|tinted|icon|disabled)\b/.test(b.className)).length);
  ok(`${id}: the filled primary has a next state (${primaries} filled button)`, bad.length === 0 && primaries >= 1, bad.join('|'));
}
const edges = {};
for (const id of IDS) {
  await open(id);
  edges[id] = await page.evaluate(() => [...new Set([...document.querySelectorAll('.ops [data-go]')].map(e => e.dataset.go))]);
}
const seen = new Set(); const todo = ['venue-claim', 'admin-queue'];
while (todo.length) { const k = todo.pop(); if (seen.has(k) || !edges[k]) continue; seen.add(k); todo.push(...edges[k]); }
const lost = IDS.filter(i => !seen.has(i));
const must = lost.filter(i => !/-(error|empty)$/.test(i) || /^(venue-(menu|bookings|remove|listing)|admin-sources)-empty$/.test(i));
ok(`every main, step and loading screen, and the fresh-venue and no-match empties, can be reached by tapping (${IDS.length - lost.length} of ${IDS.length} screens reachable)`, must.length === 0, must.join(', '));
console.log(`INFO  reachable only from the board (not asserted): ${lost.filter(i => !must.includes(i)).join(', ')}`);
const dangling = Object.entries(edges).flatMap(([a, t]) => t.filter(x => /^(venue|admin)-/.test(x) && !IDS.includes(x) && x !== 'web-place').map(x => `${a}->${x}`));
ok('no link points at a screen that does not exist', dangling.length === 0, dangling.join(', '));
for (const [id, want] of [['admin-sources-lead', 'admin-sources-purge'], ['admin-sources', 'admin-sources-lead']]) ok(`${id} leads to ${want}`, edges[id].includes(want));

/* ---- 3 (major): venue-claim ---- */
await open('venue-claim');
r = await page.evaluate(() => {
  const labs = [...document.querySelectorAll('.stats .lab, .stats .l, .stats > * > *:last-child')].map(e => ({ t: e.textContent.trim(), h: e.getBoundingClientRect().height }));
  const h = [...document.querySelectorAll('.t2')].find(e => /What you get/.test(e.textContent));
  const card = h.nextElementSibling.querySelector('.card');
  const tiles = [...h.nextElementSibling.querySelectorAll('.card')].map(c => c.getBoundingClientRect().height);
  const rows = [...document.querySelectorAll('.li[data-go="venue-claim-error"]')].map(e => ({ chev: !!e.querySelector('.chev'), h: e.getBoundingClientRect().height }));
  return { labs, dx: Math.abs(h.getBoundingClientRect().left - card.getBoundingClientRect().left), tiles, rows, text: document.body.innerText };
});
ok('venue-claim: stat labels stay on one line', r.labs.length >= 3 && r.labs.every(l => l.h < 20) && /views, 30 days/.test(r.text) && /requests/.test(r.text), JSON.stringify(r.labs));
ok('venue-claim: "What you get, free" lines up with the tiles', r.dx < 1, String(r.dx));
ok('venue-claim: all four tiles are the same height', new Set(r.tiles.map(Math.round)).size === 1, r.tiles.join(','));
ok('venue-claim: both fallbacks are tappable rows with a chevron leading to venue-claim-error', r.rows.length === 2 && r.rows.every(x => x.chev), JSON.stringify(r.rows));
const ctl = await page.evaluate(() => [...document.querySelectorAll('.ops [data-go]')].map(e => `${e.textContent.trim()}>${e.dataset.go}`));
ok('venue-claim: Help on WhatsApp, Find your venue and Venue terms all go somewhere', ['Help on WhatsApp', 'Find your venue', 'Venue terms'].every(t => ctl.some(c => c.startsWith(t + '>'))), ctl.join(' | '));
await open('venue-claim-done');
ok('venue-claim-done: the venue card says Claimed, not "Not claimed yet"', await page.evaluate(() => /Claimed/.test(document.querySelector('.o-cb').innerText) && !/Not claimed yet/.test(document.body.innerText)));

/* ---- 4 (major): venue-listing value column ---- */
await open('venue-listing');
r = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.tbl tbody tr')];
  const w = rows[0].children[1].getBoundingClientRect().width;
  const nl = e => { const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].map(x => Math.round(x.top))).size; };
  const lines = rows.map(tr => { const td = tr.children[1]; const leaves = td.querySelectorAll('div:not(:has(div)), .s'); return leaves.length ? [...leaves].map(nl) : [nl(td)]; });
  const cols = [...document.querySelectorAll('.tbl colgroup col')].map(c => c.style.width);
  const cap = [...document.querySelectorAll('.o-cb.fn')].find(e => /4 photos/.test(e.textContent));
  const ready = [...document.querySelectorAll('.o-dl .cp')].find(e => /confirmed|to check/.test(e.textContent));
  const act = rows.map(tr => tr.lastElementChild.querySelector('button').scrollWidth <= tr.lastElementChild.clientWidth + 1);
  return { w, lines, cols, cap: nl(cap), ready: nl(ready), act };
});
ok('venue-listing: "What guests see" is at least 320px wide', r.w >= 320, r.w.toFixed(0));
ok('venue-listing: column widths are 130 / auto / 150 / 88 / 76', r.cols.join() === '130px,,150px,88px,76px', r.cols.join());
ok('venue-listing: no value wraps to a second line (every value line is one line)', r.lines.flat().every(x => x === 1), JSON.stringify(r.lines));
ok('venue-listing: row actions are not clipped', r.act.every(Boolean));
ok('venue-listing: photo caption and checklist sub-line are one line each', r.cap === 1 && r.ready === 1, `${r.cap} ${r.ready}`);

/* ---- 5 (major): admin-desk ---- */
await open('admin-desk');
r = await page.evaluate(() => {
  const rows = [...document.querySelectorAll('.o-tl .o-e')];
  const neutral = getComputedStyle(document.querySelector('.o-tl .o-e span:last-child')).color;
  const colours = rows.map(e => getComputedStyle(e.lastElementChild).color);
  const dots = rows.map(e => getComputedStyle(e.querySelector('.o-pt')).backgroundColor);
  const cls = rows.map(e => e.className);
  const clipped = [...document.querySelectorAll('.ops .ell, .ops .o-m, .ops .o-t')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 40));
  const cards = [...document.querySelectorAll('.card')];
  const hand = cards.find(c => /Angry guest/.test(c.textContent));
  const hb = hand.querySelector('button').getBoundingClientRect(), hc = hand.getBoundingClientRect();
  const foot = document.querySelector('.o-cf button').closest('.o-cf').getBoundingClientRect();
  const body = [...document.querySelectorAll('.o-cb')].find(b => /What happened/.test(b.textContent));
  const last = Math.max(...[...body.querySelectorAll('.cp, .o-script')].map(e => e.getBoundingClientRect().bottom));
  const header = [...document.querySelectorAll('.o-ch')].find(e => /Kanzi/.test(e.textContent)).innerText;
  return { colours, neutral, dots, cls, clipped, handFill: hb.width / (hc.width - 32), gap: foot.top - last, header };
});
ok('admin-desk: timeline text is one neutral colour (colour only on the dot)', r.colours.every(c => c === r.neutral) && r.cls.every(c => !/(^|\s)(wn|er|ok)(\s|$)/.test(c)) && new Set(r.dots).size >= 3, JSON.stringify([r.colours, r.cls]));
ok('admin-desk: no header, hold or stuck line is cut off', r.clipped.length === 0, r.clipped.join(' | '));
ok('admin-desk: the centre card header is two short lines', /^Kanzi Rooftop\s+Tonight 8:00pm · 6 people/.test(r.header.replace(/\n+/g, ' ')), r.header);
ok('admin-desk: the venue contact sits at the bottom, no more than 40px above the action bar', r.gap <= 40, r.gap.toFixed(0));
ok('admin-desk: the hand-over button is full width in its card', r.handFill > 0.95, r.handFill.toFixed(2));

/* ---- minors fixed on lines we changed ---- */
await open('venue-bookings');
ok('venue-bookings: allergy line says peanut-free 30, peanut 6, not checked 6', await page.evaluate(() => /30 dishes confirmed peanut-free, 6 contain peanut, 6 not checked yet/.test(document.body.innerText)));
await open('venue-bookings-error');
ok('venue-bookings-error: no skeleton beside the error card', await page.evaluate(() => !document.querySelector('.skel') && /Pick a booking/.test(document.body.innerText)));
for (const [id, bad] of [['venue-menu-empty', 'menu'], ['venue-bookings-empty', 'bookings'], ['venue-reviews-empty', 'reviews']]) {
  await open(id);
  const t = await page.evaluate(() => [...document.querySelectorAll('.o-it')].filter(e => e.querySelector('.cnt')).map(e => e.textContent.trim()));
  ok(`${id}: the empty section shows no badge`, !t.some(x => x.toLowerCase().startsWith(bad === 'menu' ? 'menu' : bad)), t.join(' | '));
}
for (const [id, nav] of [['admin-queue-empty', 'Verification queue'], ['admin-takedowns-empty', 'Takedowns']]) {
  await open(id);
  const t = await page.evaluate(n => [...document.querySelectorAll('.o-it')].filter(e => e.textContent.includes(n)).map(e => e.textContent.trim()), nav);
  ok(`${id}: the empty section shows no count`, t.every(x => !/\d/.test(x)), t.join(' | '));
}
await open('admin-queue');
const red = await page.evaluate(() => [...document.querySelectorAll('.o-it')].filter(e => /Takedowns|Bookings desk/.test(e.textContent)).map(e => [e.textContent.trim().replace(/\d+/g, '').trim(), [...e.querySelectorAll('.cnt')].map(c => (c.className.includes('neutral') ? 'n' : 'red') + c.textContent)]));
ok('admin sidebar: red badge = late count (1 takedown, 2 stuck), neutral = total', JSON.stringify(red) === JSON.stringify([['Takedowns', ['red1', 'n5']], ['Bookings desk', ['red2', 'n4']]]), JSON.stringify(red));
ok('admin sidebar: the footer time range is on one line', await page.evaluate(() => { const s = [...document.querySelectorAll('.o-foot span')].find(e => /10:00/.test(e.textContent)); return s && s.getClientRects().length === 1; }));
await open('admin-takedowns-error');
ok('admin-takedowns-error: one control for the purge (primary only, no second "Run again")', await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => /Run (the purge )?again/.test(b.textContent)).length === 1));
await open('venue-claim');
ok('no script errors on any screen opened', errors.length === 0, errors.slice(0, 2).join(' | '));

await browser.close();
console.log(`\n${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);

})().catch(e => { console.error(e); process.exit(2); });
