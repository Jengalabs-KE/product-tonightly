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
  <div class="hs">${[{ p: 'sundowner', name: 'Afro House Sundowner', meta: 'Lantern House · till 11pm', tagHtml: tag('Live', 'live') }, { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Mercato Verde · Free' }, { p: null, name: 'Nyama Corner', meta: 'New · Kilimani · 10 min' }, { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · 12 min' }].map(c => pcard({ ...c, w: 156 })).join('')}</div>
</div>${tabbar('home')}${hbar()}`);

/* ---------- Ask results ---------- */
screen('ask', { group: 'rest', name: 'Ask results (Tilly answers)', audit: [5, 9] }, () => `
${sbar()}
<div class="nav" style="gap:8px">${gb('caret-left', 'tonight')}<div class="search filled grow" style="height:44px">${I('magnifying-glass')}<span class="ell">Rooftop for 6 on Friday, halal, under 2k</span></div></div>
<div class="main no-tabs" style="padding-bottom:40px">
  <div class="sb-space"></div><div style="height:60px"></div>
  <div class="pad tilly-line">${tillyAv(28)}<div><div class="hl" style="padding-top:3px">My pick is Lantern House: halal grill, about KSh 1,800 a head, and room for 6 on Friday.</div><div class="fn pt semi" style="margin-top:6px">How I searched</div></div></div>
  <div class="pad" style="margin-top:18px">${pcard({ p: 'lantern', name: 'Lantern House', meta: 'Rooftop grill · Westlands · Fits all 6 · Wanjiru loved it', w: 361, ratio: 2 / 3 })}</div>
  <div style="margin-top:16px">${grp([
    li({ img: 'kanzi', title: 'Kanzi Rooftop', sub: 'Cocktails · KSh 2,000', go: 'place', right: tag('Unconfirmed', 'wn') }),
    li({ img: 'skyline', title: 'Skyline Terrace', sub: 'Grill · Westlands · KSh 1,600 · halal certified', go: 'place' }),
  ], { cls: 'img-rows', foot: "Left out 2 places that don't serve halal. Kanzi's Friday hours come from their Instagram; check before you go." })}</div>
</div>${hbar()}`);

/* ---------- Tilly chat (iMessage-like) ---------- */
screen('tilly', { group: 'rest', name: 'Tilly chat', cls: 'plain', audit: [16] }, () => `
${sbar()}
<div class="nav" style="height:72px">${gb('caret-left', 'tonight')}<span class="sp"></span><div class="col" style="align-items:center;gap:3px;position:absolute;left:0;right:0;pointer-events:none">${tillyAv(38)}<span class="cp semi">Tilly ${I('caret-right')}</span></div><span class="sp"></span>${gb('dots-three')}</div>
<div class="main col" style="gap:8px;padding:136px 16px 150px">
  <div class="cp mu center" style="margin-bottom:6px">Today 6:31pm</div>
  <div class="bub-out">Something fun on Saturday with my sister. She's vegan, nothing too loud, Kilimani-ish</div>
  <div class="bub-in">Two good fits, both with proper vegan menus and quiet enough to talk:</div>
  <div style="align-self:flex-start;width:78%;border-radius:20px;overflow:hidden;background:var(--fill)" data-go="place">${ph('bean', { w: 300, h: 150, cls: "", style: "height:104px" })}<div style="padding:8px 14px 10px"><div class="hl">Bean & Bloom</div><div class="fn mu">Vegan brunch · Kilimani · KSh 1,200</div></div></div>
  <div style="align-self:flex-start;width:78%;border-radius:20px;overflow:hidden;background:var(--fill)" data-go="place">${ph('jazz', { w: 300, h: 150, cls: "", style: "height:104px" })}<div style="padding:8px 14px 10px"><div class="hl">Jazz on the Terrace</div><div class="fn mu">Mercato Verde · 7:30pm · free entry</div></div></div>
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

/* ---------- Seen (under Me) ---------- */
screen('seen', { group: 'rest', name: 'Seen (friends\' visits, under Me)', audit: [5, 10] }, () => `
${sbar()}${nav({ back: 'me', title: 'Seen', right: gb('user-plus') })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Seen')}
  <div style="margin-top:12px"><div class="seg"><div class="on">Friends</div><div>For you</div><div>Nearby</div></div></div>
  <div class="pad" style="margin-top:18px">
    <div class="row gap12">${av('Wanjiru', 40)}<div class="grow"><div class="hl">Wanjiru</div><div class="fn mu">Lantern House · 2h · with 3 friends</div></div><span class="fn mu">${seal()} Visit</span></div>
    ${ph('lantern', { w: 361, h: 300, cls: 'r-lg', style: 'height:280px;margin-top:12px' })}
    <div class="row gap4" style="margin-top:12px;color:var(--primary);font-size:16px">${[1, 2, 3, 4].map(() => IF('star')).join('')}${IF('star-half')}<span class="fn mu" style="margin-left:6px">Drinks 5 · Vibe 5 · Value 4</span></div>
    <div class="bd" style="margin-top:6px">Best sunset in Westlands, hands down. Get the lamb skewers and go before 6 for a rail seat.</div>
    <div class="row" style="gap:22px;margin-top:12px;color:var(--text-2)" class="sb"><span class="sb">${I('fork-knife')} Yummy 12</span><span class="sb">${I('thumbs-up')} Helpful 4</span><span class="sb pt">${I('bookmark-simple')} Want to go</span></div>
  </div>
  <div style="margin-top:22px">${grp([li({ avatar: 'Brian', title: '<b class="semi">Brian</b> went to Kiko\'s Kitchen', sub: 'Last night · with Kamau and Otieno', right: ph('kiko', { w: 44, h: 44, cls: 'thumb r-md', style: 'width:44px;height:44px' }) })], { cls: 'av-rows' })}</div>
</div>${tabbar('me')}${hbar()}`);

/* ---------- Profile (Stamps one tap away) ---------- */
screen('profile', { group: 'rest', name: 'Profile and Stamps', audit: [17] }, () => `
${sbar()}${nav({ back: 'me', title: 'Amani K.', right: gb('export') })}
<div class="main">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="col center" style="align-items:center">${av('Amani', 96)}<div class="t1" style="margin-top:12px">Amani K.</div><div class="fn mu">Westlands · joined Nov 2026</div>
    <div class="row" style="gap:36px;margin-top:16px">${[['48', 'Takes'], ['212', 'Friends'], ['14', 'Plans']].map(([n, l]) => `<div><div class="t2 tnum">${n}</div><div class="fn mu">${l}</div></div>`).join('')}</div></div>
  ${shelfHead('Stamps', '6 of 24')}
  <div class="hs" style="gap:18px">${[['prim', 'pencil-simple-line', 'First take'], ['out', 'buildings', 'Nairobi'], ['ink', 'crown-simple', 'Crew captain'], ['out', 'moon-stars', 'Night owl'], ['lock', 'sun-horizon', 'Early bird']].map(([k, ic, t]) => `<div class="col" style="align-items:center;gap:6px;flex:none;width:64px"><div class="stamp ${k}">${IF(ic)}</div><span class="cp semi center">${t}</span></div>`).join('')}</div>
  <div style="margin-top:24px"><div class="seg"><div class="on">Takes</div><div>Spots</div></div></div>
  <div style="margin-top:12px">${grp([['saffron', 'Saffron Yard', 'Last night', 5], ['bean', 'Bean & Bloom', '3 days ago', 4]].map(([p, n, t, r]) => li({ img: p, title: n, sub: t, right: `<span style="color:var(--primary);font-size:13px">${[1, 2, 3, 4, 5].map(i => i <= r ? IF('star') : `<span style="color:var(--fill-2)">${IF('star')}</span>`).join('')}</span>` })), { cls: 'img-rows' })}</div>
</div>${tabbar('me')}${hbar()}`);

/* ---------- Settings as grouped lists ---------- */
screen('settings', { group: 'rest', name: 'Settings and privacy', audit: [18] }, () => `
${sbar()}${nav({ back: 'me', title: 'Settings' })}
<div class="main no-tabs" style="padding-bottom:40px">
  <div class="sb-space"></div>
  ${largeTitle('Settings')}
  ${grp([
    li({ title: 'Who sees my visits', value: 'Friends', chev: true }),
    li({ title: 'Show me in friend suggestions', sw: true }),
    li({ title: 'Private profile', sw: false }),
  ], { head: 'Privacy', foot: 'In small plans, everyone sees who picked what. Allergies and budgets are never shown.' })}
  ${grp([
    li({ icon: 'navigation-arrow', iconBg: 'var(--primary)', title: 'Location', value: 'While using', chev: true }),
    li({ icon: 'address-book', iconBg: 'var(--success)', title: 'Contacts', value: 'Not allowed', chev: true }),
    li({ icon: 'bell', iconBg: 'var(--error)', title: 'Notifications', value: 'On', chev: true }),
  ], { head: 'Permissions', cls: 'ico-rows', foot: 'Each is asked the first time you need it, never before.' })}
  ${grp([
    li({ title: 'Diet and allergies', value: 'Halal · peanuts', chev: true }),
    li({ title: 'Low-data mode', sw: false }),
  ], { head: 'Food and data' })}
  ${grp([
    li({ title: 'Download my data', chev: true }),
    li({ title: 'Withdraw a consent', chev: true }),
    li({ title: 'Delete my account', cls: 'danger' }),
  ], { head: 'Your data', foot: "We follow Kenya's Data Protection Act 2019. You can say no, change your mind, get a copy or delete it at any time." })}
</div>${hbar()}`);
