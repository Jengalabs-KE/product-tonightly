/* Plansy prototype v2: play and rewards (decision 43): streaks, Stamps earned, crew leaderboard, challenges, reactions, Tonight's drop.
   Group 'game'. Content is made up. Motion for these screens lives in motion.html; the spec is MOTION-AND-PLAY.md.
   Guardrails shown on the screens: push caps (#11), quiet hours (#13), real counts only (#42), nothing to buy (#40),
   privacy settings respected (friends' activity shows only what each friend shares). */

/* ---------- parts (prefixed gm so they never clash with other screen files) ---------- */
/* progress ring: gmRing(0.62, 120, 10, inner) */
function gmRing(f, s = 120, w = 10, inner = '', { col = 'var(--primary)', track = 'var(--fill-2)', cls = '' } = {}) {
  const r = (s - w) / 2, c = +(2 * Math.PI * r).toFixed(1);
  return `<div class="gm-ring ${cls}" style="width:${s}px;height:${s}px"><svg viewBox="0 0 ${s} ${s}" width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" style="stroke:${track}" stroke-width="${w}"/><circle class="arc" cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" style="stroke:${col};--c:${c};--o:${(c * (1 - f)).toFixed(1)}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${(c * (1 - f)).toFixed(1)}" transform="rotate(-90 ${s / 2} ${s / 2})"/></svg><div class="in">${inner}</div></div>`;
}
/* the streak flame (warm, the only warm icon in the app) */
const gmFlame = (s = 40, cls = '') => `<span class="gm-flame ${cls}" style="font-size:${s}px">${IF('fire')}</span>`;
/* confetti frozen mid-fall, brand colours only; seeded so shots are stable */
function gmConfetti(n = 34, seed = 7, { top = 0, h = 360 } = {}) {
  let x = seed; const rnd = () => (x = (x * 9301 + 49297) % 233280) / 233280;
  const cols = ['var(--primary)', 'var(--accent)', 'var(--success)', 'var(--color-status-warning-300)', 'var(--color-brand-cobalt-300)'];
  return `<div class="gm-confetti" style="top:${top}px;height:${h}px">${Array.from({ length: n }, (_, i) => {
    const l = Math.round(rnd() * 100), t = Math.round(rnd() * 100), r = Math.round(rnd() * 360), k = i % 3, c = cols[i % cols.length];
    return `<i class="k${k}" style="left:${l}%;top:${t}%;transform:rotate(${r}deg);background:${c};--d:${(rnd() * 1.4).toFixed(2)}s"></i>`;
  }).join('')}</div>`;
}
/* big stamp with a shine band (used on stamp-earned and in lists) */
const gmStamp = (icon, { s = 56, k = 'prim', shine = false, cls = '' } = {}) => `<div class="gm-stamp ${k} ${shine ? 'shine' : ''} ${cls}" style="width:${s}px;height:${s}px;font-size:${Math.round(s * .42)}px">${IF(icon)}</div>`;
/* week dots for a streak: [label, state] state: done, miss, now */
const gmWeeks = weeks => `<div class="gm-weeks">${weeks.map(([d, st]) => `<div class="w ${st}"><span class="c">${st === 'done' ? IF('fire') : st === 'now' ? I('hourglass-medium') : ''}</span><span class="l">${d}</span></div>`).join('')}</div>`;
/* movement arrow on the board */
const gmMove = n => n > 0 ? `<span class="gm-mv up">${IF('caret-up')}${n}</span>` : n < 0 ? `<span class="gm-mv dn">${IF('caret-down')}${-n}</span>` : `<span class="gm-mv eq">${IB('minus')}</span>`;
/* XP chip */
const gmXP = (t, cls = '') => `<span class="gm-xp ${cls}">${IF('lightning')}${t}</span>`;
/* reaction pill: [icon, label, count, on] */
const gmReact = (icon, label, n, on = false, burst = false) => `<span class="gm-react ${on ? 'on' : ''} ${burst ? 'burst' : ''}">${burst ? `<span class="pts">${Array.from({ length: 10 }, (_, i) => `<b style="--a:${i * 36}deg;--k:${i % 4}"></b>`).join('')}</span><span class="plus">+1</span>` : ''}${on ? IF(icon) : I(icon)}<span>${label}</span>${n !== '' ? `<b class="tnum">${n}</b>` : ''}</span>`;
/* a wrapped drop card (before 5pm) */
const gmWrapped = (w = 120, h = 150, label = '5pm') => `<div class="gm-wrap" style="width:${w}px;height:${h}px"><span class="rib v"></span><span class="rib h"></span><span class="bow">${IF('gift')}</span><span class="lbl">${label}</span></div>`;

/* ================= Crew streak ================= */
screen('streak', { group: 'game', name: 'Crew streak: 3 Fridays in a row' }, () => `
${sbar()}${nav({ back: 'plans', title: "Amani's crew", right: gb('export') })}
<div class="main">
  <div class="sb-space"></div><div style="height:56px"></div>
  <div class="pad"><div class="gm-hero streak">
    <div class="row between" style="align-items:flex-start">
      <div><div class="fn mu">Amani's crew · streak</div><div class="row gap8" style="margin-top:6px"><span class="dsp tnum">3</span><span class="t3" style="line-height:1.1">Fridays<br>in a row</span></div></div>
      <div class="gm-flame-wrap">${gmFlame(64, 'live')}</div>
    </div>
    <div class="row gap8" style="margin-top:12px">${avStack(CREW, 26, { ring: 'var(--surface)' })}<span class="fn t-2">5 in the crew · best streak <b class="semi" style="color:var(--text)">5 Fridays</b> (Aug – Sep)</span></div>
    ${gmWeeks([['10 Oct', 'done'], ['17 Oct', 'miss'], ['24 Oct', 'done'], ['31 Oct', 'miss'], ['7 Nov', 'miss'], ['14 Nov', 'done'], ['21 Nov', 'done'], ['28 Nov', 'done'], ['5 Dec', 'now']])}
  </div></div>
  <div class="pad" style="margin-top:12px"><div class="gm-tip">
    <span class="ic">${IF('calendar-check')}</span>
    <div class="grow"><div class="hl">Keep it going: plan something by Friday</div><div class="fn t-2" style="margin-top:2px">Friday dinner is already on the way. 4 in, picks close 6pm. Once it's booked, this week counts and the flame grows to 4.</div>
      <div style="margin-top:8px">${barProgress(.66, 'height:6px')}<div class="row between cp mu" style="margin-top:4px"><span>Planned · picked · <b class="semi" style="color:var(--text-2)">booked</b> · went</span><span>2 of 3</span></div></div></div>
  </div></div>
  ${grp([
    li({ icon: 'users-three', iconBg: 'var(--primary)', title: '3 or more of the crew go out together', sub: 'Booked through Plansy, or "we went" on the night' }),
    li({ icon: 'calendar-blank', iconBg: 'var(--success)', title: 'Any day counts, once a week', sub: 'Friday is just your usual. Saturday brunch keeps it too.' }),
    li({ icon: 'snowflake', iconBg: 'var(--accent)', title: '1 pause a month, free', sub: 'Life happens. Pause and the flame waits. 1 left in December.' }),
  ], { head: 'What keeps the streak', cls: 'ico-rows', foot: 'A streak can\'t be bought or repaired with money. Missing a week just starts a new one.' })}
  ${grp([
    li({ title: '<b class="semi">5 Fridays</b> · "Regulars" Stamp for all 5', right: gmStamp('users-three', { s: 34, k: 'lock' }), sub: '2 more weeks' }),
    li({ title: '<b class="semi">10 Fridays</b> · crew flair on your plans', right: gmStamp('crown-simple', { s: 34, k: 'lock' }), sub: 'A gold edge on the crew card' }),
  ], { head: 'Next for the crew' })}
  ${grp([
    li({ title: `${gmFlame(17)} <b class="semi">Brunch crew</b> · 2 Sundays`, sub: 'Sunday is open. Tilly has 3 brunch ideas in Lavington.', right: avStack(['Achieng', 'Nia', 'Halima'], 22, { ring: 'var(--surface)' }), chev: true }),
    li({ title: `<span class="mu">${I('fire')}</span> <b class="semi">Work crew</b> · paused`, sub: 'Paused by Dev till January', right: avStack(['Dev', 'Otieno', 'Sami'], 22, { ring: 'var(--surface)' }), chev: true }),
  ], { head: 'Your other crews' })}
  <div class="fn mu pad" style="margin-top:14px">One reminder at most, Thursday 12pm, and only if nothing is planned. It counts toward your 1 alert a day and never comes in quiet hours.</div>
</div>${tabbar('plan')}${hbar()}`);

/* ================= Stamp earned (full-screen moment) ================= */
screen('stamp-earned', { group: 'game', name: 'Stamp earned: Rooftop regular', cls: 'plain' }, () => `
<div class="ambient">${`<img src="${photoURL('lantern2', 200, 300)}" alt="">`}</div>
${gmConfetti(38, 11, { top: 40, h: 330 })}
${sbar()}${nav({ back: 'profile', close: true, collapses: false, right: gb('export') })}
<div class="main no-tabs layer">
  <div class="sb-space"></div><div style="height:58px"></div>
  <div class="col" style="align-items:center;text-align:center">
    <div class="gm-stamp-stage">${gmStamp('buildings', { s: 132, k: 'prim', shine: true, cls: 'drop' })}<span class="gm-stamp-ring"></span></div>
    <div class="row gap6" style="margin-top:18px">${factBadge('New Stamp', { icon: 'seal-check', k: 'pri sm' })}${gmXP('+120 XP')}</div>
    <div class="dsp" style="margin-top:8px">Rooftop regular</div>
    <div class="sb t-2" style="margin-top:4px;max-width:300px">3 rooftops in Westlands since October. Held by 4% of Plansy people in Nairobi.</div>
  </div>
  <div class="pad" style="margin-top:18px"><div class="gm-trio">${[['lantern', 'Lantern House', '14 Nov', 'Booked'], ['kanzi', 'Kanzi Rooftop', '22 Nov', 'Visited'], ['skyline', 'Skyline Terrace', 'Last night', 'Booked']].map(([p, n, d, v]) => `<div>${ph(p, { w: 112, h: 84, cls: 'r-md', style: 'height:78px', inner: `<span class="gm-tick">${IB('check')}</span>` })}<div class="fn semi ell" style="margin-top:6px">${n}</div><div class="cp mu ell">${d} · ${v}</div></div>`).join('')}</div></div>
  <div style="margin-top:14px">${grp([
    li({ title: '<b class="semi">Rooftop royalty</b>', sub: `3 of 6 rooftops <div style="margin-top:6px">${barProgress(.5, 'height:6px')}</div>`, right: gmStamp('crown-simple', { s: 40, k: 'lock' }) }),
    li({ title: `${avStack(['Kamau', 'Zara'], 22, { ring: 'var(--color-neutral-paper)' })}`, sub: 'Kamau and Zara have this Stamp too', right: `<span class="fn pt semi">Plan a rooftop</span>` }),
  ])}</div>
  <div class="fn mu pad center" style="margin-top:12px">Stamps come from places you went (Visited or Booked with Plansy). None can be bought.</div>
</div>
${dock(btn('Share your Stamp', { icon: 'export' }) + btn('See all Stamps · 7 of 24', { kind: 'plain', go: 'profile' }))}${hbar()}`);

/* ================= Monthly city challenges ================= */
screen('challenges', { group: 'game', name: 'Challenges: December in Nairobi' }, () => {
  const ch = [
    { ic: 'sun-horizon', p: 'thornhill', t: 'First brunch in Karen', s: 'Any brunch spot in Karen', f: 0, n: '0 of 1', r: ['sun-horizon', 'Karen brunch Stamp'], who: ['Achieng', 'Nia'], j: '1,940 joined' },
    { ic: 'bowl-food', p: 'saffronDish', t: '3 cuisines you\'ve never had', s: 'Ethiopian and Lebanese done', f: .66, n: '2 of 3', r: ['globe-hemisphere-east', 'Explorer flair'], who: ['Wanjiru'], j: '3,210 joined' },
    { ic: 'pencil-simple-line', p: 'kiko', t: '5 Takes with a photo', s: 'Verified visits count double', f: .4, n: '2 of 5', r: ['camera', 'Shutter Stamp'], who: ['Kamau', 'Zara', 'Dev'], j: '2,480 joined' },
    { ic: 'music-notes', p: 'jazz', t: 'Live music, twice', s: 'Jazz on the Terrace tonight would do it', f: .5, n: '1 of 2', r: ['music-notes', 'Encore Stamp'], who: ['Achieng'], j: '1,120 joined' },
  ];
  return `${sbar()}${nav({ back: 'tonight', title: 'Challenges' })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Challenges', '<div class="subt">December in Nairobi · <b>29 days left</b></div>', gmRing(.42, 52, 6, '<span class="cp semi tnum">5/12</span>'))}
  <div class="pad" style="margin-top:16px">${ph('lantern2', { w: 361, h: 250, cls: 'r-xl', style: 'height:236px', scrim: true, inner: `<div class="tl">${tag(`${IF('fire')} This month's big one`, 'glass')}</div><div class="tr">${gmXP('+300 XP', 'glass')}</div>
    <div class="ov" style="bottom:16px"><div class="row between" style="align-items:flex-end"><div><div class="t2">3 new rooftops</div><div class="fn" style="color:var(--on-photo-2)">Rooftops you haven't been to · 1 of 3 done</div></div>${gmRing(.34, 58, 6, `<span class="lb tnum" style="color:var(--on-photo)">1/3</span>`, { col: 'var(--color-neutral-white)', track: 'color-mix(in srgb,#fff 25%,transparent)' })}</div>
    <div class="row gap8" style="margin-top:10px">${avStack(['Wanjiru', 'Kamau', 'Brian'], 22, { ring: 'transparent' })}<span class="fn" style="color:var(--on-photo-2)">Wanjiru, Kamau and 4,812 in Nairobi joined · reward: <b style="color:var(--on-photo)">Skyline Stamp</b></span></div></div>` })}</div>
  ${grp(ch.map(c => `<div class="li gm-ch">${ph(c.p, { w: 52, h: 52, cls: 'r-md', style: 'width:52px;height:52px', inner: `<span class="gm-ch-ic">${IF(c.ic)}</span>` })}<div class="grow"><div class="row between"><span class="ttl semi ell" style="font-weight:600">${c.t}</span><span class="fn mu tnum">${c.n}</span></div><div class="sub ell">${c.s}</div>
    ${barProgress(c.f || .02, 'height:6px;margin-top:7px')}<div class="row between" style="margin-top:6px"><span class="gm-reward">${IF(c.r[0])}${c.r[1]}</span><span class="row gap4 cp mu">${avStack(c.who, 16, { ring: 'var(--surface)' })}${c.j}</span></div></div></div>`), { head: 'Yours this month', cls: 'img-rows' })}
  ${grp([
    li({ title: '<b class="semi">Westlands week</b> · November', sub: '4 of 4 · earned 28 Nov', right: gmStamp('map-pin', { s: 36, k: 'prim' }) }),
    li({ title: '<b class="semi">Takes in Swahili or Sheng</b> · November', sub: '3 of 3 · earned 19 Nov', right: gmStamp('chat-circle-text', { s: 36, k: 'ink' }) }),
  ], { head: 'Done' })}
  <div class="fn mu pad" style="margin-top:14px">Rewards are Stamps and profile flair, never money or discounts. Places count when you went (Visited or Booked with Plansy). A Take counts whatever its rating, and venues can't sponsor a challenge.</div>
</div>${tabbar('home')}${hbar()}`;
});

/* ================= Crew leaderboard ================= */
screen('crew-board', { group: 'game', name: 'Crew board: this month' }, () => {
  const rows = [
    ['Wanjiru', 1, 640, 0, '5 Takes · 2 plans · 4 new places'],
    ['Amani', 2, 590, 2, '3 Takes · 4 plans · 2 new places'],
    ['Kamau', 3, 455, -1, '4 Takes · 1 plan · 3 new places'],
    ['Achieng', 4, 310, -1, '2 Takes · 1 plan · 2 new places'],
    ['Brian', 5, 180, 0, '1 Take · 2 nights out'],
  ];
  const pod = [rows[1], rows[0], rows[2]];
  return `${sbar()}${nav({ back: 'streak', title: 'Crew board' })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Crew board', `<div class="subt">Amani's crew · <b>December</b> · resets 1 Jan</div>`)}
  <div style="margin-top:14px"><div class="seg"><div class="on">This month</div><div>Last month</div><div>All time</div></div></div>
  <div class="pad" style="margin-top:18px"><div class="gm-podium">${pod.map(([n, r, xp]) => `<div class="p p${r}">${r === 1 ? `<span class="crown">${IF('crown-simple')}</span>` : ''}<span class="a">${av(n, r === 1 ? 72 : 56)}<span class="rk">${r}</span></span><div class="fn semi" style="margin-top:6px">${n === 'Amani' ? 'You' : n}</div><div class="cp mu tnum">${xp} XP</div><div class="block"></div></div>`).join('')}</div></div>
  <div class="pad" style="margin-top:4px"><div class="chips" style="padding:0">${[['Everything', 1], ['Takes'], ['Plans started'], ['New places']].map(([t, on]) => `<span class="chip ${on ? 'on' : ''}">${t}</span>`).join('')}</div></div>
  <div style="margin-top:12px">${grp(rows.map(([n, r, xp, mv, sub]) => `<div class="li gm-rank ${n === 'Amani' ? 'me' : ''}"><span class="n tnum">${r}</span>${av(n, 40)}<div class="grow"><div class="ttl">${n === 'Amani' ? '<b class="semi">You</b>' : n}${n === 'Wanjiru' ? ` ${gmFlame(14)}<span class="cp mu">5-week streak</span>` : ''}</div><div class="sub ell">${sub}</div></div><div style="text-align:right"><div class="hl tnum">${xp}</div>${gmMove(mv)}</div></div>`), { cls: 'av-rows', head: 'Everyone in the crew' })}</div>
  <div class="pad" style="margin-top:14px"><div class="gm-tip">
    <span class="ic">${IF('trend-up')}</span><div class="grow"><div class="hl">50 XP to pass Wanjiru</div><div class="fn t-2" style="margin-top:2px">A Take on Skyline Terrace from last night would do it. Your crew's best month yet: <b class="semi" style="color:var(--text)">14 nights out</b>.</div></div>
  </div></div>
  <div class="fn mu pad" style="margin-top:14px">Only your crew sees this board. It counts what each person already shares with the crew. Leave the board any time in Settings; you stay in the crew.</div>
</div>${tabbar('plan')}${hbar()}`;
});

/* ================= Tonight's drop (5pm) ================= */
screen('drop', { group: 'game', name: "Tonight's drop: unwrapped at 5pm", cls: 'plain' }, () => `
<div class="ambient">${`<img src="${photoURL('jazz', 200, 300)}" alt="">`}</div>
${sbar()}${nav({ back: 'tonight', close: true, collapses: false, right: gb('dots-three') })}
<div class="main no-tabs layer">
  <div class="sb-space"></div><div style="height:56px"></div>
  <div class="pad row between"><div><div class="fn mu">Tue 2 Dec · opened 5:02pm</div><div class="t1">Tonight's drop</div></div><div class="gm-dstreak">${IF('gift')}<b class="tnum">6</b><span>days</span></div></div>
  <div class="pad" style="margin-top:14px"><div class="gm-dropcard">
    <span class="peel"></span>
    ${ph('jazz', { w: 361, h: 240, cls: '', style: 'height:220px', scrim: true, inner: `<div class="tl">${tag(`${IF('sparkle')} Picked for you`, 'glass')}</div><div class="ov"><div class="t2">Jazz on the Terrace</div><div class="fn" style="color:var(--on-photo-2)">Mercato Verde · Kilimani · 7:30pm · Free · 14 min</div></div>` })}
    <div style="padding:14px 16px 16px">
      <div class="tilly-line">${tillyAv(24)}<div class="sb t-2" style="padding-top:2px">You saved 2 live music spots this month and you haven't been to Mercato Verde. Achieng is going.</div></div>
      <div class="row gap8" style="margin-top:12px;flex-wrap:wrap">${factBadge('Hours checked today', { icon: 'seal-check', k: 'ok sm' })}${factBadge('No booking needed', { icon: 'door-open', k: 'sm' })}${factBadge('Counts for "Live music, twice"', { icon: 'flag-banner', k: 'pri sm' })}</div>
      <div class="row gap8" style="margin-top:12px">${avStack(['Achieng', 'Imani', 'Liam'], 22, { ring: 'var(--surface)' })}<span class="fn t-2">Achieng and 2 friends of friends going</span></div>
    </div>
  </div></div>
  <div class="pad" style="margin-top:16px"><div class="gm-next">${gmRing(.02, 46, 5, `<span style="font-size:18px;color:var(--primary-text)">${IF('gift')}</span>`)}<div class="grow"><div class="hl">Next drop tomorrow, 5pm</div><div class="fn mu tnum">in 23h 58m · one a day, no extras</div></div>${gmWrapped(40, 50, '')}</div></div>
  <div class="pad" style="margin-top:20px"><div class="row between"><span class="hl">Your last drops</span><span class="fn mu">2 of 6 went</span></div>
    <div class="gm-hist">${[['saffronDish', 'Mon', 'Biryani night', 0], ['bar', 'Sun', 'Copper Pot', 1], ['thornhill', 'Sat', 'Garden brunch', 1], ['openmic', 'Fri', 'Open mic', 0]].map(([p, d, t, went]) => `<div>${ph(p, { w: 82, h: 82, cls: 'r-md', style: 'height:78px', inner: went ? `<span class="gm-tick">${IB('check')}</span>` : '' })}<div class="cp semi ell" style="margin-top:5px">${t}</div><div class="cp mu">${d}${went ? ' · went' : ''}</div></div>`).join('')}</div></div>
  <div class="fn mu pad" style="margin-top:14px">One drop a day at 5pm: a real place or event with hours checked today. The 5pm alert is off unless you turn it on, and it uses your 1 alert for the day.</div>
</div>
${dock(btn('Add to a plan', { go: 'new-plan' }) + `<div class="row" style="gap:6px">${btn('Send to crew', { kind: 'tinted', icon: 'paper-plane-tilt' })}${btn('Not for me', { kind: 'tinted', icon: 'x' })}</div>`)}${hbar()}`);

/* ================= Reactions on a Take ================= */
screen('reactions', { group: 'game', name: 'Reactions: a Take with a Yummy burst' }, () => `
${sbar()}${nav({ back: 'tonight', title: "Zara's Take", right: gb('export') })}
<div class="main no-tabs" style="padding-bottom:110px">
  <div class="sb-space"></div><div style="height:56px"></div>
  <div class="pad row gap12">${withBadge(av('Zara', 44), 'seal-check', 'var(--success)')}<div class="grow"><div class="hl">Zara <span class="mu" style="font-weight:400">at Kanzi Rooftop</span></div><div class="fn mu">Yesterday · with Dev and 2 others · Trusted Taster</div></div>${factBadge('Visited', { icon: 'map-pin', k: 'ok sm' })}</div>
  <div class="pad" style="margin-top:12px">${ph('kanzi', { w: 361, h: 260, cls: 'r-lg', style: 'height:240px', inner: `<div class="tr">${tag('1 of 3', 'glass')}</div>` })}</div>
  <div class="pad" style="margin-top:10px"><div class="row gap8">${starRow(4.5, 15)}<span class="fn mu">Drinks 5 · Vibe 5 · Value 3</span></div>
    <div class="bd" style="margin-top:6px">The passion fruit mojito is the move. Sunset from 6:15, so get there by 6 for the rail. Music gets loud after 9.</div>
    <div class="tk-chips" style="margin-top:10px"><span>Great views</span><span>Cocktails</span><span>Loud after 9</span></div></div>
  <div class="pad" style="margin-top:14px"><div class="gm-reacts">${gmReact('fork-knife', 'Yummy', 13, true, true)}${gmReact('thumbs-up', 'Helpful', 4)}${gmReact('map-trifold', 'Found it', 2)}</div></div>
  <div class="pad row gap8" style="margin-top:12px">${avStack(['Wanjiru', 'Amani', 'Kamau', 'Nia', 'Dev'], 24, { ring: 'var(--bg)' })}<span class="fn t-2 grow"><b class="semi" style="color:var(--text)">Wanjiru</b> and 11 others found this yummy</span></div>
  <div class="pad" style="margin-top:12px"><div class="gm-proof">${IF('map-trifold')}<span class="fn t-2"><b class="semi" style="color:var(--text)">This Take helped 2 people pick Kanzi.</b> Zara gets a "Found it" each time.</span></div></div>
  ${grp([
    `<div class="li" style="align-items:flex-start">${av('Dev', 32)}<div class="grow"><div class="fn"><b class="semi">Dev</b> <span class="mu">· 20h</span></div><div class="sb">Can confirm the mojito. Ask for the corner sofa.</div><div class="cp mu" style="margin-top:3px">${IF('heart')} 3 · Reply</div></div></div>`,
    `<div class="li" style="align-items:flex-start;padding-left:58px">${av('Zara', 26)}<div class="grow"><div class="fn"><b class="semi">Zara</b> ${factBadge('Author', { k: 'sm' })} <span class="mu">· 19h</span></div><div class="sb">Corner sofa is the best seat in the house.</div></div></div>`,
    `<div class="li" style="align-items:flex-start">${av('Wanjiru', 32)}<div class="grow"><div class="fn"><b class="semi">Wanjiru</b> <span class="mu">· 2h</span></div><div class="sb">Adding this to Friday options.</div></div></div>`,
  ], { head: 'Comments · 3', foot: 'Only Zara replies to comments on her Take. Reactions help her trust score, never the place\'s rating.' })}
</div>
<div class="dock"><div class="gm-compose">${av('Amani', 30)}<span class="grow mu">Add a comment</span><span class="pt">${IF('paper-plane-tilt')}</span></div></div>${hbar()}`);

/* ================= Today feed, live ================= */
screen('feed-live', { group: 'game', name: 'Today feed: live, new from friends, drop and challenge inline', cls: 'scrolled' }, () => `
${sbar()}${nav({ title: homeTitle(), right: `<div class="row gap8"><div class="gm-lvlchip" data-go="level">${gmRing(.83, 30, 4, `<span class="cp semi">7</span>`)}<span>${gmFlame(15)}<b class="tnum">3</b></span></div>${meBtn()}</div>` })}
<div class="gm-newpill">${avStack(['Wanjiru', 'Kamau', 'Nia'], 22, { ring: 'var(--primary)' })}<span>3 new from friends</span>${IB('arrow-up')}</div>
<div class="main">
  <div class="sb-space"></div><div style="height:100px"></div>
  <div class="pad"><div class="gm-live">
    <span class="pulse"></span><div class="grow"><div class="hl"><span class="tnum">12</span> friends out tonight</div><div class="fn mu ell">Westlands 7 · Kilimani 3 · CBD 2 · only friends who share it</div></div>${avStack(['Wanjiru', 'Kamau', 'Zara', 'Dev', 'Nia', 'Liam'], 26, { max: 4, ring: 'var(--surface)' })}
  </div></div>
  <div class="pad" style="margin-top:12px"><div class="gm-dropin">
    ${gmWrapped(76, 92, '5pm')}
    <div class="grow"><div class="fn pt semi">${IF('gift')} Tonight's drop</div><div class="hl" style="margin-top:2px">A surprise pick, just for you</div><div class="fn mu tnum">Opens in 1h 12m · you've opened 6 in a row</div>
      <div class="gm-count tnum" style="margin-top:8px"><span>01</span>:<span>12</span>:<span>40</span></div></div>
  </div></div>
  ${shelfHead('From your friends', 'See all', 'seen')}
  <div class="pad"><div class="fcard gm-fresh" data-go="reactions">
    <span class="gm-newdot">New</span>
    <div class="row gap12">${av('Zara', 36)}<div class="grow"><div class="hl">Zara <span class="mu" style="font-weight:400">at Kanzi Rooftop</span></div><div class="fn mu">12m · with Dev and 2 others</div></div>${factBadge('Visited', { icon: 'map-pin', k: 'ok sm' })}</div>
    ${ph('kanzi', { w: 329, h: 200, cls: 'r-md', style: 'height:176px;margin-top:12px' })}
    <div class="sb" style="margin-top:8px">The passion fruit mojito is the move. Get there by 6 for the rail.</div>
    <div class="gm-reacts sm" style="margin-top:10px">${gmReact('fork-knife', 'Yummy', 13, true)}${gmReact('thumbs-up', 'Helpful', 4)}${gmReact('bookmark-simple', 'Want to go', '')}</div>
  </div></div>
  <div class="pad" style="margin-top:12px"><div class="gm-streakcard">
    ${withBadge(av('Wanjiru', 44), 'fire', 'var(--color-status-warning-300)')}
    <div class="grow"><div class="hl">Wanjiru's crew hit 5 Fridays</div><div class="fn mu">Lantern House last Friday · "Regulars" Stamp for all 5</div></div>
    <span class="gm-cheer">${IF('hands-clapping')}<b class="tnum">8</b></span>
  </div></div>
  <div class="pad" style="margin-top:12px"><div class="gm-chcard" data-go="challenges">
    ${gmRing(.34, 56, 6, `<span style="font-size:22px;color:var(--primary-text)">${IF('buildings')}</span>`)}
    <div class="grow"><div class="fn mu">December challenge · 1 of 3</div><div class="hl">3 new rooftops</div><div class="fn t-2">Kanzi Rooftop is 12 min away and you haven't been.</div></div>${gmXP('+300')}
  </div></div>
  <div style="margin-top:12px">${grp([
    li({ avatar: 'Kamau', title: '<span class="semi">Kamau</span> earned <b class="semi">Night owl</b>', sub: `5 nights out after 10pm · 40m ${gmStamp('moon-stars', { s: 18, k: 'ink', cls: 'inl' })}`, go: 'stamp-earned', right: `<span class="gm-cheer sm">${IF('hands-clapping')}<b class="tnum">5</b></span>` }),
    li({ avatar: 'Nia', title: '<span class="semi">Nia</span> is going to Salsa Social', sub: 'Thu 8pm · Kilimani · 3 friends going · 1h', go: 'place', right: ph('salsa', { w: 44, h: 44, cls: 'thumb r-md', style: 'width:44px;height:44px' }) }),
  ], { cls: 'av-rows' })}</div>
  <div class="fn mu pad center" style="margin:16px 0 8px">Counts are live and real. Friends show only if they share their nights out with you.</div>
</div>${tabbar('home')}${hbar()}`);

/* ================= Your level in your area ================= */
screen('level', { group: 'game', name: 'Level: Westlands Regular to Insider' }, () => `
${sbar()}${nav({ back: 'me', title: 'Your level' })}
<div class="main">
  <div class="sb-space"></div><div style="height:56px"></div>
  <div class="col" style="align-items:center;text-align:center">
    ${gmRing(.83, 176, 14, `<div class="fn mu">Level</div><div class="dxl tnum" style="line-height:48px">7</div><div class="cp mu tnum">1,240 / 1,500 XP</div>`, { cls: 'big' })}
    <div class="t2" style="margin-top:14px">Westlands Regular</div>
    <div class="sb t-2" style="margin-top:2px">260 XP to <b class="semi" style="color:var(--text)">Westlands Insider</b> · top 8% in Westlands</div>
  </div>
  <div class="pad" style="margin-top:18px"><div class="gm-ladder">${[['Newcomer', 'done'], ['Explorer', 'done'], ['Regular', 'now'], ['Insider', ''], ['Local legend', '']].map(([t, s], i) => `<div class="s ${s}"><span class="d">${s === 'done' ? IB('check') : s === 'now' ? '7' : I('lock-simple')}</span><span>${t}</span></div>`).join('')}</div></div>
  <div class="pad" style="margin-top:18px"><div class="gm-week">
    <div class="row between"><span class="hl">Last 7 days</span>${gmXP('+310 XP')}</div>
    <div class="bars">${[['W', 30], ['T', 0], ['F', 160], ['S', 60], ['S', 0], ['M', 0], ['Today', 60]].map(([d, v], i) => `<div><span style="height:${Math.max(4, v / 2)}px" class="${i === 6 ? 'now' : ''}"></span><b>${d}</b></div>`).join('')}</div>
  </div></div>
  ${grp([
    li({ icon: 'users-three', iconBg: 'var(--primary)', title: 'Go out with friends', sub: 'Booked through Plansy or "we went"', right: gmXP('+100') }),
    li({ icon: 'pencil-simple-line', iconBg: 'var(--success)', title: 'Write a Take', sub: '+40 with a photo · double when Visited or Booked', right: gmXP('+60') }),
    li({ icon: 'flag-banner', iconBg: 'var(--accent)', title: 'Start a plan that happens', sub: 'Counts when the night is booked', right: gmXP('+80') }),
    li({ icon: 'map-pin', iconBg: 'var(--color-status-warning)', title: 'A place new to you', sub: 'First Take on a place: +50 more', right: gmXP('+30') }),
    li({ icon: 'thumbs-up', iconBg: 'var(--color-neutral-grey-700)', title: 'Helpful from others', sub: 'Up to 50 a week', right: gmXP('+5') }),
  ], { head: 'How you earn', cls: 'ico-rows', foot: 'No XP for star ratings, for buying anything, or for more than 5 Takes a day. Level is per area: you start fresh in a new city.' })}
  ${grp([
    li({ plainIcon: 'eye', title: 'Early look at new places in Westlands', sub: 'A day before they show in Explore' }),
    li({ plainIcon: 'circle-dashed', title: 'Insider ring on your photo', sub: 'Shows on your Takes and in plans' }),
    li({ plainIcon: 'seal-check', title: '"Insider" on your Takes in Westlands', sub: 'A label, not a boost: ratings stay the same' }),
  ], { head: 'At Westlands Insider', cls: 'ico-rows' })}
</div>${tabbar('me')}${hbar()}`);
