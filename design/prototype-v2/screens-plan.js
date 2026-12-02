/* Plansy prototype v2: The full group plan: invite, availability, private needs, suggest, vote list, deciding, booking tracker, re-plan, crews, plan chat.
   Group 'plan'. iOS 26 frames. Content is made up. The story: Amani's crew, "Friday dinner", Fri 5 Dec 8:00pm.
   The phone clock reads 6:42, so on the group screens it is Thursday 6:42pm and picks close Fri 6pm (23h 18m);
   on the booking and re-plan screens it is Friday 6:42pm.
   Rules kept: one filled button per screen; Jacaranda only for Tilly and Maybe; In is success green;
   In shows names, Maybe shows names, Pass and "can't make it" only as counts (GD-10, decision 4);
   private answers (budget, not tonight, start area, reasons) never on a shared screen. */

/* ---------- helpers (pl prefix) ---------- */
const PL_TRAVEL = [['Amani', 9], ['Wanjiru', 22], ['Kamau', 12], ['Brian', 18], ['Achieng', 14]];
function plSteps(cur) {
  const L = ['Time', 'Suggest', 'Vote', 'Decided', 'Booked'];
  const w = cur <= 0 ? 0 : Math.min(cur, 4) / 4;
  return `<div class="pl-steps"><span class="fillbar" style="width:calc((100% - 48px) * ${w})"></span>${L.map((t, i) => `<div class="s ${i < cur ? 'done' : i === cur ? 'on' : ''}"><span class="d">${i < cur ? IB('check') : i + 1}</span><span class="l">${t}</span></div>`).join('')}</div>`;
}
const PL_BADGE = { in: 'check', maybe: 'question', wait: 'hourglass-simple', out: 'minus' };
const plRing = (name, st = 'in', s = 40, bg = '') => `<span class="pl-ring ${st}" style="width:${s + 8}px;height:${s + 8}px;${bg ? `--ringbg:${bg}` : ''}">${av(name, s)}${st ? `<span class="b">${IB(PL_BADGE[st])}</span>` : ''}</span>`;
const plWho = (name, st, label, bg) => `<div class="pl-who">${plRing(name, st, 40, bg)}<span class="n">${name}</span><span class="s ${st}">${label}</span></div>`;
const plClock = (t, k = '') => `<span class="pl-clock ${k}">${IB('timer')}${t}</span>`;
const plRadio = on => on ? `<span class="pl-radio on">${IF('check-circle')}</span>` : `<span class="pl-radio">${I('circle')}</span>`;
const plTravel = (list = PL_TRAVEL) => `<div class="pl-travel">${list.map(([n, m]) => `<span>${av(n, 20)}${m}m</span>`).join('')}</div>`;
const plStars = (r, src, n) => `<span>${IF('star', 'star')} <b>${r}</b> ${src}${n ? ` (${n})` : ''}</span>`;
const plSeal = (t = 'Verified number') => `<span class="pl-badge">${IF('seal-check')}${t}</span>`;
const plFitLine = (t, k = '') => `<div class="${k}">${k === 'wn' ? IF('warning-circle') : IF('check-circle')}<span>${t}</span></div>`;

/* ================= 22. Invite ================= */
screen('invite', { group: 'plan', name: 'Invite: crews, recents, contacts, code, WhatsApp' }, () => `
${sbar()}${nav({ back: 'new-plan', title: 'Invite', collapses: false, right: `<span class="bd pt" style="padding:0 4px;cursor:pointer" data-go="plan-share">Skip</span>` })}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="pad row between" style="margin-top:4px"><div><div class="t3">Who's coming?</div><div class="fn mu">Friday dinner · Fri 5 Dec · 8pm</div></div>${plClock('Closes Fri 6pm', 'calm')}</div>
  <div class="grp-h" style="margin-top:14px">Added · 5 with you</div>
  <div class="pl-added">
    <div class="p">${plRing('Amani', 'in', 46, 'var(--bg)')}<span>You</span><span class="org">Organiser</span></div>
    ${['Wanjiru', 'Kamau', 'Brian', 'Achieng'].map(n => `<div class="p"><span style="position:relative">${av(n, 50)}<span class="x">${IB('x')}</span></span><span>${n}</span></div>`).join('')}
  </div>
  <div class="pad" style="margin-top:16px"><div class="search">${I('magnifying-glass')}Name, number or @username</div></div>
  <div class="pad pl-tiles" style="margin-top:12px">
    <div class="pl-tile"><div class="row gap8"><span class="ic" style="background:var(--success-soft);color:var(--success)">${IF('whatsapp-logo')}</span><b>WhatsApp</b></div><span>Share to a group. A link, no app needed.</span></div>
    <div class="pl-tile"><div class="row gap8"><span class="ic" style="background:var(--primary-soft);color:var(--primary-text)">${IB('hash')}</span><span class="pl-code">FRI-4K7Q</span><span class="pt" style="font-size:17px;margin-left:auto">${I('copy')}</span></div><span>Plan code. Works until picks close.</span></div>
  </div>
  <div class="pad" style="margin-top:12px"><div class="pl-consent row gap12">
    <span style="width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--fill);color:var(--text-2);font-size:20px;flex:none">${I('address-book')}</span>
    <div class="grow"><div class="hl">Add from contacts</div><div class="fn mu">We ask first. Only checks who uses Plansy. Nothing is stored.</div></div>
    <span class="btn tinted sm">Allow</span>
  </div></div>
  ${grp([
    li({ title: "Amani's crew", sub: '5 people · all added', right: `<span class="pl-check">${IF('check-circle')}</span>` }).replace('<div class="grow">', `${avStack(['Wanjiru', 'Kamau', 'Brian'], 26, { ring: 'var(--surface)' })}<div class="grow">`),
    li({ title: 'Office lunch gang', sub: '8 people · last plan 28 Nov', right: `<span class="btn tinted sm">Add all</span>` }).replace('<div class="grow">', `${avStack(['Dev', 'Otieno', 'Halima'], 26, { ring: 'var(--surface)' })}<div class="grow">`),
  ], { head: 'Crews', cls: 'av-rows' }).replace('grp-h"', 'grp-h" style="margin-top:20px"')}
  ${grp([
    li({ avatar: 'Zara', title: 'Zara', sub: 'Lantern House with you · 22 Nov', right: `<span class="pl-add">${I('plus-circle')}</span>` }),
    li({ avatar: 'Dev', title: 'Dev', sub: 'Office lunch gang · 28 Nov', right: `<span class="pl-add">${I('plus-circle')}</span>` }),
    li({ avatar: 'Nia', title: 'Nia', sub: 'Sunday brunch · 16 Nov · not on Plansy yet', right: `<span class="pl-add">${I('plus-circle')}</span>` }),
  ], { head: 'Recent', cls: 'av-rows' })}
</div>
${dock(btn('Send 4 invites', { go: 'plan-home', icon: 'paper-plane-tilt' }), 'Friends without the app get a link. No sign-up.')}${hbar()}`);

/* ================= 24. Availability ================= */
screen('availability', { group: 'plan', name: 'Availability: works, different time, can\'t make it' }, () => `
${sbar()}${nav({ back: 'plan-home', title: 'Friday dinner', collapses: false, right: gb('chat-circle-dots', 'plan-chat') })}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:60px"></div>
  <div class="pad">${plSteps(0)}</div>
  <div class="pad" style="margin-top:16px"><div class="pl-card">
    <div class="row gap12">${ph('saffronRoom', { w: 48, h: 48, cls: 'r-md', style: 'width:48px;height:48px' })}
    <div class="grow"><div class="fn mu">${av('Amani', 16)} Amani asked</div><div class="hl">Dinner · Fri 5 Dec · 8:00pm</div><div class="fn mu">Westlands · about 2 hours</div></div></div>
    <div class="pl-hair"></div>
    <div class="row between"><span class="fn semi">So far</span><span class="fn mu">3 of 5 answered</span></div>
    <div class="row" style="gap:4px;margin-top:8px;align-items:flex-start;justify-content:space-between">
      ${plWho('Amani', 'in', '8:00pm')}${plWho('Wanjiru', 'in', '8:00pm')}${plWho('Kamau', 'maybe', 'From 8:30')}${plWho('Brian', 'wait', 'Not yet')}
      <div class="pl-who"><span class="pl-count" style="margin:1px">1</span><span class="n mu">Can't</span><span class="s">no names</span></div>
    </div>
  </div></div>
  <div class="pad t3" style="margin-top:18px">Can you make it?</div>
  <div class="pad col gap8" style="margin-top:10px">
    <div class="pl-choice" style="padding:12px 14px"><span class="ic ok">${IF('check-circle')}</span><div class="grow"><div class="hl">Works for me</div><div class="fn mu">Fri 8:00pm</div></div>${plRadio(false)}</div>
    <div class="pl-choice on" style="flex-direction:column;gap:0;padding:12px 14px"><div class="row gap12" style="width:100%"><span class="ic pt">${IF('clock')}</span><div class="grow"><div class="hl">A different time</div><div class="fn mu">I can do <b class="pt">8:30pm to 10:30pm</b></div></div>${plRadio(true)}</div>
      <div style="width:100%;padding:14px 2px 0">
        <div class="pl-slider"><div class="tr"></div><div class="rg" style="left:50%;width:33.3%"></div><span class="mk" style="left:40%"></span><span class="mkl" style="left:40%">Asked 8pm</span><span class="kn" style="left:50%"></span><span class="kn" style="left:83.3%"></span>
        ${['6pm', '7pm', '8pm', '9pm', '10pm', '11pm'].map((t, i) => `<span class="tk" style="left:${i * 20}%">${t}</span>`).join('')}</div>
      </div>
    </div>
    <div class="pl-choice" style="padding:12px 14px"><span class="ic mu">${IF('x-circle')}</span><div class="grow"><div class="hl">Can't make it</div><div class="fn mu">The crew sees a count. Your reason stays private.</div></div>${plRadio(false)}</div>
  </div>
  <div class="pad tilly-line" style="margin-top:16px">${tillyAv(24)}<div class="fn t-2" style="padding-top:3px">8:00pm suits 4 of 5 so far. Tilly suggests it to Amani when everyone has answered.</div></div>
</div>
${dock(btn('Send my answer', { go: 'private-needs' }), 'Answers close Fri 6pm · 23h 18m left')}${hbar()}`);

/* ================= 25. Private needs ================= */
screen('private-needs', { group: 'plan', name: 'Private needs: budget, not tonight, start area, allergies' }, () => `
${sheetBehind('saffron')}
<div class="sheet grouped" style="top:56px">${stepHead(2, 'Your private needs', 'availability')}
  <div class="pad" style="margin-top:10px"><div class="pl-lock"><span class="k">${IF('lock-simple')}</span><div><b>Only Tilly sees this</b><span>Your crew never does. Tilly uses it to rank places for this plan, then forgets it.</span></div></div></div>
  <div class="grp-h" style="margin-top:18px">Most you want to spend, per head</div>
  <div class="chips">${[['KSh 1,500'], ['KSh 2,000', 1], ['KSh 2,500'], ['KSh 3,000'], ['No cap']].map(([t, on]) => `<span class="chip ${on ? 'on' : ''}">${t}</span>`).join('')}</div>
  <div class="grp-f">Places over KSh 2,000 drop down the list. Nobody sees your number.</div>
  <div class="grp-h" style="margin-top:18px">Not tonight</div>
  <div class="chips" style="flex-wrap:wrap">${['Sushi', 'Loud music', 'Shisha'].map(t => `<span class="chip pl-x">${t} ${IB('x')}</span>`).join('')}<span class="chip pl-addchip">${I('plus')} Add</span></div>
  <div style="margin-top:18px">${grp([
    li({ plainIcon: 'map-pin', title: 'Leaving from Kilimani', sub: 'Work · about 7:15pm · 22 min to Westlands', chev: true }),
  ], { cls: 'ico-rows' })}</div>
  <div style="margin-top:18px">${grp([
    li({ icon: 'warning-circle', iconBg: 'var(--error)', title: 'Peanuts', sub: 'Severe allergy', value: 'From profile' }),
    li({ icon: 'leaf', iconBg: 'var(--success)', title: 'No pork', sub: 'Diet', value: 'From profile' }),
  ], { head: 'Allergies and diet', cls: 'ico-rows', foot: `Places with no allergen info can still win, but they are flagged and ranked a little lower. <span class="pt">Edit in Me</span>` })}</div>
  ${dock(btn('Save for Tilly only', { go: 'suggest', icon: 'lock-simple' }))}
</div>${hbar()}`);

/* ================= 26. Suggest ================= */
screen('suggest', { group: 'plan', name: "Suggest: search, 2 of 3 left, Tilly's picks with why they fit" }, () => `
${sbar()}${nav({ back: 'plan-home', title: 'Suggest a place', collapses: false })}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:60px"></div>
  <div class="pad">${plSteps(1)}</div>
  <div class="pad" style="margin-top:16px"><div class="search">${I('magnifying-glass')}Search places for Friday dinner</div></div>
  <div class="pad row between" style="margin-top:12px">
    <div class="row gap8"><span class="row gap4">${[1, 1, 0].map(f => `<span style="width:10px;height:10px;border-radius:5px;background:${f ? 'var(--primary)' : 'var(--fill-2)'}"></span>`).join('')}</span><span class="sb semi">2 of 3 suggestions left</span></div>
    <span class="fn mu">You added Kiko's</span>
  </div>
  <div class="pad row between" style="margin-top:20px"><span class="t3">Tilly's picks for your crew</span>${tag('2 at most', 'tilly')}</div>
  <div class="pad" style="margin-top:10px"><div class="pl-card flush">
    ${ph('lantern', { w: 361, h: 140, cls: '', style: 'height:128px', inner: `<div class="tl">${tag(`${IF('sparkle')} Tilly's pick`, 'glass')}</div>` })}
    <div style="padding:12px 14px 14px">
      <div class="row between"><div class="hl">Lantern House</div>${plSeal()}</div>
      <div class="pl-meta" style="margin-top:3px"><span>Rooftop grill · Westlands</span><span><b>KSh 1,800</b> a head</span></div>
      <div class="pl-meta" style="margin-top:3px">${plStars('4.6', 'Google', '1.2k')}${plStars('4.8', 'Plansy', 38)}<span class="pl-badge ok">${IF('storefront')}Claimed</span></div>
      <div class="pl-why"><div class="h">${IF('sparkle')} WHY IT FITS</div><div class="pl-fit">
        ${plFitLine('<b>Halal options</b> · fits 5 of 5 diets, allergens listed')}
        ${plFitLine("<b>Under everyone's budget</b> · caps stay private")}
        ${plFitLine('<b>9 to 22 min</b> for all 5')}
      </div><div style="margin-top:8px">${plTravel()}</div></div>
    </div>
  </div></div>
  <div class="pad" style="margin-top:10px"><div class="pl-card row gap12" style="align-items:flex-start">
    ${ph('mercato', { w: 72, h: 72, cls: 'r-md', style: 'width:72px;height:72px' })}
    <div class="grow"><div class="row between"><span class="hl">Mercato Verde</span><span class="pl-add">${I('plus-circle')}</span></div>
      <div class="pl-meta"><span>Italian · Kilimani</span><span><b>KSh 2,000</b> a head</span></div>
      <div class="pl-meta" style="margin-top:2px">${plStars('4.4', 'Google', 640)}${plSeal()}</div>
      <div class="pl-fit" style="margin-top:6px">${plFitLine('<b>11 to 24 min</b> for all 5')}${plFitLine('No allergen info yet · flagged for 1 of you', 'wn')}</div>
    </div>
  </div></div>
  <div class="grp-h">Already in the plan</div>
  ${grp([
    li({ img: 'saffron', title: 'Saffron Yard', sub: 'Wanjiru suggested · KSh 2,400 · 3 in', chev: true, go: 'vote-list' }),
    li({ img: 'kiko', title: "Kiko's Kitchen", sub: 'You suggested · KSh 900 · walk-in only', chev: true, go: 'vote-list' }),
  ], { cls: 'img-rows', foot: "Tilly's picks give way to your crew's. Each person can add 3." })}
</div>
${dock(btn('Suggest Lantern House', { go: 'vote-list' }))}${hbar()}`);

/* ================= 27. Vote list ================= */
function plVoteCard({ p, name, meta, price, rating, fit, warn, lead, rank, inN, mayN, passN, mine, inWho, mayWho }) {
  const tot = inN + mayN + passN || 1;
  const voters = `${inWho.length ? `${avStack(inWho, 22, { ring: 'var(--surface)' })}<span><b>${inWho.map(n => n === 'Amani' ? 'You' : n).join(', ')}</b> in</span>` : ''}${mayWho.length ? `<span class="at">${inWho.length ? '· ' : ''}${mayWho.map(n => n === 'Amani' ? 'You' : n).join(', ')} maybe</span>` : ''}${passN ? `<span>· ${passN} pass</span>` : ''}`;
  return `<div class="pl-vcard ${lead ? 'lead' : ''}">
    <div class="row gap12" style="align-items:flex-start">
      <div style="position:relative">${ph(p, { w: 84, h: 84, cls: 'r-md', style: 'width:84px;height:84px' })}<span class="pl-rank" style="left:6px;top:6px">${rank}</span></div>
      <div class="grow">
        <div class="row between"><span class="hl ell">${name}</span>${lead ? tag(`${IF('trophy')} Leading`, 'ok') : ''}</div>
        <div class="pl-meta" style="margin-top:1px"><span>${meta}</span></div>
        <div class="pl-meta" style="margin-top:2px"><span><b>${price}</b> a head</span>${rating}</div>
        <div class="pl-fit" style="margin-top:5px">${plFitLine(fit)}${warn ? plFitLine(warn, 'wn') : ''}</div>
      </div>
    </div>
    <div class="pl-vote">
      <div class="in ${mine === 'in' ? 'on' : ''}">${IB('check')}In <span class="n">${inN}</span></div>
      <div class="maybe ${mine === 'maybe' ? 'on' : ''}">${IB('question')}Maybe <span class="n">${mayN}</span></div>
      <div class="pass ${mine === 'pass' ? 'on' : ''}">${IB('x')}Pass <span class="n">${passN}</span></div>
    </div>
    <div class="pl-tally"><span class="i" style="width:${inN / tot * 100}%"></span><span class="m" style="width:${mayN / tot * 100}%"></span><span class="p" style="width:${passN / tot * 100}%"></span></div>
    <div class="pl-voters">${voters}</div>
  </div>`;
}
screen('vote-list', { group: 'plan', name: 'Vote list: In, Maybe, Pass with live totals' }, () => `
${sbar()}${nav({ back: 'plan-home', title: 'Vote', collapses: false, right: gb('cards', 'huddle') })}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:60px"></div>
  <div class="pad">${plSteps(2)}</div>
  <div class="pad" style="margin-top:14px"><div class="pl-card">
    <div class="row between"><div><div class="fn mu">Votes close Fri 6pm</div><div class="hl">4 of 5 voted</div></div>${plClock('23h 18m')}</div>
    <div class="row" style="gap:4px;margin-top:10px;align-items:center">
      ${[['Amani', 'in'], ['Wanjiru', 'in'], ['Kamau', 'in'], ['Achieng', 'maybe'], ['Brian', 'wait']].map(([n, s]) => plRing(n, s, 32)).join('')}
      <span class="grow"></span><span class="btn tinted sm" style="padding:0 12px">${I('hand-waving')}Nudge</span>
    </div>
  </div></div>
  <div class="pad fn mu row gap6" style="margin-top:10px;align-items:flex-start">${I('eye')}<span>Small plans are not anonymous. Your crew sees who is In or Maybe. Passes show only as a number. Votes save on tap.</span></div>
  <div class="pad col gap12" style="margin-top:12px">
    ${plVoteCard({ p: 'saffron', name: 'Saffron Yard', meta: 'Indian grill · Westlands', price: 'KSh 2,400', rating: plStars('4.5', 'Google', 980), fit: 'Fits 5 of 5 diets · 10 to 21 min', lead: true, rank: 1, inN: 3, mayN: 1, passN: 0, mine: 'in', inWho: ['Amani', 'Wanjiru', 'Kamau'], mayWho: ['Achieng'] })}
    ${plVoteCard({ p: 'lantern', name: 'Lantern House', meta: 'Rooftop grill · Westlands', price: 'KSh 1,800', rating: plStars('4.6', 'Google', '1.2k'), fit: 'Fits 5 of 5 diets · 9 to 22 min', rank: 2, inN: 1, mayN: 2, passN: 1, mine: 'maybe', inWho: ['Wanjiru'], mayWho: ['Amani', 'Achieng'] })}
    ${plVoteCard({ p: 'kiko', name: "Kiko's Kitchen", meta: 'Street food · Westlands · walk-in', price: 'KSh 900', rating: plStars('4.3', 'Google', 410), fit: '8 to 20 min', warn: 'No allergen info · flagged, ranked lower', rank: 3, inN: 1, mayN: 0, passN: 3, mine: 'pass', inWho: ['Kamau'], mayWho: [] })}
  </div>
</div>
${dock(btn('Lock Saffron Yard now', { go: 'deciding' }) + btn('Suggest a place · 2 left', { kind: 'plain', go: 'suggest' }))}${hbar()}`);

/* ================= 29. Deciding ================= */
screen('deciding', { group: 'plan', name: 'Deciding: the short drumroll', cls: 'plain' }, () => {
  const conf = [[40, 70, 'var(--primary)', 8, 14], [330, 60, 'var(--accent)', 10, 6], [70, 250, 'var(--success)', 6, 12], [310, 240, 'var(--warning)', 12, 6], [190, 18, 'var(--accent)', 7, 7], [24, 160, 'var(--warning)', 6, 10], [352, 150, 'var(--primary)', 9, 9], [260, 300, 'var(--success)', 10, 5], [120, 300, 'var(--primary)', 5, 11]];
  const orb = (n, st, lab, x, y) => `<div class="orb" style="left:${x}px;top:${y}px">${plRing(n, st, 34, 'var(--surface)')}<span class="v ${st === 'maybe' ? 'm' : st === 'wait' ? 'w' : ''}">${lab}</span></div>`;
  return `
<div class="ambient"><img src="${photoURL('saffron', 200, 300)}" alt=""></div>
${sbar()}${nav({ back: 'vote-list', close: true, collapses: false })}
<div class="main no-tabs layer" data-go="its-on" style="cursor:pointer">
  <div class="sb-space"></div><div style="height:62px"></div>
  <div class="center"><div class="sh mu">COUNTING 4 VOTES</div><div class="t1" style="margin-top:4px">Drumroll, please.</div></div>
  <div class="pl-stage">
    ${conf.map(([x, y, c, w, h], i) => `<span class="pl-conf" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${c};animation-delay:-${i * .3}s;transform:rotate(${i * 37}deg)"></span>`).join('')}
    <div class="c l">${ph('kiko', { w: 176, h: 228, cls: '', style: 'position:absolute;inset:0' })}</div>
    <div class="c r">${ph('lantern', { w: 176, h: 228, cls: '', style: 'position:absolute;inset:0' })}</div>
    <div class="c w">${ph('saffron', { w: 176, h: 228, cls: '', style: 'position:absolute;inset:0', scrim: true, inner: `<div class="ov" style="bottom:12px;left:12px;right:12px"><div class="hl">Saffron Yard</div><div class="fn" style="color:var(--on-photo-2)">3 in · 1 maybe</div></div>` })}</div>
    ${orb('Wanjiru', 'in', 'IN', 14, 6)}${orb('Kamau', 'in', 'IN', 327, 8)}${orb('Amani', 'in', 'IN', 6, 214)}${orb('Achieng', 'maybe', 'MAYBE', 330, 216)}${orb('Brian', 'wait', 'NO VOTE', 172, 280)}
  </div>
  <div class="pad" style="margin-top:6px"><div class="pl-card pl-checks" style="padding:4px 16px">
    <div><span class="ok-i">${IB('check')}</span>Votes counted<span class="r">3 in · 1 maybe</span></div>
    <div><span class="ok-i">${IB('check')}</span>Diets checked<span class="r">Fits 5 of 5</span></div>
    <div><span class="ok-i">${IB('check')}</span>Time set<span class="r">8:00pm suits 4</span></div>
    <div><span class="pl-spin"></span>Checking a table for 5<span class="r">Saffron Yard</span></div>
  </div></div>
  <div class="pad tilly-line" style="margin-top:16px">${tillyAv(26)}<div class="sb t-2" style="padding-top:3px">Next, I ask Saffron Yard for a table for 5 at 8:00pm. Your crew sees the winner at the same moment.</div></div>
  <div class="center fn mu" style="margin-top:14px">About 3 seconds. A tie goes to the place with more In votes.</div>
</div>${hbar()}`;
});

/* ================= 31. Booking tracker ================= */
screen('booking-tracker', { group: 'plan', name: 'Booking tracker: Sent, Seen, Confirmed' }, () => `
<div class="ambient"><img src="${photoURL('saffron', 200, 300)}" alt=""></div>
${sbar()}${nav({ back: 'its-on', title: 'Booking', collapses: false, right: gb('chat-circle-dots', 'plan-chat') })}
<div class="main no-tabs layer">
  <div class="sb-space"></div><div style="height:60px"></div>
  <div class="pad">${plSteps(4)}</div>
  <div class="pad" style="margin-top:16px"><div class="pl-card row gap12">
    ${ph('saffron', { w: 60, h: 60, cls: 'r-md', style: 'width:60px;height:60px' })}
    <div class="grow"><div class="row gap6"><span class="hl">Saffron Yard</span>${tag(`${IF('storefront')} Claimed`, 'ok')}</div>
      <div class="fn mu">Fri 5 Dec · 8:00pm · table for 5</div>
      <div class="pl-meta" style="margin-top:2px">${plSeal('Number checked by our team')}</div></div>
  </div></div>
  <div class="pad" style="margin-top:20px"><span class="pl-live" style="color:var(--primary-text)">Waiting for a reply</span>
    <div class="t2" style="margin-top:6px">Saffron Yard has seen it.</div>
    <div class="sb t-2" style="margin-top:2px">They usually reply in 15 min. Asked 11 min ago.</div>
    <div class="pl-wait"><span style="width:73%"></span></div>
    <div class="row gap8" style="margin-top:10px">${avStack(['Wanjiru', 'Kamau', 'Brian', 'Achieng'], 22, { ring: 'var(--bg)' })}<span class="fn t-2">Your crew sees <b class="semi" style="color:var(--text)">"Booking in progress"</b></span></div>
  </div>
  <div class="pad" style="margin-top:18px"><div class="pl-card pl-track">
    <div class="t"><span class="dt">${IB('paper-plane-tilt')}</span><div class="grow"><div class="hd"><b>Sent</b><span>6:31pm</span></div><div class="sub">Tilly sent it on WhatsApp from the Plansy number</div></div></div>
    <div class="t next"><span class="dt">${IB('checks')}</span><div class="grow"><div class="hd"><b>Seen</b><span>6:38pm</span></div><div class="sub">Read on their WhatsApp</div></div></div>
    <div class="t wait"><span class="dt">${IB('hourglass-simple')}</span><div class="grow"><div class="hd"><b>Confirmed</b><span>waiting</span></div><div class="sub">No reply by 7:00pm? Tilly tells you and offers the next pick.</div></div></div>
  </div></div>
  <div style="margin-top:4px">${grp([
    li({ title: 'Party', value: '5 people' }),
    li({ title: 'Time', value: '8:00pm, up to 9:30pm' }),
    li({ title: 'Deposit', value: 'None asked' }),
    li({ title: 'Note to venue', value: '1 severe nut allergy' }),
  ], { head: 'What Tilly asked for', foot: 'Nothing is charged. Cancel any time before they confirm.' })}</div>
</div>
${dock(btn('Call Saffron Yard yourself', { kind: 'tinted', icon: 'phone' }) + btn('Message them from my WhatsApp', { kind: 'plain', icon: 'whatsapp-logo' }))}${hbar()}`);

/* ================= 32. Re-plan ================= */
screen('re-plan', { group: 'plan', name: 'Re-plan: venue offered 9pm, next pick, quick re-vote' }, () => `
${sbar()}${nav({ back: 'booking-tracker', title: 'Change of plan', collapses: false })}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:64px"></div>
  <div class="pad"><div class="row gap8" style="margin-bottom:8px">${ph('saffron', { w: 28, h: 28, cls: '', style: 'width:28px;height:28px;border-radius:14px' })}<span class="fn mu"><b class="semi" style="color:var(--text)">Saffron Yard</b> replied on WhatsApp · 6:44pm</span></div>
    <div class="pl-wa">Sorry, 8:00 is fully booked. We can do 9:00pm for 5.<span class="tm">6:44pm ${IB('checks')}</span></div>
    <div class="fn mu" style="margin-top:6px">${I('info')} Your 8:00 ask is closed. Nothing was charged.</div>
  </div>
  <div class="pad tilly-line" style="margin-top:16px">${tillyAv(26)}<div class="sb" style="padding-top:3px">8:00 is gone. Choose what happens next. <span class="t-2">Your crew hears once you choose.</span></div></div>
  <div class="pad col gap8" style="margin-top:14px">
    <div class="pl-choice on"><span class="ic pt">${IF('clock')}</span><div class="grow"><div class="row between"><span class="hl">Take 9:00pm</span>${tag('Quickest', 'ok')}</div><div class="fn mu" style="margin-top:2px">Same place, 30 min later. Inside everyone's time window. Tilly confirms in one message.</div></div>${plRadio(true)}</div>
    <div class="pl-choice">${ph('lantern', { w: 40, h: 40, cls: 'r-md', style: 'width:40px;height:40px' })}<div class="grow"><div class="hl">Next pick: Lantern House</div><div class="fn mu" style="margin-top:2px">Runner-up · 1 in, 2 maybe · KSh 1,800 · 9 to 22 min</div><div class="fn mu">Tilly asks for 8:30pm. Usually replies in 10 min.</div></div>${plRadio(false)}</div>
    <div class="pl-choice"><span class="ic pt">${IF('chart-bar')}</span><div class="grow"><div class="hl">Quick re-vote, 10 min</div><div class="fn mu" style="margin-top:2px">Crew picks: 9:00pm at Saffron Yard, or 8:30pm at Lantern House. Closes 6:55pm.</div><div class="row gap6" style="margin-top:6px">${avStack(CREW, 20, { ring: 'var(--surface)' })}<span class="fn mu">Push to all 5</span></div></div>${plRadio(false)}</div>
  </div>
</div>
${dock(btn('Take 9:00pm at Saffron Yard', { go: 'booked' }) + btn('Call Saffron Yard', { kind: 'plain', icon: 'phone' }))}${hbar()}`);

/* ================= 42. Crews ================= */
screen('crews', { group: 'plan', name: 'Crews: members, past plans, try next, favourites' }, () => `
${sbar()}${nav({ title: tabLabel('plan'), right: gb('plus', 'new-plan') })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle(tabLabel('plan'))}
  <div style="margin-top:14px"><div class="seg"><div data-go="plans">Plans</div><div class="on">Crews</div></div></div>
  <div class="pad" style="margin-top:18px"><div class="pl-card">
    <div class="row gap12">${avStack(CREW, 34, { ring: 'var(--surface)' })}<span class="grow"></span><button class="btn sm" data-go="new-plan">${I('plus')}Plan</button></div>
    <div class="t2" style="margin-top:10px">Amani's crew</div>
    <div class="fn mu">5 people · together since March · usually Fridays in Westlands</div>
    <div class="pl-stats"><div><b>14</b><span>plans</span></div><div><b>11</b><span>booked</span></div><div><b>4.4 ${IF('star', 'wn')}</b><span>avg take</span></div></div>
    <div class="row between" style="margin-top:16px"><span class="hl">Favourites</span><span class="fn mu">most visited</span></div>
    <div class="pl-fav">${[['lantern', 'Lantern House', '4 times'], ['kiko', "Kiko's Kitchen", '3 times'], ['saffronRoom', 'Saffron Yard', '2 times']].map(([p, n, c]) => `<div data-go="place">${ph(p, { w: 104, h: 76, cls: 'r-md', style: 'height:70px' })}<div class="fn semi ell" style="margin-top:5px">${n}</div><div class="cp mu">${c}</div></div>`).join('')}</div>
    <div class="row gap8" style="margin-top:16px">${tillyAv(20)}<span class="hl">Try next</span><span class="fn mu">the crew's memory</span></div>
    <div class="pl-try" style="margin-top:2px">
      ${[['mercato', 'Mercato Verde', 'Achieng saved it · garden table'], ['ember', 'Ember & Ash', 'New grill · 3 of you saved it'], ['kanzi', 'Kanzi Rooftop', 'Wanjiru: "next birthday?"']].map(([p, n, w]) => `<div data-go="place">${ph(p, { w: 36, h: 36, cls: 'r-md', style: 'width:36px;height:36px' })}<div class="grow"><div class="sb semi">${n}</div><div class="fn mu ell">${w}</div></div>${I('caret-right', 'mu')}</div>`).join('')}
    </div>
  </div></div>
  ${grp([
    li({ img: 'lantern2', title: 'Lantern House', sub: 'Sat 22 Nov · 5 went · squared up', value: `4.5 ${IF('star')}`, chev: true }),
    li({ img: 'kiko', title: "Kiko's Kitchen", sub: 'Fri 7 Nov · 4 went · KSh 950 each', value: `4.2 ${IF('star')}`, chev: true }),
    li({ img: 'thornhill', title: 'Thornhill Gardens', sub: 'Sun 26 Oct · 5 went · brunch', value: `4.6 ${IF('star')}`, chev: true }),
  ], { head: "Amani's crew · past plans", cls: 'img-rows' })}
  ${grp([
    ['Office lunch gang', ['Dev', 'Otieno', 'Halima'], '8 people · 6 plans · last Bean & Bloom'],
    ['Family Sundays', ['Zara', 'Imani', 'Sami'], '6 people · 9 plans · last Thornhill Gardens'],
  ].map(([n, p, m]) => li({ title: n, sub: m, chev: true }).replace('<div class="grow">', `${avStack(p, 26, { ring: 'var(--surface)' })}<div class="grow">`)), { head: 'Other crews', cls: 'av-rows' })}
</div>${tabbar('plan')}${hbar()}`);

/* ================= Plan chat ================= */
screen('plan-chat', { group: 'plan', name: "Plan chat: Tilly cards, system messages, a poll" }, () => `
${sbar()}
<div class="pl-chathead">${gb('caret-left', 'plan-home')}${avStack(['Wanjiru', 'Kamau', 'Brian'], 30, { ring: 'var(--surface)' })}<div class="grow"><div class="hl ell">Friday dinner</div><div class="fn mu ell">5 people · Fri 5 Dec · 8pm</div></div>${gb('info')}</div>
<div class="pl-pin">${ph('saffron', { w: 32, h: 32, cls: 'r-md', style: 'width:32px;height:32px' })}<div class="grow"><div class="fn semi ell">Saffron Yard leads · 3 in</div><div class="cp mu">Picks close Fri 6pm</div></div>${plClock('23h 18m')}<span class="btn tinted sm" data-go="vote-list" style="height:30px;padding:0 12px">Vote</span></div>
<div class="main no-tabs" style="display:flex;flex-direction:column-reverse;padding:0 0 116px"><div class="col gap12" style="padding:180px var(--gutter) 0">
  <span class="pl-sys">Thu 5:10pm</span>
  <span class="pl-sys">${I('calendar-plus')} Amani started the plan · Dinner, Fri 8pm</span>
  <div class="pl-msg">${tillyAv(28)}<div><div class="who" style="color:var(--accent-text)">Tilly</div><div class="pl-tcard">
    <div class="sb">I picked 2 places that fit all 5 diets and everyone's budget.</div>
    <div class="rw">${ph('saffron', { w: 40, h: 40, cls: 'r-md', style: 'width:40px;height:40px' })}<div class="grow"><div class="sb semi">Saffron Yard</div><div class="cp mu">KSh 2,400 · 10 to 21 min · halal</div></div></div>
    <div class="rw">${ph('lantern', { w: 40, h: 40, cls: 'r-md', style: 'width:40px;height:40px' })}<div class="grow"><div class="sb semi">Lantern House</div><div class="cp mu">KSh 1,800 · 9 to 22 min · rooftop</div></div></div>
  </div></div></div>
  <span class="pl-sys ok">${IF('check-circle')} Wanjiru is in</span>
  <div class="pl-msg">${av('Wanjiru', 28)}<div><div class="who">Wanjiru</div><div class="bub-in">Saffron Yard. Their lamb chops are unreal.</div></div></div>
  <div class="pl-msg">${av('Kamau', 28)}<div><div class="who">Kamau · poll</div><div class="pl-poll">
    <div class="sb semi">Start at 8:00 or 8:30?</div>
    <div class="op mine"><span class="fill" style="width:60%"></span>${IF('check-circle', 'pt')}<span>8:00pm</span><span class="grow"></span>${avStack(['Amani', 'Wanjiru', 'Achieng'], 20, { ring: 'var(--surface)' })}<span class="tnum">3</span></div>
    <div class="op"><span class="fill" style="width:40%"></span><span>8:30pm</span><span class="grow"></span>${avStack(['Kamau', 'Brian'], 20, { ring: 'var(--surface)' })}<span class="tnum">2</span></div>
    <div class="cp mu" style="margin-top:8px">Poll closes 9pm tonight · names show</div>
  </div></div></div>
  <div class="bub-out">8 it is. I'll book once picks close.</div>
  <span class="pl-sys wn">${IF('timer')} Picks close in 23h · Brian hasn't voted</span>
</div></div>
<div class="pl-compose">
  <div class="chips" style="padding:0 0 8px;gap:6px">${[['sparkle', 'Ask Tilly'], ['chart-bar', 'Poll'], ['clock', 'Running late']].map(([i, t]) => `<span class="chip" style="height:30px;font-size:13px">${I(i)}${t}</span>`).join('')}</div>
  <div class="row gap8"><span class="plus">${I('plus')}</span><span class="fld">Message the crew</span><span class="send">${IB('arrow-up')}</span></div>
</div>${hbar()}`);
