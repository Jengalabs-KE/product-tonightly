/* Plansy prototype v2: play and rewards (decision 43): streaks, Stamps earned, crew board, challenges, reactions, Tonight's drop, level.
   Group 'game'. Content is made up. Motion for these screens lives in motion.html; the spec is MOTION-AND-PLAY.md.
   Built from the kit (KIT.md): kitCard, callout, tag, statusText, chip({react}), ringProgress, stepBar, countdown, composer, li, grp, states.
   Play-only parts stay here (prefix gm): the flame, week dots, the big Stamp, confetti, the wrapped drop, the podium, the 7-day bars.
   Guardrails shown on the screens: push caps (#11), quiet hours (#13), real counts only (#42), nothing to buy (#40),
   no shame (no last place, no down arrows, arrows only on your own row and only up), Jacaranda only for Tilly and Maybe. */

/* ---------- play-only parts (prefixed gm so they never clash with other screen files) ---------- */
/* the streak flame: the one warm mark in the app. live = flickers twice on open, then rests */
const gmFlame = (size = '', live = false) => `<span class="${cx('gm-flame', size, live && 'live')}">${IF('fire')}</span>`;
/* week dots for a streak: [label, state]; state: done, miss, now */
const gmWeeks = weeks => `<div class="gm-weeks">${weeks.map(([d, st]) => `<div class="w ${st}"><span class="c">${st === 'done' ? IF('fire') : st === 'now' ? I('hourglass-medium') : ''}</span><span class="cp">${d}</span></div>`).join('')}</div>`;
/* kit Stamp at a list size (KIT REQUEST: a size option on .stamp) */
const gmStamp = (icon, k = 'lock', s = 40) => `<span class="stamp ${k}" style="width:${s}px;height:${s}px">${k === 'lock' ? I(icon) : IF(icon)}</span>`;
/* the big Stamp on its moment: drops in, shines once (KIT REQUEST: stamp size + shine) */
const gmMedal = icon => `<div class="gm-medal"><span class="face">${IF(icon)}</span></div>`;
/* confetti falls once live and is gone at rest and in shots (MOTION-AND-PLAY: rest state); brand colours, no Jacaranda; seeded so shots are stable */
function gmConfetti(n = 30, seed = 11) {
  let x = seed; const rnd = () => (x = (x * 9301 + 49297) % 233280) / 233280;
  return `<div class="gm-confetti">${Array.from({ length: n }, (_, i) => {
    const l = Math.round(rnd() * 100), t = Math.round(rnd() * 100), r = Math.round(rnd() * 360);
    return `<i class="k${i % 3} c${(i + (i >> 2)) % 3}" style="left:${l}%;top:${t}%;rotate:${r}deg;--d:${(rnd() * .5).toFixed(2)}s"></i>`;
  }).join('')}</div>`;
}
/* the wrapped drop (before 5pm): Cobalt paper, white ribbon */
const gmWrapped = (size = '', label = '') => `<div class="${cx('gm-wrap', size)}"><span class="rib v"></span><span class="rib h"></span><span class="bow">${IF('gift')}</span>${label ? `<span class="lbl">${label}</span>` : ''}</div>`;
/* reaction chip (kit) with a burst that only plays live, once, on tap (motion #1). At rest and in shots: no particles */
const gmReact = (label, icon, n, on = false, burst = false, size = '') => {
  /* the count rides in the label so it keeps the chip's colour when on (KIT REQUEST: .chip.react.on b) */
  const c = chip(`${label}${n !== '' ? `${label ? ' ' : ''}<span class="tnum">${n}</span>` : ''}`, { react: true, icon, on, size });
  return burst ? `<span class="gm-rx">${c}<span class="gm-burst" aria-hidden="true">${Array.from({ length: 8 }, (_, i) => `<b style="--a:${i * 45}deg"></b>`).join('')}</span></span>` : c;
};
const gmXP = (t, size = 'sm') => tag(t, { tone: 'pri', icon: 'lightning', size });
/* small photo with a done tick (stamp-earned trio, last drops) */
const gmProof = (p, name, meta, done = true) => `<div>${ph(p, { w: 112, h: 112, cls: 'r-md gm-sq', inner: done ? `<div class="tr">${check(true, { done: true })}</div>` : '' })}<div class="fn semi ell mt-2">${name}</div><div class="cp mu ell">${meta}</div></div>`;
const NAV_SPACE = '<div class="sb-space"></div><div class="gm-navsp"></div>';

/* ================= Crew streak ================= */
screen('streak', { group: 'game', name: 'Crew streak: 3 Fridays in a row' }, () => `
${sbar()}${nav({ back: 'crews', title: 'Crew streak', right: gb('export') })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle("Amani's crew", '<div class="subt">Streak · 5 in the crew</div>')}
  <div class="pad mt-4">${kitCard(`
    <div class="row between gm-top">
      <div><div class="row gap-2 gm-base"><span class="dxl tnum">3</span><span class="t3">Fridays in a row</span></div>
        <div class="fn t-2 mt-1">Best so far: <b class="strong">5 Fridays</b>, Aug to Sep</div></div>
      ${gmFlame('xl', true)}
    </div>
    ${gmWeeks([['24 Oct', 'done'], ['31 Oct', 'miss'], ['7 Nov', 'miss'], ['14 Nov', 'done'], ['21 Nov', 'done'], ['28 Nov', 'done'], ['5 Dec', 'now']])}`, { hero: true })}</div>
  <div class="pad mt-3">${callout({ icon: 'calendar-check', tone: 'pri', title: 'This week: Friday dinner is booked', body: 'Saffron Yard, Fri 8pm, all 5 in. When you go, the flame grows to 4.', action: btn('Open Friday dinner', { kind: 'tinted', size: 'sm', full: false, go: 'booked' }) })}</div>
  <div class="mt-6">${grp([
    li({ plainIcon: 'users-three', title: '3 or more of the crew go out together', sub: 'Booked through Plansy, or "we went" on the night' }),
    li({ plainIcon: 'calendar-blank', title: 'Any day counts, once a week', sub: 'Friday is your usual. Saturday brunch keeps it too.' }),
    li({ plainIcon: 'pause-circle', title: '1 pause a month, free', sub: 'The flame waits. 1 left in December.' }),
  ], { head: 'What keeps the streak', cls: 'ico-rows', foot: 'A streak can\'t be bought or repaired with money. Missing a week starts a new one.' })}</div>
  <div class="mt-6">${grp([
    li({ lead: gmStamp('users-three'), title: '5 Fridays: the Regulars Stamp', sub: '2 more weeks · for all 5 of you' }),
    li({ lead: gmStamp('crown-simple'), title: '10 Fridays: crew flair', sub: 'A gold edge on your crew card' }),
    li({ plainIcon: 'ranking', title: 'Crew board', sub: 'December · you\'re 2nd', chev: true, go: 'crew-board' }),
  ], { head: 'Next for the crew', cls: 'ico-rows' })}</div>
  <div class="mt-6">${grp([
    li({ lead: avStack(['Achieng', 'Nia', 'Halima'], 24, { ring: 'var(--card)' }), title: 'Brunch crew', sub: '2 Sundays · Sunday is open', chev: true, go: 'crews' }),
    li({ lead: avStack(['Dev', 'Otieno', 'Sami'], 24, { ring: 'var(--card)' }), title: 'Work crew', sub: 'Paused by Dev till January', chev: true, go: 'crews' }),
  ], { head: 'Your other crews', cls: 'ico-rows' })}</div>
  <div class="grp-f mt-2">One reminder at most, Thursday 12pm, and only if nothing is planned. It uses your 1 alert a day and never comes in quiet hours.</div>
</div>${tabbar('plan')}${hbar()}`);

/* ================= Stamp earned (full-screen moment) ================= */
screen('stamp-earned', { group: 'game', name: 'Stamp earned: Rooftop regular', cls: 'plain' }, () => `
<div class="ambient"><img src="${photoURL('sundowner', 200, 300)}" alt=""></div>
${sbar()}${nav({ back: 'profile', close: true, collapses: false })}
<div class="main no-tabs">
  ${NAV_SPACE}
  <div class="gm-moment">
    ${gmConfetti()}
    ${gmMedal('buildings')}
    <div class="mt-5">${gmXP('+120 XP', '')}</div>
    <div class="dsp mt-2">Rooftop regular</div>
    <div class="sb t-2 mt-1 gm-measure">3 rooftops in Westlands since October. 4% of Plansy people in Nairobi hold it.</div>
  </div>
  <div class="pad mt-6"><div class="gm-trio">${gmProof('lantern', 'Lantern House', '14 Nov · Booked')}${gmProof('kanzi', 'Kanzi Rooftop', '22 Nov · Visited')}${gmProof('lantern2', 'Skyline Terrace', 'Last night · Booked')}</div></div>
  <div class="mt-6">${grp([
    li({ lead: gmStamp('crown-simple'), title: 'Next: Rooftop royalty', sub: `3 of 6 rooftops<div class="mt-2">${barProgress(.5, '', { size: 'md' })}</div>` }),
    li({ lead: avStack(['Kamau', 'Zara'], 28, { ring: 'var(--surface-alt)' }), title: 'Kamau and Zara have it too', right: btn('Plan a rooftop', { kind: 'plain', size: 'sm', full: false, go: 'new-plan' }) }),
  ], { cls: 'ico-rows' })}</div>
  <div class="grp-f mt-2">Stamps come from places you went (Visited, or Booked with Plansy). None can be bought.</div>
  <div class="gm-docksp"></div>
</div>
${dock(btn('Share your Stamp', { icon: 'export' }) + btn('See all Stamps · 7 of 24', { kind: 'plain', go: 'profile' }))}${hbar()}`);

/* ================= Monthly city challenges ================= */
const GM_CHALLENGES = [
  { p: 'thornhill', t: 'First brunch in Karen', n: '0 of 1', f: 0, r: 'Karen brunch Stamp' },
  { p: 'saffronDish', t: '3 cuisines new to you', n: '2 of 3', f: .66, r: 'Explorer flair' },
  { p: 'kiko', t: '5 Takes with a photo', n: '2 of 5', f: .4, r: 'Shutter Stamp' },
  { p: 'jazz', t: 'Live music, twice', n: '1 of 2', f: .5, r: 'Encore Stamp' },
];
screen('challenges', { group: 'game', name: 'Challenges: December in Nairobi' }, () => `
${sbar()}${nav({ back: 'tonight', title: 'Challenges' })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Challenges', '<div class="subt">December in Nairobi · <b>29 days left</b></div>')}
  <div class="pad mt-4" data-go="explore">${ph('lantern', { w: 361, h: 250, cls: 'r-xl gm-hero', scrim: true, pos: 'center 35%', inner: `<div class="tl">${tag("This month's big one", { glass: true, icon: 'buildings' })}</div>
    <div class="ov"><div class="row between gm-end"><div class="grow"><div class="t2">3 new rooftops</div><div class="fn gm-onph">Wanjiru, Kamau and 4,812 in Nairobi joined</div></div>${ringProgress(.34, { size: 56, stroke: 6, inner: '<span class="fn-em tnum">1/3</span>' })}</div></div>` })}</div>
  <div class="mt-6">${grp(GM_CHALLENGES.map(c => li({ img: c.p, title: c.t, sub: `${c.n} · ${c.r}<div class="mt-2">${barProgress(c.f, '', { size: 'md' })}</div>`, cls: 'gm-ch', chev: true, go: 'explore' })), { head: 'Yours this month', cls: 'img-rows' })}</div>
  <div class="mt-6">${grp([
    li({ lead: gmStamp('map-pin', 'prim'), title: 'Westlands week', sub: 'November · earned 28 Nov' }),
    li({ lead: gmStamp('chat-circle-text', 'ink'), title: 'Takes in Swahili or Sheng', sub: 'November · earned 19 Nov' }),
    li({ plainIcon: 'list-bullets', title: 'See all 5', chev: true, go: 'profile' }),
  ], { head: 'Done this year · 5 of 12', cls: 'ico-rows' })}</div>
  <div class="grp-f mt-2">Rewards are Stamps and profile flair, never money or discounts. Places count when you went (Visited, or Booked with Plansy). A Take counts whatever its rating. Venues can't sponsor a challenge.</div>
</div>${tabbar('home')}${hbar()}`);

/* ================= Crew board (no shame: podium of 3, everyone else unranked, arrows only on your own row and only up) ================= */
screen('crew-board', { group: 'game', name: 'Crew board: this month' }, () => {
  const pod = [['Amani', 2, 590], ['Wanjiru', 1, 640], ['Kamau', 3, 455]];
  return `${sbar()}${nav({ back: 'streak', title: 'Crew board' })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Crew board', '<div class="subt">Amani\'s crew · <b>December</b> · starts fresh 1 Jan</div>')}
  <div class="mt-4">${seg(['This month', 'Last month', 'All time'], 0)}</div>
  <div class="pad mt-4">${kitCard(`<div class="gm-pod">${pod.map(([n, r, xp]) => `<div class="p p${r}"><span class="a">${av(n, r === 1 ? 72 : 56)}<span class="rk tnum">${r}</span></span><div class="${r === 1 ? 'hl' : 'fn-em'} mt-3">${n === 'Amani' ? 'You' : n}</div><div class="fn mu tnum">${xp} XP</div>${n === 'Amani' ? `<div class="mt-1">${statusText('Up 2', { tone: 'ok', icon: 'arrow-up' })}</div>` : ''}</div>`).join('')}</div>`, { hero: true })}</div>
  <div class="pad mt-3">${callout({ icon: 'trend-up', tone: 'pri', title: '50 XP to 1st place', body: 'A Take on Skyline Terrace from last night would do it.', action: btn('Write a Take', { kind: 'tinted', size: 'sm', full: false, go: 'take' }) })}</div>
  <div class="mt-6">${grp([
    li({ avatar: 'Achieng', title: 'Achieng' }),
    li({ avatar: 'Brian', title: 'Brian' }),
  ], { head: 'Also out with the crew this month', cls: 'av-rows', foot: 'A to Z, no counts. Only the top 3 get a place, so nobody comes last.' })}</div>
  <div class="mt-6">${grp([`<div class="pad">${stats([['14', 'nights out'], ['12', 'Takes'], ['9', 'new places']])}</div>`], { head: 'Together in December', foot: "Your crew's best month yet." })}</div>
  <div class="grp-f mt-4">Only your crew sees this board. It counts what each person already shares with the crew. Leave the board any time in Settings; you stay in the crew.</div>
</div>${tabbar('plan')}${hbar()}`;
});

/* ================= Tonight's drop (5pm, unwrapped) ================= */
screen('drop', { group: 'game', name: "Tonight's drop: unwrapped at 5pm", cls: 'plain' }, () => `
<div class="ambient"><img src="${photoURL('kanzi', 200, 300)}" alt=""></div>
${sbar()}${nav({ back: 'tonight', close: true, collapses: false, right: gb('dots-three') })}
<div class="main no-tabs">
  ${NAV_SPACE}
  <div class="pad row between gm-end"><div><div class="fn mu">Tue 2 Dec · opened 5:02pm</div><div class="t1">Tonight's drop</div></div>${tag('6 days in a row', { icon: 'gift' })}</div>
  <div class="pad mt-4">${kitCard(`${ph('sundowner', { w: 361, h: 240, cls: 'gm-dropph', scrim: true, inner: `<div class="ov"><div class="t2">Jazz on the Terrace</div><div class="fn gm-onph">Mercato Verde · Kilimani · 7:30pm · Free · 14 min away</div></div>` })}
    <div class="gm-in">
      ${tillyLine('You saved 2 live music spots this month and haven\'t been to Mercato Verde. <b>Achieng is going.</b>')}
      <div class="mt-3">${statusText('Hours checked today · no booking needed', { tone: 'ok', icon: 'seal-check' })}</div>
      <div class="fn t-2 mt-1">Counts for your challenge "Live music, twice"</div>
    </div>`, { hero: true, pad: 'flush', raised: true })}</div>
  <div class="mt-6">${grp([
    li({ lead: gmWrapped('xs'), title: 'Next drop tomorrow, 5pm', sub: 'One a day, no extras · in 22h 18m' }),
  ], { cls: 'ico-rows' })}</div>
  <div class="pad mt-6"><div class="row between"><span class="fn-em mu">Your last drops</span><span class="fn mu">2 of 6 you went to</span></div>
    <div class="gm-hist mt-2">${[['saffronDish', 'Biryani night', 'Mon', 0], ['bar', 'Copper Pot', 'Sun · went', 1], ['thornhill', 'Garden brunch', 'Sat · went', 1], ['openmic', 'Open mic', 'Fri', 0]].map(([p, t, d, w]) => gmProof(p, t, d, w)).join('')}</div></div>
  <div class="grp-f mt-4">One drop a day at 5pm: a real place or event with hours checked today. The 5pm alert is off unless you turn it on, and it uses your 1 alert for the day. Not for you? Tap ••• and Tilly learns.</div>
  <div class="gm-docksp"></div>
</div>
${dock(btn('Add to a plan', { go: 'new-plan' }) + btn('Send to crew', { kind: 'plain', icon: 'paper-plane-tilt', go: 'plan-chat' }))}${hbar()}`);

/* ================= Reactions on a Take ================= */
screen('reactions', { group: 'game', name: 'Reactions: a Take with a Yummy burst' }, () => `
${sbar()}${nav({ back: 'tonight', title: "Zara's Take", right: gb('export') })}
<div class="main no-tabs gm-composer-pad">
  ${NAV_SPACE}
  <div class="pad row gap-3">${av('Zara', 44)}<div class="grow"><div class="hl">Zara <span class="mu gm-reg">at Kanzi Rooftop</span></div><div class="fn mu">Yesterday · with Dev and 2 others</div></div>${tag('Visited', { tone: 'ok', icon: 'map-pin' })}</div>
  <div class="pad mt-3">${ph('kanzi', { w: 361, h: 260, cls: 'r-lg gm-take', inner: `<div class="tr">${tag('1 of 3', { glass: true })}</div>` })}</div>
  <div class="pad mt-3"><div class="row gap-2">${starRow(4.5, 15)}<span class="fn mu">Drinks 5 · Vibe 5 · Value 3</span></div>
    <div class="bd mt-2">The passion fruit mojito is the move. Sunset from 6:15, so get there by 6 for the rail. Music gets loud after 9.</div>
    <div class="mt-3">${chips([chip('Great views', { size: 'sm' }), chip('Cocktails', { size: 'sm' }), chip('Loud after 9', { size: 'sm' })], { style: 'padding:0' })}</div></div>
  <div class="pad mt-5"><div class="row gap-2">${gmReact('Yummy', 'heart', 13, true, true, 'sm')}${gmReact('Helpful', 'thumbs-up', 4, false, false, 'sm')}${gmReact('Found it', 'map-trifold', 2, false, false, 'sm')}</div>
    <div class="row gap-2 mt-3">${avStack(['Wanjiru', 'Kamau', 'Nia', 'Dev'], 24, { ring: 'var(--bg)' })}<span class="fn t-2 grow"><b class="strong">You, Wanjiru</b> and 11 others found this yummy</span></div></div>
  <div class="pad mt-4">${callout({ icon: 'map-trifold', title: 'This Take helped 2 people pick Kanzi', body: 'Zara gets a "Found it" each time.' })}</div>
  <div class="mt-6">${grp([
    li({ lead: av('Dev', 32), cls: 'gm-ctop', title: '<b class="semi">Dev</b> <span class="mu">· 20h</span>', sub: `Can confirm the mojito. Ask for the corner sofa.<div class="row gap-4 mt-1 cp-em mu"><span>${I('heart')} 3</span><span>Reply</span></div>` }),
    li({ lead: av('Zara', 28), cls: 'gm-ctop gm-reply', title: `<b class="semi">Zara</b> ${tag('Author', { size: 'sm' })} <span class="mu">· 19h</span>`, sub: 'Corner sofa is the best seat in the house.' }),
    li({ lead: av('Wanjiru', 32), cls: 'gm-ctop', title: '<b class="semi">Wanjiru</b> <span class="mu">· 2h</span>', sub: 'Adding this to Friday options.' }),
  ], { head: 'Comments · 3', cls: 'av-rows', foot: 'Reactions help Zara\'s trust score, never the place\'s rating.' })}</div>
</div>
${composer({ placeholder: 'Add a comment', plus: false })}`);

/* ================= Today feed, live ================= */
screen('feed-live', { group: 'game', name: 'Today feed: live, new from friends, drop and challenge inline', cls: 'scrolled' }, () => `
${sbar(false, '3:48')}${nav({ title: homeTitle(), right: `<div class="row gap-2">${chip(`${gmFlame()}<span class="tnum">3</span>`, { glass: true, go: 'streak' })}${meBtn()}</div>` })}
<div class="gm-newpill">${btn(`${avStack(['Wanjiru', 'Kamau', 'Nia'], 20, { ring: 'var(--primary-fill)' })}3 new from friends`, { size: 'sm', full: false, iconAfter: 'arrow-up' })}</div>
<div class="main">
  <div class="sb-space"></div><div class="gm-feedsp"></div>
  <div class="pad">${kitCard(`<div class="row gap-3"><div class="grow"><div class="row gap-2">${tag('Live', { tone: 'live' })}<span class="hl"><span class="tnum">12</span> friends out tonight</span></div><div class="fn mu mt-1">Westlands 7 · Kilimani 3 · CBD 2</div></div>${avStack(['Wanjiru', 'Kamau', 'Zara', 'Dev', 'Nia'], 28, { max: 3, more: 7, ring: 'var(--card)' })}</div>`)}</div>
  <div class="pad mt-3">${kitCard(`<div class="row gap-4">${gmWrapped('sm')}<div class="grow"><div class="fn mu">Tonight's drop · 6 days in a row</div><div class="hl mt-1">A surprise pick, just for you</div><div class="mt-2">${countdown('Opens at 5pm', 'in 1h 12m')}</div></div></div>`, { go: 'drop-wrapped' })}</div>
  <div class="mt-6">${shelfHead('From your friends', 'See all', 'seen')}</div>
  <div class="pad">${kitCard(`
    <div class="row gap-3">${av('Zara', 40)}<div class="grow"><div class="hl">Zara <span class="mu gm-reg">at Kanzi Rooftop</span></div><div class="fn mu">12m · ${statusText('Visited', { tone: 'ok', icon: 'map-pin' })}</div></div>${tag('New', 'pri')}</div>
    ${ph('kanzi', { w: 329, h: 200, cls: 'r-md mt-3 gm-feedph' })}
    <div class="sb mt-3">The passion fruit mojito is the move. Get there by 6 for the rail.</div>
    <div class="row gap-2 mt-3">${gmReact('Yummy', 'heart', 13, true, false, 'sm')}${gmReact('Helpful', 'thumbs-up', 4, false, false, 'sm')}<span class="grow"></span>${gmReact('', 'bookmark-simple', '', false, false, 'sm')}</div>`, { go: 'reactions' })}</div>
  <div class="pad mt-3">${kitCard(`<div class="row gap-3">${withBadge(av('Wanjiru', 40), 'fire', 'var(--warning)')}<div class="grow"><div class="hl">Wanjiru's crew hit 5 Fridays</div><div class="fn mu">Lantern House last Friday</div></div>${gmReact('', 'hands-clapping', 8, false, false, 'sm')}</div>`)}</div>
  <div class="pad mt-3">${kitCard(`<div class="row gap-3">${ringProgress(.34, { size: 48, stroke: 5, inner: `<span class="gm-ricon">${I('buildings')}</span>` })}<div class="grow"><div class="fn mu">December challenge · 1 of 3</div><div class="hl">3 new rooftops</div><div class="fn t-2">Vista Rooftop is 12 min away and new to you.</div></div>${I('caret-right', 'mu')}</div>`, { go: 'challenges' })}</div>
  <div class="mt-3">${grp([
    li({ avatar: 'Kamau', title: 'Kamau earned <b class="semi">Night owl</b>', sub: '5 nights out after 10pm · 40m', right: gmReact('', 'hands-clapping', 5, false, false, 'sm') }),
    li({ avatar: 'Nia', title: 'Nia is going to Salsa Social', sub: 'Thu 8pm · Kilimani · 3 friends going', go: 'event', right: ph('salsa', { w: 44, h: 44, cls: 'thumb' }) }),
  ], { cls: 'av-rows' })}</div>
  <div class="grp-f mt-4">Counts are live and real. Friends show only if they share their nights out with you, by area, never an exact spot.</div>
</div>${tabbar('home')}${hbar()}`);

/* ================= Your level in your area ================= */
screen('level', { group: 'game', name: 'Level: Westlands Regular, level 7' }, () => {
  const days = [['W', 30], ['T', 0], ['F', 160], ['S', 60], ['S', 0], ['M', 0], ['Today', 60]], top = Math.max(...days.map(d => d[1]));
  return `${sbar()}${nav({ back: 'me', title: 'Your level' })}
<div class="main">
  ${NAV_SPACE}
  <div class="gm-lvl">
    ${ringProgress(.83, { size: 168, stroke: 12, inner: `<span class="fn mu">Level</span><span class="dxl tnum">7</span><span class="cp mu tnum">1,240 of 1,500 XP</span>` })}
    <div class="t2 mt-4">Westlands Regular</div>
    <div class="sb t-2 mt-1">260 XP to level 8 · top 8% in Westlands</div>
  </div>
  <div class="mt-6">${stepBar(2, { steps: ['Newcomer', 'Explorer', 'Regular', 'Insider', 'Local legend'], locked: [3, 4] })}</div>
  <div class="pad mt-6">${kitCard(`<div class="row between"><span class="hl">Last 7 days</span>${gmXP('+310 XP')}</div>
    <div class="gm-bars mt-3">${days.map(([d, v], i) => `<div class="${cx(i === 6 && 'now', !v && 'zero')}">${v === top ? `<span class="cp-em tnum">${v}</span>` : ''}<span class="b" style="height:${v ? Math.round(v / top * 88) : 4}px"></span><span class="cp">${d}</span></div>`).join('')}</div>`)}</div>
  <div class="mt-6">${grp([
    li({ plainIcon: 'users-three', title: 'Go out with friends', sub: 'Booked through Plansy, or "we went"', right: gmXP('+100') }),
    li({ plainIcon: 'pencil-simple-line', title: 'Write a Take', sub: '+40 with a photo · double when Visited or Booked', right: gmXP('+60') }),
    li({ plainIcon: 'flag-banner', title: 'Start a plan that happens', sub: 'Counts when the night is booked', right: gmXP('+80') }),
    li({ plainIcon: 'map-pin', title: 'A place new to you', sub: 'First Take on a place: +50 more', right: gmXP('+30') }),
    li({ plainIcon: 'thumbs-up', title: 'Helpful from others', sub: 'Up to 50 a week', right: gmXP('+5') }),
  ], { head: 'How you earn', cls: 'ico-rows', foot: 'No XP for star ratings, for buying anything, or for more than 5 Takes a day. Levels are per area: a new city starts fresh.' })}</div>
  <div class="mt-6">${grp([
    li({ plainIcon: 'eye', title: 'Early look at new places in Westlands', sub: 'A day before they show in Explore' }),
    li({ plainIcon: 'circle-dashed', title: 'Insider ring on your photo', sub: 'On your Takes and in plans' }),
    li({ plainIcon: 'seal-check', title: '"Insider" on your Takes in Westlands', sub: 'A label, not a boost: ratings stay the same' }),
  ], { head: 'At Insider, from level 9', cls: 'ico-rows' })}</div>
</div>${tabbar('me')}${hbar()}`;
});

/* ================= States: empty, loading and error for each main play screen ================= */
/* shell(body) wraps a body in the screen's own chrome, so each state sits where the real screen does */
const GM_STATES = {
  streak: { name: 'Crew streak', tab: 'plan', shell: b => `${nav({ back: 'crews', title: 'Crew streak' })}<div class="main"><div class="sb-space"></div>${largeTitle("Amani's crew", '<div class="subt">Streak · 5 in the crew</div>')}${b}</div>`,
    empty: { icon: 'fire', title: 'No streak yet', body: 'Go out with 3 or more of the crew this week and the flame lights.', action: btn('Plan something this week', { size: 'md', full: false, go: 'new-plan' }) },
    loading: `<div class="pad mt-4">${kitCard(`${skeleton('text')}<div class="gm-skweeks mt-4">${Array.from({ length: 7 }, () => '<span class="skel"></span>').join('')}</div>`, { hero: true })}</div><div class="mt-6">${skeleton('row', { n: 3 })}</div>`,
    error: { title: "Couldn't load your streak", body: 'Your flame is safe. Nothing is lost while you\'re offline.' } },
  challenges: { name: 'Challenges', tab: 'home', shell: b => `${nav({ back: 'tonight', title: 'Challenges' })}<div class="main"><div class="sb-space"></div>${largeTitle('Challenges', '<div class="subt">December in Nairobi</div>')}${b}</div>`,
    empty: { icon: 'flag-banner', title: 'New challenges on the 1st', body: 'Four a month, all about going out. Nothing to join: places you go count on their own.', action: btn('Find somewhere new', { kind: 'tinted', size: 'md', full: false, go: 'explore' }) },
    loading: `<div class="pad mt-4"><span class="skel ph gm-skhero"></span></div><div class="mt-6">${skeleton('row', { n: 4 })}</div>`,
    error: { title: "Couldn't load challenges", body: 'Your progress is saved. Places you went today still count.' } },
  'crew-board': { name: 'Crew board', tab: 'plan', shell: b => `${nav({ back: 'streak', title: 'Crew board' })}<div class="main"><div class="sb-space"></div>${largeTitle('Crew board', '<div class="subt">Amani\'s crew · <b>December</b></div>')}${b}</div>`,
    empty: { icon: 'ranking', title: 'A fresh month', body: 'Nobody has XP in December yet. The crew\'s first night out puts you all on the board.', action: btn('Plan a night out', { size: 'md', full: false, go: 'new-plan' }) },
    loading: `<div class="mt-4">${seg(['This month', 'Last month', 'All time'], 0)}</div><div class="pad mt-4">${kitCard(`<div class="gm-skpod">${['', 'lg', ''].map(k => `<span class="skel ${k}"></span>`).join('')}</div>`, { hero: true })}</div><div class="mt-6">${skeleton('row', { n: 2 })}</div>`,
    error: { title: "Couldn't load the board", body: 'Check your connection. XP from last night is counted and will show here.' } },
  drop: { name: "Tonight's drop", tab: '', plain: true, shell: b => `${nav({ back: 'tonight', close: true, collapses: false })}<div class="main no-tabs">${NAV_SPACE}<div class="pad"><div class="fn mu">Tue 2 Dec</div><div class="t1">Tonight's drop</div></div>${b}</div>`,
    empty: { icon: 'gift', title: 'No drop tonight', body: 'Nothing near you passed today\'s hours check, so we skipped it rather than guess. Your 6 days in a row are safe.', action: btn('Explore instead', { kind: 'tinted', size: 'md', full: false, go: 'explore' }) },
    loading: `<div class="pad mt-4">${kitCard(`<span class="skel ph gm-skdrop"></span><div class="gm-in">${skeleton('text')}</div>`, { hero: true, pad: 'flush' })}</div>`,
    error: { title: "Couldn't open the drop", body: 'It stays wrapped for you until midnight. Try again when you have signal.' } },
  'feed-live': { name: 'Today feed', tab: 'home', shell: b => `${nav({ title: homeTitle(), right: meBtn() })}<div class="main"><div class="sb-space"></div>${largeTitle(homeTitle())}${b}</div>`,
    empty: { icon: 'moon-stars', title: 'Quiet tonight', body: 'None of your friends share their nights out yet. Invite your crew and their Takes show up here.', action: btn('Invite your crew', { size: 'md', full: false, go: 'invite' }) },
    loading: `<div class="pad mt-4">${kitCard(skeleton('text'))}</div><div class="pad mt-3">${kitCard(`<span class="skel ph gm-skfeed"></span><div class="mt-3">${skeleton('text')}</div>`)}</div>`,
    error: { title: "Couldn't refresh Today", body: 'Showing what was saved at 3:12pm. Pull down to try again.' } },
  level: { name: 'Your level', tab: 'me', shell: b => `${nav({ back: 'me', title: 'Your level' })}<div class="main">${NAV_SPACE}${b}</div>`,
    empty: { icon: 'map-pin', title: 'New to Kilimani', body: 'Levels are per area, so you start fresh here. Your first night out in Kilimani gets you going.', action: btn('See Westlands, level 7', { kind: 'tinted', size: 'md', full: false, go: 'level' }) },
    loading: `<div class="gm-lvl"><span class="skel gm-skring"></span><span class="skel t gm-skline mt-4"></span></div><div class="mt-6">${skeleton('row', { n: 4 })}</div>`,
    error: { title: "Couldn't load your level", body: 'Your XP is saved. Check your connection and try again.' } },
};
/* gmState(id, kind) → [meta, render] for screen(); ids are written out so shoot.py finds them */
function gmState(id, kind) {
  const s = GM_STATES[id], frame = body => `${sbar()}${s.shell(body)}${s.tab ? tabbar(s.tab) : ''}${hbar()}`;
  const body = kind === 'empty' ? `<div class="gm-state">${emptyState(s.empty)}</div>` : kind === 'error' ? `<div class="gm-state" data-go="${id}">${errorState(s.error)}</div>` : s.loading;
  return [{ group: 'game', cls: s.plain ? 'plain' : '', name: `${s.name}: ${kind}` }, () => frame(body)];
}
screen('streak-empty', ...gmState('streak', 'empty'));
screen('streak-loading', ...gmState('streak', 'loading'));
screen('streak-error', ...gmState('streak', 'error'));
screen('challenges-empty', ...gmState('challenges', 'empty'));
screen('challenges-loading', ...gmState('challenges', 'loading'));
screen('challenges-error', ...gmState('challenges', 'error'));
screen('crew-board-empty', ...gmState('crew-board', 'empty'));
screen('crew-board-loading', ...gmState('crew-board', 'loading'));
screen('crew-board-error', ...gmState('crew-board', 'error'));
screen('drop-empty', ...gmState('drop', 'empty'));
screen('drop-loading', ...gmState('drop', 'loading'));
screen('drop-error', ...gmState('drop', 'error'));
screen('feed-live-empty', ...gmState('feed-live', 'empty'));
screen('feed-live-loading', ...gmState('feed-live', 'loading'));
screen('feed-live-error', ...gmState('feed-live', 'error'));
screen('level-empty', ...gmState('level', 'empty'));
screen('level-loading', ...gmState('level', 'loading'));
screen('level-error', ...gmState('level', 'error'));

/* the drop before 5pm: wrapped, one honest countdown (the feed card opens this) */
screen('drop-wrapped', { group: 'game', name: "Tonight's drop: wrapped till 5pm", cls: 'plain' }, () => `
${sbar(false, '3:48')}${nav({ back: 'feed-live', close: true, collapses: false })}
<div class="main no-tabs">
  ${NAV_SPACE}
  <div class="pad"><div class="fn mu">Tue 2 Dec</div><div class="t1">Tonight's drop</div></div>
  <div class="gm-wrapstage" data-go="drop">${gmWrapped('lg', '5pm')}</div>
  <div class="pad gm-measure-c"><div class="hl">One surprise pick, just for you</div><div class="sb t-2 mt-1">A real place or event near you, with hours checked today. Tap it at 5pm to unwrap.</div><div class="mt-3">${countdown('Opens at 5pm', 'in 1h 12m')}</div></div>
  <div class="mt-6">${grp([li({ title: 'Tell me at 5pm', sub: 'Uses your 1 alert for the day', sw: false })], { foot: 'Off unless you turn it on. Never in quiet hours.' })}</div>
</div>
${dock(btn('Back to Today', { kind: 'tinted', go: 'feed-live' }))}${hbar()}`);
