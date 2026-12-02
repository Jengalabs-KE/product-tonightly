/* Plansy prototype v2: The night and after, parties and the rest: plan card, running late, home safe, review with voice draft, parties, submit, report, privacy.
   Group 'night'. iOS 26 frames unless desk(). Content is made up: people, venues, codes, M-Pesa references and numbers. */

/* status bar with the time of the moment (the night runs later than the 6:42 default) */
const nbar = (t = '7:48', onPhoto = false) => `<div class="sbar ${onPhoto ? 'on-photo' : ''}"><span>${t}</span><span class="ic">${IF('cell-signal-full')}${IF('wifi-high')}${IF('battery-full')}</span></div>`;
/* avatar with a small status badge */
const stAv = (name, s, icon, bg) => `<span class="av-wrap">${av(name, s)}<span class="st" style="background:${bg}">${IB(icon)}</span></span>`;
const nBehind = (p = 'saffron', t = '7:48') => `<div class="behind" style="transform:scale(.93) translateY(8px);border-radius:44px;overflow:hidden;background:var(--surface)">${ph(p, { w: 393, h: 852, cls: '', style: 'position:absolute;inset:0;opacity:.85' })}</div>${nbar(t, true)}`;
const radio = on => `<span class="n-radio ${on ? 'on' : ''}"></span>`;
const stars = (n, size = 13) => `<span style="color:var(--primary);font-size:${size}px;white-space:nowrap">${[1, 2, 3, 4, 5].map(i => i <= n ? IF('star') : (i - .5 === n ? IF('star-half') : `<span style="color:var(--fill-2)">${IF('star')}</span>`)).join('')}</span>`;

/* ================= 33. Tonight's plan card (the night) ================= */
screen('night', { group: 'night', name: "Tonight's plan (the night)" }, () => `
<div class="ambient"><img src="${photoURL('saffron', 200, 300)}" alt=""></div>
${nbar('7:48', true)}${nav({ back: 'plans', title: 'Friday dinner', onPhoto: true, right: gb('export', 'plan-share', { onPhoto: true }) })}
<div class="main no-tabs layer">
  ${ph('saffron', { w: 393, h: 230, cls: '', style: 'height:206px', top: true, scrim: true, inner: `<div class="ov" style="bottom:14px"><div class="row gap8">${tag('Tonight', 'glass')}<span class="fn" style="color:var(--on-photo-2)">Friday dinner · Amani's crew</span></div><div class="t1" style="margin-top:6px">Saffron Yard, 8:00pm</div><div class="sb" style="color:var(--on-photo-2)">Westlands · Mpaka Rd · table for 5</div></div>` })}
  <div class="pad" style="margin-top:12px">
    <div class="n-pass">
      <div><div class="cp mu">Booking code</div><div class="hl mono">PLN-48K2</div></div>
      <div><div class="cp mu">Table</div><div class="hl">12 · window</div></div>
      <div><div class="cp mu">Deposit</div><div class="hl">None</div></div>
      <div><div class="cp mu">Held until</div><div class="hl">8:15pm</div></div>
    </div>
    <div class="fn mu" style="margin-top:6px"><span class="ok">${IF('check-circle')}</span> Confirmed by Saffron Yard on WhatsApp, Wed 6:21pm</div>
  </div>
  <div class="pad n-tiles" style="margin-top:12px">
    <div class="n-tile">${I('navigation-arrow')}<div class="hl">9 min</div><div class="cp">3.1 km away</div></div>
    <div class="n-tile">${I('letter-circle-p')}<div class="hl">KSh 200</div><div class="cp">Basement</div></div>
    <div class="n-tile">${I('car-profile')}<div class="hl">Ride home</div><div class="cp">3 apps ready</div></div>
  </div>
  ${grp([
    li({ title: 'Wanjiru', sub: 'At the table since 7:41pm', right: tag(`${IB("check")}Arrived`, 'ok') }).replace('<div class="grow">', `${stAv('Wanjiru', 40, 'check', 'var(--success)')}<div class="grow">`),
    li({ title: 'Kamau', sub: 'Waiyaki Way · slow traffic', right: `<span class="n-eta">12 min<small>On the way</small></span>` }).replace('<div class="grow">', `${stAv('Kamau', 40, 'car-profile', 'var(--primary)')}<div class="grow">`),
    li({ title: 'Brian', sub: 'Tilly told the venue at 7:30pm', right: tag(`${I('clock')}20 min late`, 'wn') }).replace('<div class="grow">', `${stAv('Brian', 40, 'clock', 'var(--warning)')}<div class="grow">`),
    li({ title: 'You', sub: 'Leave now to make 8:00pm', right: `<span class="n-eta">9 min<small>By car</small></span>` }).replace('<div class="grow">', `${av('Amani', 40)}<div class="grow">`),
    li({ title: 'Achieng', sub: 'Not sharing location · said "on my way"', right: tag('Coming') }).replace('<div class="grow">', `${av('Achieng', 40)}<div class="grow">`),
  ], { head: "Who's on the way · live", cls: 'av-rows', foot: 'Live location is for this plan only. It stops at 2am, or when each of you is home. Achieng chose not to share.' })}
  ${grp([
    li({ plainIcon: 'navigation-arrow', title: 'Directions', sub: '9 min by car · 3.1 km · via Waiyaki Way', chev: true }),
    li({ plainIcon: 'letter-circle-p', title: 'Parking', sub: 'Basement, KSh 200 · valet after 7pm · from Saffron Yard, checked 3 days ago' }),
    li({ plainIcon: 'door-open', title: 'Way in', sub: 'Mpaka Rd entrance, 1st floor, lift beside the pharmacy' }),
    li({ plainIcon: 'phone', title: 'Call Saffron Yard', sub: 'Verified number · usually answers', chev: true }),
  ], { head: 'Getting there' })}
  ${grp([
    li({ img: '', plainIcon: 'car-profile', title: 'Bolt', sub: 'Opens Bolt with your home filled in', chev: true }),
    li({ plainIcon: 'car-simple', title: 'Uber', sub: 'Opens Uber with your home filled in', chev: true }),
    li({ plainIcon: 'taxi', title: 'Little', sub: 'Opens Little with your home filled in', chev: true }),
    li({ plainIcon: 'house-line', title: 'Home safe check', sub: 'Tilly asks at 11:30pm, then tells the crew', sw: true }),
  ], { head: 'Ride home', foot: 'Prices and drivers come from each app. Plansy never sees your trip unless you share it.' })}
  ${grp([
    li({ plainIcon: 'receipt', title: 'Square up after', sub: 'Wanjiru scans the bill · split evenly by 5', chev: true, go: 'square-up' }),
    li({ plainIcon: 'share-network', title: 'Share plan', sub: 'plansy.app/p/fri-dinner · address and time only', chev: true, go: 'plan-share' }),
  ], { head: 'After' })}
  <div style="height:20px"></div>
</div>
${dock(`<div class="row gap8">${btn('Directions', { icon: 'navigation-arrow', style: 'flex:1' })}${btn('Running late', { kind: 'tinted', icon: 'clock', go: 'running-late', style: 'flex:1' })}</div>`, 'Tilly reminds you at 7:35pm if you haven\'t left.')}${hbar()}`);

/* ================= Running late (sheet) ================= */
screen('running-late', { group: 'night', name: 'Running late (Tilly tells the venue and crew)' }, () => `
${nBehind('saffron', '7:49')}
<div class="sheet grouped" style="top:128px">
  <div class="grab"></div>
  <div class="sheet-h"><div class="gb" data-go="night">${I('x')}</div><span class="ttl">Running late</span><span style="width:36px"></span></div>
  <div class="pad tilly-line" style="margin-top:10px">${tillyAv(28)}<div class="sb" style="padding-top:3px">How late? I'll tell Saffron Yard and your crew. Your table is held until 8:15pm.</div></div>
  <div class="pad n-opts" style="margin-top:16px">
    <div class="n-opt"><b>10</b><span>min</span></div>
    <div class="n-opt on"><b>20</b><span>min</span></div>
    <div class="n-opt"><b>30</b><span>min</span></div>
    <div class="n-opt"><b style="font-size:17px">Other</b><span>time</span></div>
  </div>
  <div class="pad fn mu center" style="margin-top:8px">You arrive about <b class="semi" style="color:var(--text)">8:20pm</b>. Kamau and Wanjiru are on time.</div>
  ${grp([
    li({ img: 'saffron', title: 'Saffron Yard', sub: 'On WhatsApp · hold table 12 till 8:25pm', sw: true }),
    `<div class="li"><span style="width:44px;flex:none">${avStack(['Wanjiru', 'Kamau'], 28, { ring: 'var(--surface)' })}</span><div class="grow"><div class="ttl">Your crew (4)</div><div class="sub">In the plan, and on WhatsApp for 2</div></div><span class="sw on"></span></div>`,
  ], { head: 'Tilly tells', cls: 'img-rows' })}
  <div class="grp-h">What Saffron Yard reads</div>
  <div class="n-quote">Hi Saffron Yard, this is Tilly from Plansy. Table for 5 at 8:00pm, booking <b class="mono">PLN-48K2</b>: Amani is running 20 min late. The others are on time. Please hold the table until 8:25pm. Thank you.</div>
  <div class="grp-f">Saffron Yard usually holds tables for 15 minutes. If they can't, Tilly tells you at once.</div>
  ${dock(btn("Tell them I'm 20 min late", { go: 'night' }))}
</div>${hbar()}`);

/* ================= 35. Home safe ================= */
screen('home-safe', { group: 'night', name: 'Home safe check', cls: 'plain' }, () => `
<div class="ambient"><img src="${photoURL('bar', 200, 300)}" alt=""></div>
${nbar('11:52')}${nav({ back: 'night', close: true, collapses: false, right: gb('dots-three') })}
<div class="main no-tabs layer">
  <div class="sb-space"></div><div style="height:34px"></div>
  <div class="col" style="align-items:center;text-align:center">
    <div class="n-disc">${IF('house-line')}</div>
    <div class="t1" style="margin-top:12px">Did you get home?</div>
    <div class="sb t-2" style="margin-top:4px;max-width:300px">Friday dinner ended at 11:20pm. Tap once and your crew knows you're safe.</div>
  </div>
  <div style="margin-top:6px">${grp([
    li({ title: 'Wanjiru', sub: 'Home safe · 11:31pm', right: tag(`${IB("check")}Home`, 'ok') }).replace('<div class="grow">', `${stAv('Wanjiru', 40, 'check', 'var(--success)')}<div class="grow">`),
    li({ title: 'Kamau', sub: 'Home safe · 11:44pm', right: tag(`${IB("check")}Home`, 'ok') }).replace('<div class="grow">', `${stAv('Kamau', 40, 'check', 'var(--success)')}<div class="grow">`),
    li({ title: 'Brian', sub: 'Bolt KDK 418Q · shared his trip', right: `<span class="n-eta">8 min<small>To go</small></span>` }).replace('<div class="grow">', `${stAv('Brian', 40, 'car-profile', 'var(--primary)')}<div class="grow">`),
    li({ title: 'Achieng', sub: 'No answer · asked 11:30pm', right: tag(`${I('clock')}Ask 12:15am`, 'wn') }).replace('<div class="grow">', `${stAv('Achieng', 40, 'question', 'var(--warning)')}<div class="grow">`),
    li({ title: 'You', sub: 'Waiting for your tap', right: tag('Not yet') }).replace('<div class="grow">', `${av('Amani', 40)}<div class="grow">`),
  ], { head: 'Your crew', cls: 'av-rows', foot: "If Achieng doesn't answer by 12:15am, Tilly asks once more, then texts her trusted contact. Only the crew sees this." })}</div>
  ${grp([
    li({ plainIcon: 'share-network', title: 'Share my trip', sub: 'Live until you tap home safe', chev: true }),
    li({ plainIcon: 'phone-call', title: 'Need help now? Call 999', sub: 'Kenya police, fire and ambulance', cls: 'danger' }),
  ])}
</div>
${dock(btn("I'm home safe", { icon: 'house-line', go: 'take-voice' }) + btn('Not yet, ask me in 30 min', { kind: 'plain' }), 'Your live location stops when you tap.')}${hbar()}`);

/* ================= 36. Review composer with the voice draft ================= */
screen('take-voice', { group: 'night', name: 'Take with a voice draft (verified visit)' }, () => {
  const v = 4.5, pct = (v - 1) / 4 * 100;
  return `
${nbar('10:14')}${nav({ back: 'activity', close: true, title: 'Your Take', collapses: false, right: `<span class="btn plain" style="height:44px">Save draft</span>` })}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:56px"></div>
  <div class="pad row gap12">${ph('saffron', { w: 52, h: 52, cls: 'r-md', style: 'width:52px;height:52px' })}<div class="grow"><div class="hl">Saffron Yard</div><div class="fn mu">Fri 5 Dec · with Amani's crew</div></div>${tag(`${IF('seal-check')}Verified visit`, 'ok')}</div>
  <div class="pad fn mu" style="margin-top:6px">Your booking PLN-48K2 matched this visit, so your Take counts double in scores.</div>
  <div class="n-card" style="margin-top:12px;padding-bottom:10px">
    <div class="row between"><span class="hl">Overall</span><span><b class="t3 tnum">${v}</b> <span class="sb mu">Really good</span></span></div>
    <div class="n-slider"><div class="tr"></div><div class="fl" style="width:${pct}%"></div>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<span class="tk" style="left:${i * 12.5}%"></span>`).join('')}<div class="th" style="left:${pct}%"></div></div>
    <div class="n-scale"><span>1 Poor</span><span>3 Fine</span><span>5 Loved it</span></div>
  </div>
  <div class="n-card" style="margin-top:10px">
    <div class="row gap12"><div class="n-mic">${IF('microphone')}</div><div class="grow"><div class="wave">${[8, 14, 22, 18, 26, 12, 20, 28, 16, 24, 10, 18, 26, 22, 14, 20, 12, 8, 16, 22, 10, 14, 18, 12].map((h, i) => `<span class="${i < 24 ? 'p' : ''}" style="height:${h}px"></span>`).join('')}</div><div class="cp mu">0:38 of 60s · English and Sheng</div></div></div>
    <div class="n-trans" style="margin-top:10px">"Ile lamb chops ilikuwa fire. Service ilikuwa slow mwanzo, but the live band saved the night. Ask for the window table."</div>
    <div class="n-draft">
      <div class="row between"><span class="fn at semi">${IF('sparkle')} Tilly's draft</span><span class="fn pt semi">${I('pencil-simple')} Edit</span></div>
      <div class="sb" style="margin-top:4px">The lamb chops were unreal. Service was slow at first, but the live band made the night. Ask for the window table.</div>
    </div>
  </div>
  <div class="pad" style="margin-top:14px"><div class="fn mu" style="margin-bottom:8px">Tags · Tilly picked 3 from your note</div>
    <div class="n-wrap">${[['Lamb chops', 1], ['Live music', 1], ['With friends', 1], ['Slow service', 0], ['Date night', 0]].map(([t, on]) => `<span class="chip sm ${on ? 'sel' : ''}">${on ? IB('check') : ''}${t}</span>`).join('')}<span class="chip sm add">${I('plus')}Add</span></div>
  </div>
  <div style="margin-top:14px">${grp([
    li({ title: 'Food, service, vibe, value', sub: `Food 5 · Service 3 · Vibe 5 · Value 4 <span class="at">· suggested</span>`, right: I('caret-down', 'chev') }),
  ])}</div>
  <div class="pad" style="margin-top:14px"><div class="fn mu" style="margin-bottom:8px">Photos · 3</div>
    <div class="n-ph">${['saffronFood', 'saffronDish', 'saffronRoom'].map(p => ph(p, { w: 64, h: 64, cls: 'r-md', style: 'width:64px;height:64px' })).join('')}<span class="add">${I('camera-plus')}</span></div>
  </div>
  <div class="pad fn mu" style="margin-top:14px">Audio is deleted when you post. One Take per place every 30 days; you can update it.</div>
</div>
${dock(btn('Post Take', { go: 'seen' }), 'Posts as Amani K. · seen by everyone')}${hbar()}`;
});

/* ================= 37. Host a party ================= */
screen('party-new', { group: 'night', name: 'Host a party' }, () => `
${sbar()}${nav({ back: 'plans', close: true, title: 'Host a party', collapses: false })}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:56px"></div>
  <div class="pad"><div class="fn mu" style="margin-bottom:8px">What kind?</div>
    <div class="n-wrap">${[['cake', 'Birthday', 1], ['house-line', 'House party', 0], ['fork-knife', 'Dinner', 0], ['graduation-cap', 'Graduation', 0], ['game-controller', 'Games night', 0]].map(([ic, t, on]) => `<span class="chip sm ${on ? 'sel' : ''}">${I(ic)}${t}</span>`).join('')}</div>
  </div>
  <div style="margin-top:16px">${grp([
    li({ title: 'Name', value: `<span style="color:var(--text)">Amani's 30th</span>` }),
    li({ title: 'When', value: 'Sat 13 Dec · 7pm till late', chev: true }),
    li({ title: 'RSVP by', value: 'Wed 10 Dec', chev: true }),
  ])}</div>
  <div class="seg" style="margin-top:16px;margin-bottom:8px"><div>A venue</div><div class="on">Private address</div></div>
  ${grp([
    li({ plainIcon: 'map-pin', title: 'House 14, Kileleshwa', sub: `${I('lock-simple')} Shown only to guests you accept`, chev: true }),
    li({ plainIcon: 'eye', title: 'Who can see it', sub: 'People with the link. Public goes through our checks.', value: 'Invite only', chev: true }),
  ])}
  <div style="margin-top:16px">${grp([
    li({ title: 'Chip-in', sub: 'Cake and drinks · target KSh 25,000 by 12 Dec', value: 'KSh 1,000', chev: true }),
    li({ title: 'Questions for guests', sub: 'Food needs (only you see) · a song request', value: '2', chev: true }),
    li({ title: 'Plus-ones', sub: '1 each · you approve every guest', sw: true }),
  ], { head: 'Options' })}</div>
</div>
${dock(btn('Create and get the link', { go: 'party-host' }), 'Guests RSVP in their browser. No app needed.')}${hbar()}`);

/* ================= 38. Party page (host) ================= */
screen('party-host', { group: 'night', name: 'Party page (host)' }, () => `
${sbar(true)}${nav({ back: 'plans', title: "Amani's 30th", onPhoto: true, right: gb('pencil-simple', '', { onPhoto: true }) + gb('export', '', { onPhoto: true }) })}
<div class="main no-tabs">
  ${ph('cheers', { w: 393, h: 230, cls: '', style: 'height:200px', top: true, scrim: true, inner: `<div class="ov" style="bottom:14px"><div class="row gap8">${tag("You're hosting", 'glass')}<span class="fn" style="color:var(--on-photo-2)">Invite only · ${I('lock-simple')} private address</span></div><div class="t1" style="margin-top:6px">Amani's 30th</div><div class="sb" style="color:var(--on-photo-2)">Sat 13 Dec · 7pm till late · Kileleshwa</div></div>` })}
  <div class="pad n-stats" style="margin-top:12px">
    <div><b class="ok">18</b><span>Going</span></div><div><b class="at">5</b><span>Maybe</span></div><div><b>3</b><span>Can't go</span></div><div><b class="mu">6</b><span>No reply</span></div>
  </div>
  <div style="margin-top:12px">${grp([
    `<div class="li"><span style="width:48px">${avStack(['Nia', 'Liam'], 30, { ring: 'var(--surface)' })}</span><div class="grow"><div class="ttl"><b class="semi">2 asking to come</b></div><div class="sub">Nia (Wanjiru's +1) and Liam</div></div>${btn('Review', { kind: 'tinted sm', full: false })}</div>`,
  ])}</div>
  <div class="n-card" style="margin-top:12px;background:var(--surface)">
    <div class="row between"><span class="hl">Chip-in</span><span class="fn mu">Closes Fri 12 Dec</span></div>
    <div class="row" style="align-items:baseline;gap:6px;margin-top:4px"><span class="t2 tnum">KSh 14,000</span><span class="sb mu">of 25,000 · cake and drinks</span></div>
    <div class="n-bar" style="margin-top:8px"><span style="width:56%"></span></div>
    <div class="row between fn" style="margin-top:8px"><span class="t-2">14 of 25 paid</span><span class="mu">Next: Wed 10 Dec reminder</span></div>
    <div class="row gap8 fn" style="margin-top:8px;padding-top:8px;border-top:.5px solid var(--hair)">${av('Dev', 22)}<span class="grow t-2 ell">Dev · KSh 1,000 · <span class="mono">SLC4K7P2QX</span></span><span class="mu">4:12pm</span></div>
  </div>
  ${grp([
    li({ plainIcon: 'bowl-food', title: 'Food needs', sub: '3 vegetarian · 1 no pork · 1 nut allergy', value: '5', chev: true }),
    li({ plainIcon: 'music-notes', title: 'Song requests', sub: 'Most asked: Afro house (4)', value: '11', chev: true }),
  ], { head: 'Answers · only you see names', cls: 'ico-rows' })}
  ${grp([
    li({ avatar: 'Wanjiru', title: 'Wanjiru', sub: 'Plus Nia · chipped in KSh 2,000', right: tag('Going', 'ok') }),
    li({ avatar: 'Kamau', title: 'Kamau', sub: 'Chipped in KSh 1,000', right: tag('Going', 'ok') }),
    li({ avatar: 'Brian', title: 'Brian', sub: '"Might be late from Nakuru"', right: tag('Maybe', 'maybe') }),
    li({ avatar: 'Zara', title: 'Zara', sub: 'Travelling that weekend', right: tag("Can't go") }),
    li({ avatar: 'Halima', title: 'Halima', sub: 'Opened the invite Tue · no reply', right: `<span class="fn pt semi">Nudge</span>` }),
  ], { head: 'Guests · 32 invited', cls: 'av-rows' })}
</div>
${dock(btn('Message guests', { icon: 'chat-circle-text' }) + btn('Copy invite link', { kind: 'plain', icon: 'link' }))}${hbar()}`);

/* ================= 39. Party invite (guest, web at 390, no app) ================= */
screen('party-guest', { group: 'night', name: 'Party invite (guest, phone browser, no app)', cls: 'plain' }, () => `
${sbar(true)}
<div class="main" style="padding-bottom:190px">
  ${ph('crew2', { w: 393, h: 260, cls: '', style: 'height:236px', top: true, scrim: true, inner: `<div style="position:absolute;top:58px;left:16px;z-index:2">${wordmark(22, 'mono-white')}</div><div class="ov" style="bottom:14px"><div class="row gap8">${av('Amani', 24)}<span class="sb" style="color:var(--on-photo-2)">Amani invites you</span></div><div class="t1" style="margin-top:4px">Amani's 30th</div><div class="sb" style="color:var(--on-photo-2)">Sat 13 Dec · 7pm till late</div></div>` })}
  <div class="pad col gap8" style="margin-top:12px">
    <div class="row gap8 sb"><span class="pt" style="font-size:18px">${I('map-pin')}</span><span class="grow">Kileleshwa, Nairobi <span class="mu">· ${I('lock-simple')} exact address once Amani accepts you</span></span></div>
    <div class="row gap8 sb">${avStack(['Wanjiru', 'Kamau', 'Dev', 'Imani'], 22, { ring: 'var(--surface)' })}<span class="grow t-2">18 going, including Wanjiru and Kamau</span></div>
    <div class="row gap8 sb"><span class="pt" style="font-size:18px">${I('gift')}</span><span class="grow">Chip-in KSh 1,000 for cake and drinks <span class="mu">· optional</span></span></div>
  </div>
  <div class="pad" style="margin-top:14px"><div class="hl" style="margin-bottom:8px">Are you coming?</div>
    <div class="n-rsvp"><div class="go on">${IB('check')}Going</div><div class="mb">${IB('question')}Maybe</div><div>${IB('x')}Can't go</div></div>
  </div>
  <div class="pad col gap8" style="margin-top:12px">
    <div class="n-field"><div class="cp">Any food needs? Only Amani sees this</div><div class="v">Vegetarian</div></div>
    <div class="n-field"><div class="cp">One song you want to hear</div><div class="v ph-t">Optional</div></div>
    <div class="row gap8"><div class="n-field grow"><div class="cp">First name</div><div class="v">Sami</div></div><div class="n-field" style="flex:1.3"><div class="cp">Phone, for one code</div><div class="v tnum">07•• ••• 214</div></div></div>
  </div>
</div>
<div class="dock on-surface" style="bottom:86px;padding-bottom:10px">${btn('Send RSVP')}<div class="note">No app, no account. The code shows you the address.</div></div>
<div class="safari"><div class="url">${I('lock-simple')}plansy.app/party/amani-30</div></div>${hbar()}`);

/* ================= 46. Forward a poster / submit an event ================= */
screen('submit-event', { group: 'night', name: 'Forwarded poster: check what we read' }, () => {
  const conf = (k, t) => tag(t, k);
  return `
${sbar()}${nav({ back: 'explore', close: true, title: 'Add an event', collapses: false })}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:56px"></div>
  <div class="pad row" style="gap:14px;align-items:flex-start">${ph('salsa', { w: 92, h: 120, cls: 'r-md', style: 'width:92px;height:120px' })}
    <div class="grow"><div class="t3">Here's what we read</div><div class="sb t-2" style="margin-top:4px">From the poster you forwarded on WhatsApp at 2:14pm. Fix anything wrong, then send it.</div><div class="fn mu" style="margin-top:6px">${I('instagram-logo')} Also found on the organiser's Instagram, 1 Dec</div></div></div>
  <div class="n-steps" style="margin-top:16px">
    <div class="done"><span class="d">${IB('check')}</span><b>Read</b>2:14pm</div>
    <div class="now"><span class="d"></span><b>You check</b>Now</div>
    <div><span class="d"></span><b>We check</b>Within 24h</div>
    <div><span class="d"></span><b>Live</b>On Explore</div>
  </div>
  ${grp([
    li({ title: 'Salsa Social Night', sub: 'Name · 98% sure', right: conf('ok', 'Sure') }),
    li({ title: 'Thu 11 Dec · 8pm – 1am', sub: 'When · 95% sure', right: conf('ok', 'Sure') }),
    li({ title: 'Mercato Verde, Kilimani', sub: `Where · matched to a Plansy place ${seal()}`, right: conf('ok', 'Sure') }),
    li({ title: 'KSh 500 · KSh 400 before 9pm', sub: 'Price · 72% sure, small print', right: conf('wn', 'Check') }),
    li({ title: '18+', sub: 'Age · 40% sure, not on the poster', right: conf('er', 'Not sure') }),
    li({ title: 'Salsa Kenya', sub: 'Organiser · from the Instagram handle', right: conf('ok', 'Sure') }),
  ], { head: 'Tap a line to edit', foot: 'Source: your forward plus the organiser\'s post. Our team checks every new organiser by hand.' })}
  ${grp([
    li({ title: "I'm the organiser", sub: 'Lets us show your poster. Otherwise we link to the source.', sw: false }),
  ])}
</div>
${dock(btn('Send for checking', { go: 'whatsapp' }), "We'll tell you on WhatsApp when it's live, or why not.")}${hbar()}`;
});

/* ================= 47. Report ================= */
screen('report', { group: 'night', name: 'Report a problem (place or Take)' }, () => `
${nBehind('saffron', '6:42')}
<div class="sheet grouped" style="top:64px">
  <div class="grab"></div>
  <div class="sheet-h"><div class="gb" data-go="place">${I('x')}</div><span class="ttl">Report a problem</span><span style="width:36px"></span></div>
  <div style="margin-top:10px">${grp([li({ img: 'saffron', title: `Saffron Yard ${seal()}`, sub: 'Westlands · listing from the venue (claimed)' })], { cls: 'img-rows' })}</div>
  <div class="seg" style="margin-top:14px"><div class="on">The place</div><div>A Take</div><div>A person</div></div>
  <div style="margin-top:4px">${grp([
    ['Closed for good', ''], ['Moved somewhere else', ''], ['Wrong hours', '', 1], ['Wrong prices', ''], ['Safety concern', 'Our team looks within 2 hours'], ['Something else', ''],
  ].map(([t, s, on]) => li({ title: t, sub: s, right: radio(on) })), { head: "What's wrong?" })}</div>
  <div style="margin-top:4px">${grp([
    li({ title: 'Fridays', sub: 'Now says 11pm · checked 9 days ago', value: `<span style="color:var(--text)">12pm – 1am</span>`, chev: true }),
    li({ plainIcon: 'camera-plus', title: 'Add a photo of the sign', sub: 'Optional · helps us fix it faster' }),
  ], { head: 'What are the right hours?' })}</div>
  ${dock(btn('Send report', { go: 'place' }), 'We reply in Activity. Most fixes take under 48 hours.')}
</div>${hbar()}`);

/* ================= 45. Privacy ================= */
screen('privacy', { group: 'night', name: 'Privacy and your data' }, () => `
${sbar()}${nav({ back: 'settings', title: 'Privacy' })}
<div class="main no-tabs" style="padding-bottom:40px">
  <div class="sb-space"></div>
  ${largeTitle('Privacy')}
  ${grp([
    li({ plainIcon: 'pencil-simple-line', title: 'Your Takes', sub: 'With your name and photo', value: 'Everyone', chev: true }),
    li({ plainIcon: 'map-pin', title: 'Your visits', sub: 'Places you went, not when', value: 'Friends', chev: true }),
    li({ plainIcon: 'users-three', title: 'Your plans', sub: 'Who picked what, in small plans', value: 'The crew', chev: true }),
    li({ plainIcon: 'navigation-arrow', title: 'Live location', sub: 'Plan nights only, until 2am', value: 'The crew', chev: true }),
  ], { head: 'Who sees what', foot: 'Budgets, allergies and private answers are never shown to anyone.' })}
  ${grp([
    li({ title: 'Location while using', sub: 'On since 28 Nov 2026 · C-LOC v1', sw: true }),
    li({ title: 'Live location on plan nights', sub: 'Asked each night · last 5 Dec · C-LIVE v1', sw: true }),
    li({ title: 'Contacts', sub: 'Off · you said no on 28 Nov · C-CON v1', sw: false }),
    li({ title: 'WhatsApp chats with Tilly', sub: 'On since 1 Dec · reply STOP to end · C-WAC v1', sw: true }),
    li({ title: 'WhatsApp reminders', sub: 'On since 1 Dec · C-WAR v1', sw: true }),
    li({ title: 'Microphone for voice notes', sub: 'On since 6 Dec · audio deleted on post · C-MIC v1', sw: true }),
    li({ title: 'Ideas from my activity', sub: 'On since 28 Nov · C-PER v1', sw: true }),
    li({ title: 'News and offers', sub: 'Off · never said yes · C-MKT v1', sw: false }),
  ], { head: 'Your consents', foot: 'Turning one off stops it now. We keep a record of each yes and no, with the date and the words you saw.' })}
  ${grp([
    li({ plainIcon: 'download-simple', title: 'Download my data', sub: 'A copy within 48 hours · none asked yet', chev: true }),
    li({ plainIcon: 'pencil-simple', title: 'Correct my data', chev: true }),
    li({ plainIcon: 'trash', title: 'Delete my account', sub: 'All gone within 14 days. Takes can stay as "former user" if you choose.', cls: 'danger', chev: true }),
  ], { head: 'Your data', foot: "Kenya Data Protection Act 2019. Questions: privacy@plansy.app. You can also complain to the ODPC." })}
</div>${hbar()}`);

/* ================= Notification settings ================= */
screen('notif-settings', { group: 'night', name: 'Notification settings (caps and quiet hours)' }, () => `
${sbar()}${nav({ back: 'settings', title: 'Notifications' })}
<div class="main no-tabs" style="padding-bottom:40px">
  <div class="sb-space"></div>
  ${largeTitle('Notifications')}
  <div class="n-card" style="margin-top:14px">
    <div class="row between"><span class="hl">Ideas and alerts this week</span><span class="hl tnum">2 of 5</span></div>
    <div class="n-week" style="margin-top:10px"><span class="on"></span><span class="on"></span><span></span><span></span><span></span></div>
    <div class="fn mu" style="margin-top:8px">Up to 1 a day, 5 a week, never more. Plan updates don't count. Next idea: today around 5pm.</div>
  </div>
  ${grp([
    li({ title: 'Ideas for tonight', sub: 'Up to 1 a day, 5 a week', sw: true }),
    li({ title: 'New places near you', sub: 'Shares the same limit', sw: false }),
    li({ title: 'Events you might like', sub: 'Shares the same limit', sw: true }),
    li({ title: 'Deals and offers', sub: 'Needs your yes to news and offers first', sw: false }),
  ], { head: 'Ideas and alerts' })}
  ${grp([
    li({ title: 'Quiet hours', sub: 'Every day · nothing sounds', value: '11pm – 8am', sw: true }),
  ], { head: 'Quiet hours', foot: 'On a plan night, the home safe check still comes.' })}
  ${grp([
    li({ title: 'Plan updates', sub: 'Up to 3 a day · no limit on the night', sw: true }),
    li({ title: 'Bookings', sub: 'Confirmed, changed or cancelled', sw: true }),
    li({ title: 'Home safe check', sub: 'Plan nights only', sw: true }),
  ], { head: 'Your plans' })}
  ${grp([
    li({ title: 'Invites', sub: 'Plans and parties you are asked to', sw: true }),
    li({ title: "Friends' Takes and visits", sub: 'One summary a day, 7pm', sw: true }),
  ], { head: 'Friends' })}
  ${grp([
    li({ title: 'App notifications', sw: true }),
    li({ title: 'WhatsApp, for plans and bookings', sub: 'To 07•• ••• 391 · since 1 Dec', sw: true }),
  ], { head: 'Where they arrive', foot: 'Deals need a separate yes to marketing. At most 2 a week, reply STOP to end.' })}
</div>${hbar()}`);

/* ================= F-12. Tilly on WhatsApp (1:1 chat with the Plansy number) ================= */
screen('whatsapp', { group: 'night', name: 'Tilly on WhatsApp (1:1 chat)', cls: 'plain' }, () => `
<div class="wa"><div class="wa-bg"></div>
${nbar('6:12')}
<div class="wa-head"><span class="bk">${I('caret-left')}</span>${appIcon(36)}<div class="grow"><div class="nm">Plansy ${IF('seal-check')}</div><div class="sub">Official business account</div></div><span class="ic">${I('video-camera')}</span><span class="ic">${I('phone')}</span></div>
<div class="wa-body">
  <div class="wa-day">Mon 1 Dec</div>
  <div class="wa-sys">${I('lock-simple')} Planning chat on since 1 Dec · reply STOP to end</div>
  <div class="wa-m in"><span class="who">Tilly · Plansy's assistant (AI)</span>Hi Amani. What shall we do?<span class="t">6:02pm</span></div>
  <div class="wa-btns"><div>${I('plus-circle')}Start a plan</div><div>${I('calendar-dots')}What's on this weekend</div><div>${I('list-bullets')}My plans</div></div>
  <div class="wa-m out">dinner friday 8pm, 5 of us, westlands<span class="t">6:03pm${IB('checks')}</span></div>
  <div class="wa-m in"><div class="wa-card">${ph('saffron', { w: 300, h: 120, cls: '', style: 'height:64px' })}<div class="tx"><b>Friday dinner · Amani's crew</b><span>plansy.app/p/fri-dinner</span></div></div>Here's your plan link. Forward it to your group. Friends tap once to pick, no app needed. Picks close <b>Fri 6pm</b>.<span class="t">6:03pm</span></div>
  <div class="wa-btns two"><div>Forward to group</div><div>Open plan</div></div>
  <div class="wa-day">Today</div>
  <div class="wa-m in"><b>Reminder:</b> Friday dinner at Saffron Yard, 8:00pm. Table for 5, booking <b>PLN-48K2</b>. Leave by 7:35pm.<span class="t">6:12pm</span></div>
  <div class="wa-btns two"><div>${I('navigation-arrow')}Directions</div><div>${I('clock')}Running late</div></div>
</div>
<div class="wa-in-bar">${I('plus')}<div class="f">Message</div>${I('camera')}${I('microphone')}</div>
</div>${hbar()}`);
