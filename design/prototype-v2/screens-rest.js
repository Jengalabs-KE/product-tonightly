/* Plansy prototype v2, step 4: onboarding cut to three screens, a first-run home, Ask, Tilly, Take,
   Seen, profile and settings. iOS 26 frames. Content is made up. */

const keypad = () => `<div class="kbd num">${[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', '⌫']].map(r => `<div class="kr">${r.map(k => `<span class="k" style="${k ? '' : 'background:none;box-shadow:none'}">${k}</span>`).join('')}</div>`).join('')}</div>`;

/* ---------- onboarding: welcome, phone, code ---------- */
screen('welcome', { group: 'rest', name: 'Welcome (onboarding 1 of 3)', cls: 'plain', audit: [11, 23] }, () => `
${ph('crew2', { w: 393, h: 560, cls: '', style: 'position:absolute;inset:0 0 auto 0;height:540px', top: true, scrim: true })}
${sbar(true)}
<div style="position:absolute;top:64px;left:0;right:0;display:flex;justify-content:center;z-index:5">${wordmark(30, 'mono-white')}</div>
<div style="position:absolute;left:0;right:0;bottom:0;top:500px;background:var(--surface);border-radius:var(--radius-xl) var(--radius-xl) 0 0;padding:28px 24px 0;z-index:4">
  <div class="dsp">Everyone's in.</div>
  <div class="bd t-2" style="margin-top:8px">Make plans with your people. Pitch a spot, vote together, and Tilly books it.</div>
  <div class="col" style="gap:4px;margin-top:22px">${btn('Continue with phone number', { go: 'phone' })}${btn('Just look around first', { kind: 'plain', go: 'tonight-new' })}</div>
  <div class="fn mu center" style="margin-top:6px">Apple and Google sign-in are under "More ways" on the next screen.</div>
</div>${hbar()}`);

screen('phone', { group: 'rest', name: 'Phone number (onboarding 2 of 3)', cls: 'plain', audit: [11] }, () => `
${sbar()}${nav({ back: 'welcome', collapses: false })}
<div class="main" style="padding-bottom:0">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="pad"><div class="t1">Your number</div><div class="sb t-2" style="margin-top:4px">We'll text you a code. Your friends find you by it, if you let them.</div>
  <div class="row" style="gap:8px;margin-top:22px"><div class="field soft-row" style="width:96px;justify-content:center">+254 ${I('caret-down')}</div><div class="field soft-row grow">700 123 45<span class="caret"></span></div></div>
  <div style="margin-top:16px">${btn('Send code', { go: 'code' })}</div>
  <div class="center" style="margin-top:2px">${btn('More ways to sign in', { kind: 'plain', full: false })}</div></div>
</div>${keypad()}${hbar()}`);

screen('code', { group: 'rest', name: 'Code (onboarding 3 of 3, then straight to home)', cls: 'plain', audit: [11] }, () => `
${sbar()}${nav({ back: 'phone', collapses: false })}
<div class="main" style="padding-bottom:0">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="pad"><div class="t1">Enter the code</div><div class="sb t-2" style="margin-top:4px">Sent to +254 700 123 456. <span class="pt semi" data-go="phone">Change</span></div>
  <div class="code" style="margin-top:26px">${['4', '8', '2', '1', '', ''].map((d, i) => `<span class="soft-row ${i === 4 ? 'cur' : ''}">${d}</span>`).join('')}</div>
  <div class="fn mu center" style="margin-top:16px">Opens Plansy as soon as the 6th digit is in. Resend in 0:24.</div></div>
</div>${keypad()}${hbar()}`);

/* ---------- first-run home: no plan yet; diet asked in context, dismissible ---------- */
screen('tonight-new', { group: 'rest', name: 'Tonight, first run (no plan yet)', audit: [1, 11] }, () => `
${sbar()}${nav({ title: homeTitle(), right: meBtn() })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle(homeTitle(), `<div class="subt">${I('navigation-arrow')}<b>Westlands</b>${I('caret-down')}</div>`)}
  <div class="pad" style="margin-top:12px"><div class="search" data-go="ask">${I('magnifying-glass')}Ask Plansy<span class="mic">${I('microphone')}</span></div></div>
  <div class="pad" style="margin-top:20px">${ph('crew3', { w: 361, h: 380, cls: 'r-xl', style: 'height:360px', scrim: true, inner: `<div class="ov" style="bottom:16px"><div class="t1">Nothing planned. Yet.</div><div class="sb" style="color:var(--on-photo-2);margin-top:2px">Pick a time, share one link, and your crew taps in.</div><button class="btn full" data-go="new-plan" style="margin-top:16px">Start a plan</button></div>` })}</div>
  <div style="margin-top:16px">${grp([`<div class="li" style="padding:14px 16px">${tillyAv(36)}<div class="grow"><div class="hl">What do you never eat?</div><div class="fn mu">So Tilly never suggests the wrong place. Only you see it.</div></div><span class="sb pt semi">Add</span><span class="mu" style="font-size:18px;margin-left:6px">${I('x')}</span></div>`])}</div>
  ${shelfHead('Tonight near you', 'See all', 'explore')}
  <div class="hs">${[{ p: 'sundowner', name: 'Afro House Sundowner', meta: 'Lantern House · till 11pm', tagHtml: tag('Live', 'live'), sub: `<div class="fn t-2">KSh 1,500 · 9 min · 18+</div>${freshLine('Mookh', '2h ago', { icon: 'ticket' })}` }, { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Mercato Verde · Free', sub: `<div class="fn t-2">Free · Achieng going</div>${freshLine('The venue', 'today', { icon: 'seal-check' })}` }, { p: null, name: 'Nyama Corner', meta: 'New · Kilimani · 10 min', sub: `<div class="fn t-2">${vLabel('unconfirmed')} · hours unknown</div>${freshLine('Instagram', '5h ago', { icon: 'instagram-logo' })}` }, { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · 12 min', sub: `<div class="fn t-2">${srcRating('4.7', 'Plansy')} · KSh 2k · 18+</div>${freshLine('Hours by venue', '3d ago', { icon: 'seal-check' })}` }].map(c => pcard({ ...c, w: 156 })).join('')}</div>
</div>${tabbar('home')}${hbar()}`);

/* ---------- Ask results (docs/product/17: Verified / Found / Unconfirmed, still searching, follow-ups) ---------- */
screen('ask', { group: 'rest', name: 'Ask results (Tilly answers)', audit: [5, 9] }, () => {
  const acts = `<div class="row" style="gap:8px;margin-top:10px">${btn('Plan this', { kind: 'tinted sm', full: false, icon: 'users-three', go: 'new-plan' })}${btn('Book', { kind: 'tinted sm', full: false, icon: 'calendar-check', go: 'booking' })}<span class="grow"></span>${gb('bookmark-simple')}${gb('navigation-arrow')}</div>`;
  const row = (img, n, m, lab, r, fr, extra = '') => `<div class="li" data-go="place" style="align-items:flex-start;padding:11px 16px">${ph(img, { w: 56, h: 56, cls: 'r-md', style: 'width:56px;height:56px' })}<div class="grow"><div class="row between"><span class="hl ell">${n}</span>${vLabel(lab)}</div><div class="fn mu ell">${m}</div><div class="fn t-2 ell">${r}</div>${freshLine(fr)}${extra}</div></div>`;
  return `
${sbar()}<div class="sbar-bg"></div>
<div class="nav collapses" style="gap:8px">${gb('caret-left', 'tonight')}<div class="search filled grow" style="height:44px">${I('magnifying-glass')}<span class="ell">Rooftop for 6 on Friday, halal, under 2k</span></div></div>
<div class="main no-tabs" style="padding-bottom:40px">
  <div class="sb-space"></div><div style="height:58px"></div>
  <div class="pad tilly-line">${tillyAv(28)}<div><div class="hl" style="padding-top:3px">My pick is Lantern House: halal grill, about KSh 1,800 a head, and room for 6 on Friday.</div><div class="fn mu" style="margin-top:6px"><span class="pt semi">How I searched</span> · 4 found · 2 left out</div></div></div>
  <div class="pad" style="margin-top:14px">
    ${ph('lantern', { w: 361, h: 200, cls: 'r-lg', style: 'height:190px', inner: `<div class="tl">${tag(`${IF('seal-check')} Verified`, 'glass')}</div><div class="tr">${tag('Fits all 6', 'glass')}</div>` })}
    <div class="row between" style="margin-top:10px"><span class="t3">Lantern House ${seal()}</span><span class="fn mu">9 min</span></div>
    <div class="fn mu"><span class="ok semi">Open Fri till midnight</span> · Rooftop grill · KSh 1,800 · halal</div>
    <div class="fn t-2" style="margin-top:2px">${srcRating('4.6', 'Plansy', '58 Takes')} · ${srcRating('4.5', 'Google', '1.2k')} · Wanjiru went</div>
    <div style="margin-top:2px">${freshLine('Hours and halal confirmed by the venue', '2h ago', { icon: 'seal-check' })}</div>
    ${acts}
  </div>
  <div style="margin-top:16px">${grp([
    row('skyline', 'Skyline Terrace', 'Grill and shisha · Westlands · KSh 1,600', 'verified', `${srcRating('4.3', 'Google', '640')} · room for 8 · 18+`, 'From the venue · checked yesterday'),
    row('kanzi', 'Kanzi Rooftop', 'Cocktails · Kilimani · KSh 2,000 · halal menu', 'found', `${srcRating('4.7', 'Plansy', '41')} · Friday hours not confirmed`, 'Instagram post · Tue 2 Dec', ),
    row(null, 'The Sky Deck', 'Rooftop · Upper Hill · about KSh 1,500', 'unconfirmed', 'New, not checked yet · check before you go', 'Found on a blog · 3 weeks ago'),
    `<div class="li" style="padding:12px 16px"><span class="sp-dot"></span><div class="grow"><div class="sb t-2">Still searching the web…</div><div class="fn mu">Ticket sites and venue pages · a few seconds</div></div></div>`,
  ], { cls: 'img-rows', head: 'Also fits', foot: "Left out 2 places that don't serve halal. Found and Unconfirmed results come from outside sources: check the link before you go." })}</div>
  <div class="grp-h" style="margin-top:22px">Ask more</div>
  <div class="chips">${['Cheaper options', 'Closer to Kilimani', 'With live music', 'Saturday instead'].map(t => `<span class="chip">${t}</span>`).join('')}</div>
  <div class="center" style="margin-top:18px"><span class="fn mu">${I('flag')} <span class="pt semi">Wrong or missing?</span> Tell us and we'll check it.</span></div>
</div>${hbar()}`;
});

/* ---------- Tilly chat (iMessage-like) ---------- */
screen('tilly', { group: 'rest', name: 'Tilly chat', cls: 'plain', audit: [16] }, () => `
${sbar()}
<div class="nav" style="height:72px">${gb('caret-left', 'tonight')}<span class="sp"></span><div class="col" style="align-items:center;gap:3px;position:absolute;left:0;right:0;pointer-events:none">${tillyAv(38)}<span class="cp semi">Tilly ${I('caret-right')}</span></div><span class="sp"></span>${gb('dots-three')}</div>
<div class="main col" style="gap:8px;padding:136px 16px 150px">
  <div class="cp mu center" style="margin-bottom:6px">Today 6:31pm</div>
  <div class="bub-out">Something fun on Saturday with my sister. She's vegan, nothing too loud, Kilimani-ish</div>
  <div class="bub-in">Two good fits, both with proper vegan menus and quiet enough to talk:</div>
  <div style="align-self:flex-start;width:78%;border-radius:20px;overflow:hidden;background:var(--fill)" data-go="place">${ph('bean', { w: 300, h: 150, cls: "", style: "height:104px" })}<div style="padding:8px 14px 10px"><div class="hl">Bean & Bloom</div><div class="fn mu">Vegan brunch · Kilimani · KSh 1,200</div><div class="fn t-2">${srcRating('4.4', 'Google', '310')} · quiet before noon</div>${freshLine('Menu from the venue', '2d ago')}</div></div>
  <div style="align-self:flex-start;width:78%;border-radius:20px;overflow:hidden;background:var(--fill)" data-go="place">${ph('jazz', { w: 300, h: 150, cls: "", style: "height:104px" })}<div style="padding:8px 14px 10px"><div class="hl">Jazz on the Terrace</div><div class="fn mu">Mercato Verde · 7:30pm · free entry</div><div class="fn t-2">${vLabel('verified')} · vegan menu</div>${freshLine('The venue', 'today')}</div></div>
  <div class="bub-out">The jazz one. Can you save us seats?</div>
  <div class="bub-in">It's free entry, no booking. I can ask them on WhatsApp to hold a table for 2 at 7:30pm. Want me to?</div>
</div>
<div style="position:absolute;left:0;right:0;bottom:0;padding:8px 12px 34px;z-index:20;background:var(--bg);box-shadow:0 -.5px 0 var(--hair)" class="col gap8">
  <div class="chips" style="padding:0">${['Yes, ask them', 'What about parking?', 'Plan it with her'].map(t => `<span class="chip">${t}</span>`).join('')}</div>
  <div class="row gap8">${gb('plus')}<div class="search grow" style="height:40px;background:var(--surface);box-shadow:inset 0 0 0 .5px var(--hair)">Message Tilly<span class="mic">${I('microphone')}</span></div></div>
</div>${hbar()}`);

/* ---------- Take ---------- */
screen('take', { group: 'rest', name: 'Write a Take (sheet)', audit: [18] }, () => `
${sheetBehind('saffron')}
<div class="sheet grouped" style="top:64px">
  <div class="grab"></div><div class="sheet-h"><div class="gb" data-go="square-up">${I('x')}</div><span class="ttl">Your take</span><span style="width:36px"></span></div>
  <div class="pad row" style="gap:12px;margin-top:12px">${ph('saffron', { w: 52, h: 52, cls: 'r-md', style: 'width:52px;height:52px' })}<div><div class="hl">How was Saffron Yard?</div><div class="fn mu">Last night with Amani's crew · ${seal()} Verified visit</div></div></div>
  <div class="row" style="justify-content:center;gap:8px;margin-top:22px;font-size:40px;color:var(--primary)">${[1, 2, 3, 4, 5].map(i => i <= 4 ? IF('star') : `<span style="color:var(--fill-2)">${IF('star')}</span>`).join('')}</div>
  <div class="hl center" style="margin-top:4px">Really good</div>
  <div style="margin-top:18px">${grp([['Food', 5], ['Service', 3], ['Vibe', 5], ['Value', 4]].map(([k, n]) => `<div class="li"><span class="grow ttl">${k}</span><span class="row" style="gap:4px;color:var(--primary);font-size:18px">${[1, 2, 3, 4, 5].map(i => i <= n ? IF('star') : `<span style="color:var(--fill-2)">${IF('star')}</span>`).join('')}</span></div>`))}</div>
  <div style="margin-top:20px">${grp([`<div style="padding:14px 16px"><div class="row gap12">${gb('play', '', { fill: true })}<div class="wave grow">${[8, 14, 22, 18, 26, 12, 20, 28, 16, 24, 10, 18, 26, 22, 14, 20, 12, 8, 16, 22, 10, 14].map((h, i) => `<span class="${i < 9 ? 'p' : ''}" style="height:${h}px"></span>`).join('')}</div><span class="fn mu tnum">0:24</span></div>
    <div class="bd" style="margin-top:12px">"The lamb chops were unreal. Service was slow at first, but the live band made the night."</div>
    <div class="fn at" style="margin-top:8px">${IF('sparkle')} Tilly tidied your voice note. Edit anything.</div></div>`])}</div>
  ${dock(btn('Post take', { go: 'seen' }))}
</div>${hbar()}`);

/* ---------- Seen (under Me): mixed posts, verified visit badges ---------- */
screen('seen', { group: 'rest', name: 'Seen (friends\' visits, under Me)', audit: [5, 10] }, () => {
  const thumb = k => ph(k, { w: 44, h: 44, cls: 'thumb r-md', style: 'width:44px;height:44px' });
  return `
${sbar()}${nav({ back: 'me', title: 'Seen', right: gb('user-plus') })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Seen')}
  <div style="margin-top:12px"><div class="seg"><div class="on">Friends</div><div>For you</div><div>Nearby</div></div></div>
  <div class="pad" style="margin-top:18px">
    <div class="row gap12">${av('Wanjiru', 40)}<div class="grow"><div class="hl ell">Wanjiru <span class="mu" style="font-weight:400">at Lantern House</span></div><div class="fn mu row gap6" style="margin-top:2px">${factBadge('Booked with Plansy', { icon: 'seal-check', k: 'ok sm' })}<span class="ell">2h · Trusted Taster · with 3</span></div></div></div>
    ${ph('lantern', { w: 361, h: 260, cls: 'r-lg', style: 'height:230px;margin-top:12px', inner: `<div class="tr">${tag('1 of 3', 'glass')}</div>` })}
    <div class="row gap4" style="margin-top:10px">${starRow(4.5, 16)}<span class="fn mu" style="margin-left:6px">Drinks 5 · Vibe 5 · Value 4</span></div>
    <div class="sb" style="margin-top:6px">Best sunset in Westlands, hands down. Get the lamb skewers and go before 6 for a rail seat.</div>
    <div class="tk-chips" style="margin-top:8px"><span>Sunset views</span><span>Lamb skewers</span><span>Good for groups</span></div>
    <div class="fn mu" style="margin-top:8px">Rooftop grill · KSh 1,800 · ${srcRating('4.6', 'Plansy', '58')} · 9 min</div>
    <div class="row" style="gap:20px;margin-top:10px;color:var(--text-2)"><span class="sb">${I('fork-knife')} Yummy 12</span><span class="sb">${I('thumbs-up')} Helpful 4</span><span class="sb pt">${I('bookmark-simple')} Want to go</span></div>
  </div>
  <div style="margin-top:22px">${grp([
    li({ avatar: 'Brian', title: '<b class="semi">Brian</b> went to Kiko\'s Kitchen', sub: `Last night · with Kamau and Otieno · ${vLabel('verified').replace('Verified', 'Visited')}`, right: thumb('kiko') }),
    li({ avatar: 'Achieng', title: '<b class="semi">Achieng</b> saved Mercato Verde to <b class="semi">Date night</b>', sub: '"Ask for the garden table." · Sat', right: thumb('mercato') }),
    li({ avatar: 'Kamau', title: '<b class="semi">Kamau</b> is going to Salsa Social', sub: 'Thu 8pm · tickets on Mookh · Nia going too', right: thumb('salsa') }),
    li({ avatar: 'Zara', title: '<b class="semi">Zara</b> was first to review The Copper Pot', sub: `Fri · ${starRow(4, 11)} · <span class="ok">${IF('seal-check')} Verified receipt</span>`, right: thumb('copper') }),
    li({ avatar: 'Dev', title: '<b class="semi">Dev</b> earned the <b class="semi">Night owl</b> Stamp', sub: 'Thu · 6 late plans this month', right: `<span class="stamp ink" style="width:40px;height:40px;font-size:17px">${IF('moon-stars')}</span>` }),
    li({ avatar: 'Halima', title: '<b class="semi">Halima</b> made a list: <b class="semi">Quiet dinners</b>', sub: 'Wed · 7 places · 3 followers', right: thumb('saffronRoom') }),
  ], { cls: 'av-rows' })}</div>
</div>${tabbar('me')}${hbar()}`;
});

/* ---------- Profile (Stamps one tap away) ---------- */
screen('profile', { group: 'rest', name: 'Profile and Stamps', audit: [17] }, () => `
${sbar()}${nav({ back: 'me', title: 'Amani K.', right: gb('export') })}
<div class="main">
  <div class="sb-space"></div><div style="height:44px"></div>
  <div class="col center" style="align-items:center">${av('Amani', 84)}<div class="t1" style="margin-top:10px">Amani K.</div><div class="fn mu">Westlands · joined Nov 2026 · loves Indian and rooftops</div>
    ${factBadges([factBadge('Trusted Taster', { icon: 'seal-check', k: 'pri sm' }), factBadge('Local: Westlands', { icon: 'map-pin', k: 'sm' }), factBadge('First to review ×3', { icon: 'flag', k: 'sm' })], 'margin-top:8px;justify-content:center')}
  </div>
  <div class="statbar pad" style="margin-top:16px">${[['48', 'Takes'], ['212', 'Followers'], ['180', 'Following'], ['14', 'Plans']].map(([n, l]) => `<div><div class="t3">${n}</div><div class="cp mu">${l}</div></div>`).join('')}</div>
  <div class="row pad" style="gap:8px;margin-top:14px">${btn('Edit profile', { kind: 'tinted sm', style: 'flex:1' })}${btn('Share profile', { kind: 'tinted sm', style: 'flex:1' })}</div>
  ${shelfHead('Stamps', '6 of 24')}
  <div class="hs" style="gap:16px">${[['prim', 'pencil-simple-line', 'First Take', 'Done'], ['prim', 'buildings', 'Westlands', 'Today'], ['ink', 'crown-simple', 'Captain', 'Done'], ['out', 'moon-stars', 'Night owl', '4 of 6'], ['lock', 'sun-horizon', 'Early bird', '0 of 3'], ['lock', 'map-trifold', 'Kilimani', '2 of 5']].map(([k, ic, t, st]) => `<div class="col" style="align-items:center;gap:4px;flex:none;width:64px"><div class="stamp ${k}">${IF(ic)}</div><span class="cp semi center ell" style="max-width:64px">${t}</span><span class="cp mu">${st}</span></div>`).join('')}</div>
  ${pageTabs([['Takes', 48], ['Spots', 31], ['Lists', 3], ['About']], 0, 'margin-top:20px')}
  <div style="margin-top:12px">${grp([['saffron', 'Saffron Yard', 'Last night', 5, 'Booked with Plansy', '12 Yummy · 4 Helpful'], ['bean', 'Bean & Bloom', '3 days ago', 4, 'Visited', '5 Yummy · 2 Helpful'], ['lantern', 'Lantern House', '2 weeks ago', 4.5, 'Verified receipt', '21 Yummy · 9 Helpful']].map(([p, n, t, r, v, re]) => li({ img: p, title: n, sub: `${starRow(r, 11)} · ${t} · <span class="ok">${IF('seal-check')} ${v}</span><br>${re}` })), { cls: 'img-rows' })}</div>
</div>${tabbar('me')}${hbar()}`);

/* ---------- Settings as grouped lists ---------- */
screen('settings', { group: 'rest', name: 'Settings and privacy', audit: [18] }, () => `
${sbar()}${nav({ back: 'me', title: 'Settings' })}
<div class="main no-tabs" style="padding-bottom:40px">
  <div class="sb-space"></div>
  ${largeTitle('Settings')}
  ${grp([
    li({ title: 'Who sees my visits', value: 'Friends', chev: true, go: 'privacy' }),
    li({ title: 'Show me in friend suggestions', sw: true }),
    li({ title: 'Private profile', sw: false }),
  ], { head: 'Privacy', foot: 'In small plans, everyone sees who picked what. Allergies and budgets are never shown.' })}
  ${grp([
    li({ icon: 'navigation-arrow', iconBg: 'var(--primary)', title: 'Location', value: 'While using', chev: true }),
    li({ icon: 'address-book', iconBg: 'var(--success)', title: 'Contacts', value: 'Not allowed', chev: true }),
    li({ icon: 'bell', iconBg: 'var(--error)', title: 'Notifications', value: 'On', chev: true, go: 'notif-settings' }),
  ], { head: 'Permissions', cls: 'ico-rows', foot: 'Each is asked the first time you need it, never before.' })}
  ${grp([
    li({ title: 'Diet and allergies', value: 'Halal · peanuts', chev: true }),
    li({ title: 'Low-data mode', sw: false }),
  ], { head: 'Food and data' })}
  ${grp([
    li({ title: 'Download my data', chev: true, go: 'privacy' }),
    li({ title: 'Withdraw a consent', chev: true, go: 'privacy' }),
    li({ title: 'Delete my account', cls: 'danger' }),
  ], { head: 'Your data', foot: "We follow Kenya's Data Protection Act 2019. You can say no, change your mind, get a copy or delete it at any time." })}
</div>${hbar()}`);
