/* Plansy prototype v2: the core 12 screens as iOS 26 frames (iPhone 16 Pro, 393 x 852).
   Every screen is designed for light and dark. Content is made up. */
const SCREENS = [];
function screen(id, meta, fn) { SCREENS.push({ id, kind: 'phone', ...meta, fn }); }

const leadingLine = 'Saffron Yard is leading';


/* ================= Today feed (decision 42: the feed lives on Today) ================= */
const buzz = (t, onPhoto = true) => `<span class="tag ${onPhoto ? 'glass' : 'buzz'}">${IF('trend-up')}${t}</span>`;
function todayFeed() {
  const trending = `${shelfHead('Trending in Nairobi', 'See all', 'explore-up')}
  <div class="fn mu pad" style="margin:-6px 0 12px">Talked about this week on Instagram, ticket sites, the press and Plansy.</div>
  <div class="hs">${[
    { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · Westlands · 12 min', b: '150+ mentions', why: 'Instagram 41 posts · 38 saves on Plansy' },
    { p: 'salsa', name: 'Salsa Social', meta: 'Thu 8pm · Kilimani · KSh 500', b: 'Selling fast', why: 'Mookh: 80% sold · 22 shares' },
    { p: 'ember', name: 'Ember & Ash', meta: 'Grill · Kilimani · 15 min', b: '90+ mentions', why: 'Press: Nation Lifestyle · 19 Takes' },
  ].map(c => `<div class="pcard" data-go="buzz" style="width:248px">${ph(c.p, { w: 248, h: 300, scrim: true, style: 'width:248px;height:300px', inner: `<div class="tl">${buzz(c.b)}</div><div class="ov"><div class="hl">${c.name}</div><div class="fn" style="color:var(--on-photo-2)">${c.meta}</div></div>` })}<div class="fn mu ell" style="margin-top:8px">${I('info')} ${c.why}</div></div>`).join('')}</div>`;
  const weekend = `${shelfHead('This weekend', 'See all', 'explore-up')}
  <div class="hs">${[
    { p: 'sundowner', name: 'Afro House Sundowner', meta: 'Sat 4pm · Lantern House · KSh 1,500', tagHtml: tag('Sat 6 Dec', 'glass') },
    { p: 'openmic', name: 'Laugh Lab Open Mic', meta: 'Fri 8pm · The Copper Pot · Free', tagHtml: tag('Fri 5 Dec', 'glass') },
    { p: 'thornhill', name: 'Garden brunch', meta: 'Sun 11am · Thornhill Gardens', tagHtml: tag('Sun 7 Dec', 'glass') },
  ].map(c => pcard({ ...c, w: 200 })).join('')}</div>`;
  const friends = `${shelfHead('From your friends', 'See all', 'seen')}
  <div class="pad">
    <div class="fcard" data-go="seen">
      <div class="row gap12">${av('Wanjiru', 36)}<div class="grow"><div class="hl">Wanjiru <span class="mu" style="font-weight:400">at Lantern House</span></div><div class="fn mu">2h · with 3 friends</div></div><span class="fn mu">${seal()} Visit</span></div>
      ${ph('lantern', { w: 329, h: 220, cls: 'r-md', style: 'height:200px;margin-top:12px' })}
      <div class="row gap4" style="margin-top:10px;color:var(--primary);font-size:15px">${[1, 2, 3, 4].map(() => IF('star')).join('')}${IF('star-half')}<span class="fn mu" style="margin-left:6px">Drinks 5 · Vibe 5 · Value 4</span></div>
      <div class="sb" style="margin-top:6px">Best sunset in Westlands. Go before 6 for a rail seat.</div>
      <div class="row" style="gap:20px;margin-top:10px;color:var(--text-2)"><span class="fn">${I('fork-knife')} Yummy 12</span><span class="fn">${I('thumbs-up')} Helpful 4</span><span class="fn pt semi">${I('bookmark-simple')} Want to go</span></div>
    </div>
  </div>
  <div style="margin-top:12px">${grp([
    li({ avatar: 'Brian', title: '<span class="semi">Brian</span> went to Kiko\'s Kitchen', sub: 'Last night · with Kamau and Otieno', go: 'seen', right: ph('kiko', { w: 44, h: 44, cls: 'thumb r-md', style: 'width:44px;height:44px' }) }),
    li({ avatar: 'Achieng', title: '<span class="semi">Achieng</span> saved Mercato Verde', sub: '"Ask for the garden table." · Sat', go: 'seen', right: ph('mercato', { w: 44, h: 44, cls: 'thumb r-md', style: 'width:44px;height:44px' }) }),
    li({ avatar: 'Kamau', title: '<span class="semi">Kamau</span> is going to Salsa Social', sub: 'Thu 8pm · 2 friends going', go: 'place', right: ph('salsa', { w: 44, h: 44, cls: 'thumb r-md', style: 'width:44px;height:44px' }) }),
  ], { cls: 'av-rows' })}</div>`;
  const fresh = `${shelfHead('New this week', 'See all', 'explore-up')}
  <div class="hs">${[
    { p: 'copper', name: 'The Copper Pot', meta: 'Bar · Opened Mon · Westlands', tagHtml: tag('New', 'glass') },
    { p: 'bean', name: 'Bean & Bloom', meta: 'Brunch · New menu · Lavington', tagHtml: tag('New menu', 'glass') },
    { p: 'cocktail', name: 'Nightjar Lounge', meta: 'Cocktails · Opened Fri · CBD', tagHtml: tag('New', 'glass') },
  ].map(c => pcard({ ...c, w: 168, ratio: 1 })).join('')}</div>`;
  const coll = `${shelfHead('Collections', 'See all', 'explore-up')}
  <div class="pad coll">${[['lantern2', 'Rooftops', 24], ['jazz', 'Live music', 31], ['thornhill', 'Sunday brunch', 18], ['saffronRoom', 'Date night', 27]].map(([p, t, n]) => `<div data-go="explore-up">${ph(p, { w: 174, h: 120, cls: 'r-lg', scrim: true, style: 'height:110px', inner: `<div class="ov" style="bottom:10px;left:12px"><div class="hl">${t}</div><div class="fn" style="color:var(--on-photo-2)">${n} places</div></div>` })}</div>`).join('')}</div>
  <div class="fn mu pad center" style="margin:24px 0 8px">Buzz shows only when enough people are talking. Tap a label to see where it comes from.</div>`;
  return trending + weekend + friends + fresh + coll;
}

/* ================= Tonight (calm home) ================= */
screen('tonight', { group: 'core', name: 'Today (home and feed)', audit: [1, 5, 10, 12] }, theme => {
  const shelf1 = `${shelfHead('Tonight near you', 'See all', 'explore')}
  <div class="hs">${[
    { p: 'sundowner', name: 'Afro House Sundowner', meta: 'Lantern House · till 11pm', go: 'place', tagHtml: tag('Live', 'live') },
    { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Mercato Verde · 7:30pm · Free' },
    { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · 12 min' },
    { p: 'kiko', name: "Kiko's Kitchen", meta: 'Walk in now · 8 min' },
  ].map(c => pcard({ ...c, w: 156 })).join('')}</div>`;
  const hero = (onPoster) => `
    <div class="fn" style="color:var(--on-photo-2)">Amani's crew · Friday 8:00pm</div>
    <div class="t1" style="margin-top:2px">Friday dinner</div>
    <div class="sb" style="color:var(--on-photo-2)">${leadingLine}</div>
    <div class="row" style="margin-top:12px;gap:10px">${avStack(CREW, 28, { out: ['Brian'], ring: 'transparent' })}<span class="sb semi" style="color:var(--on-photo)">4 in · picks close 6pm</span></div>
    <button class="btn full" data-go="plan-home" style="margin-top:16px">Pick your spot</button>`;
  if (theme === 'dark') {
    // night-first: the live plan is a full-bleed poster under the status bar; the UI recedes
    return `${sbar(true)}${nav({ title: homeTitle(), right: meBtn() })}
<div class="main">
  ${ph('saffron', { w: 393, h: 600, cls: '', style: 'height:600px', scrim: true, top: true, inner: `
    <div style="position:absolute;top:106px;left:16px;right:16px;color:var(--on-photo);z-index:2"><span class="lt">${homeTitle()}</span><div class="sb" style="color:var(--on-photo-2);margin-top:2px">${I('navigation-arrow')} <b style="color:var(--on-photo);font-weight:600">Westlands</b> ${I('caret-down')}</div>
      <div class="search glass" data-go="ask" style="margin-top:14px;color:var(--on-photo-2);background:color-mix(in srgb,var(--color-neutral-grey-950) 35%,transparent)">${I('magnifying-glass')}Ask Plansy<span class="mic">${I('microphone')}</span></div></div>
    <div class="ov" style="bottom:22px" data-go="plan-home">${hero(true)}</div>` })}
  ${shelf1}${todayFeed()}
</div>${tabbar('home')}${hbar()}`;
  }
  return `${sbar()}${nav({ title: homeTitle(), right: meBtn() })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle(homeTitle(), `<div class="subt">${I('navigation-arrow')}<b>Westlands</b>${I('caret-down')}</div>`)}
  <div class="pad" style="margin-top:12px"><div class="search" data-go="ask">${I('magnifying-glass')}Ask Plansy<span class="mic">${I('microphone')}</span></div></div>
  <div class="pad" style="margin-top:20px" data-go="plan-home">${ph('saffron', { w: 361, h: 420, cls: 'r-xl', style: 'height:420px', scrim: true, inner: `<div class="ov" style="bottom:16px">${hero(false)}</div>` })}</div>
  ${shelf1}${todayFeed()}
</div>${tabbar('home')}${hbar()}`;
});


/* ================= Explore, list pulled up: trending and collections ================= */
screen('explore-up', { group: 'core', name: 'Explore, list pulled up (trending, collections)', audit: [5] }, () => `
<div style="position:absolute;inset:0">${mapArt()}</div>
${sbar()}
<div class="sheet" style="top:64px;padding-bottom:110px;z-index:60;overflow:hidden">
  <div class="grab"></div>
  <div class="pad" style="margin-top:8px"><div class="search">${I('magnifying-glass')}Places, events, areas<span class="mic">${I('sliders-horizontal')}</span></div></div>
  <div style="margin-top:12px"><div class="seg"><div>Nearby</div><div class="on">Trending</div><div>Collections</div></div></div>
  <div class="fn mu pad" style="margin-top:12px">Rising this week in Westlands</div>
  <div style="margin-top:8px">${grp([
    ['kanzi', 'Kanzi Rooftop', 'Cocktails · 12 min · KSh 2,000', '150+ mentions'],
    ['salsa', 'Salsa Social', 'Thu 8pm · Kilimani · KSh 500', 'Selling fast'],
    ['ember', 'Ember & Ash', 'Grill · 15 min · KSh 2,200', '90+ mentions'],
    ['lantern', 'Lantern House', 'Rooftop grill · 9 min', '60+ mentions'],
  ].map(([img, t, m, b], i) => li({ img, title: `<span class="mu tnum" style="margin-right:8px">${i + 1}</span>${t}`, sub: `${m}<div style="margin-top:6px">${buzz(b, false)}</div>`, go: i === 0 ? 'buzz' : 'place' })), { cls: 'img-rows' })}</div>
  ${shelfHead('Collections', 'See all')}
  <div class="pad coll">${[['lantern2', 'Rooftops', 24], ['jazz', 'Live music', 31]].map(([p, t, n]) => `<div>${ph(p, { w: 174, h: 110, cls: 'r-lg', scrim: true, style: 'height:100px', inner: `<div class="ov" style="bottom:10px;left:12px"><div class="hl">${t}</div><div class="fn" style="color:var(--on-photo-2)">${n} places</div></div>` })}</div>`).join('')}</div>
</div>${tabbar('explore')}${hbar()}`);

/* ================= Why it's buzzing (sheet over a place) ================= */
screen('buzz', { group: 'core', name: "Why it's buzzing (where the talk comes from)", cls: 'plain', audit: [5] }, () => `
<div style="position:absolute;inset:0">${ph('kanzi', { w: 393, h: 852, cls: '', style: 'height:852px', scrim: true })}</div>
${sbar(true)}
<div class="sheet" style="top:250px;z-index:60;padding-bottom:40px">
  <div class="grab"></div>
  <div class="row between pad" style="margin-top:12px"><span class="t3">Why Kanzi Rooftop is buzzing</span>${gb('x')}</div>
  <div class="pad" style="margin-top:6px">${buzz('150+ mentions this week', false)}</div>
  <div style="margin-top:16px">${grp([
    li({ plainIcon: 'instagram-logo', title: 'Instagram', sub: '41 posts by 23 accounts', value: 'Open', chev: true }),
    li({ plainIcon: 'bookmark-simple', title: 'Plansy', sub: '38 people saved it · 6 Takes', chev: true }),
    li({ plainIcon: 'newspaper', title: 'Press', sub: 'Nation Lifestyle, "Best new rooftops"', value: 'Open', chev: true }),
    li({ plainIcon: 'share-network', title: 'Forwarded posters', sub: '6 shared to Plansy on WhatsApp', chev: true }),
  ], { cls: 'ico-rows' })}</div>
  <div class="fn mu pad" style="margin-top:14px">Counted over the last 7 days from sources we are allowed to read. Buzz never changes a rating or the group vote.</div>
  <div class="pad" style="margin-top:18px">${btn('Add to a plan', { go: 'new-plan' })}</div>
</div>${hbar()}`);

/* ================= Explore ================= */
screen('explore', { group: 'core', name: 'Explore (map and list)', audit: [5], bugs: ['L4'] }, () => `
<div style="position:absolute;inset:0">${mapArt()}</div>
${sbar()}
<div style="position:absolute;top:58px;left:16px;right:16px;z-index:20"><div class="search glass">${I('magnifying-glass')}Places, events, areas<span class="mic">${I('sliders-horizontal')}</span></div></div>
<div class="chips" style="position:absolute;top:116px;left:0;right:0;z-index:20">${[['Tonight', 1], ['Food'], ['Drinks'], ['Live music'], ['Brunch'], ['Under KSh 2k']].map(([t, on]) => `<span class="chip glass ${on ? 'on' : ''}">${t}</span>`).join('')}</div>
${[[110, 262, 'saffron', 'KSh 2.4k', 1], [214, 196, 'sundowner', 'Live'], [306, 300, 'kanzi', 'KSh 2k'], [150, 360, 'bean', 'KSh 1.2k'], [282, 410, 'jazz', '7:30pm'], [60, 420, 'kiko', 'KSh 900']].map(([x, y, p, t, on]) => `<div class="pin ${on ? 'on' : ''}" style="left:${x}px;top:${y}px" data-go="place"><div class="pb"><img src="${photoURL(p, 22, 22)}" alt="">${t}</div></div>`).join('')}
<div class="me-dot" style="left:186px;top:300px"></div>
<div class="sheet" style="top:470px;padding-bottom:110px;z-index:60">
  <div class="grab"></div>
  <div class="row between pad" style="margin-top:10px"><span class="t3">38 open near you</span><span class="fn mu">Sorted by distance</span></div>
  <div style="margin-top:8px">${[
    ['saffron', 'Saffron Yard', 'Indian grill · KSh 2,400 · 6 min', 'Fits your crew\'s diets'],
    ['lantern', 'Lantern House', 'Rooftop grill · KSh 1,800 · 9 min', 'Wanjiru loved it'],
  ].map(([p, n, m, why]) => `<div class="li" data-go="place" style="padding:10px 16px">${ph(p, { w: 64, h: 64, cls: 'r-md', style: 'width:64px;height:64px' })}<div class="grow"><div class="hl">${n}${n === 'Saffron Yard' ? ' ' + seal() : ''}</div><div class="fn mu">${m}</div><div class="fn t-2" style="margin-top:2px">${why}</div></div></div>`).join('')}</div>
</div>
${tabbar('explore')}${hbar()}`);

/* ================= Place ================= */
screen('place', { group: 'core', name: 'Place page', audit: [2, 5, 8], bugs: ['L7'] }, () => `
${sbar(true)}${nav({ back: 'tonight', title: 'Saffron Yard', onPhoto: true, right: `<div class="row gap8">${gb('export', '', { onPhoto: true })}${gb('heart', '', { onPhoto: true })}</div>` })}
<div class="main no-tabs">
  ${ph('saffron', { w: 393, h: 390, cls: '', style: 'height:390px', top: true, scrim: true, inner: `<div class="ov" style="bottom:14px"><div class="dots"><span class="on"></span><span></span><span></span><span></span><span></span></div></div><div class="tr" style="top:auto;bottom:12px">${tag('1 of 24', 'glass')}</div>` })}
  <div class="pad" style="margin-top:16px">
    <div class="t1">Saffron Yard ${seal()}</div>
    <div class="sb mu" style="margin-top:2px">Indian grill · Westlands · KSh 2,400 a head</div>
    <div class="sb" style="margin-top:2px"><span class="ok semi">Open</span> <span class="mu">till 11pm · 9 min away</span></div>
    <div class="row" style="margin-top:16px;gap:10px" data-go="seen">${avStack(['Wanjiru', 'Brian', 'Kamau'], 30, { ring: 'var(--bg)' })}<span class="sb t-2 grow"><b class="semi" style="color:var(--text)">Wanjiru, Brian</b> and 2 friends have been. "The lamb chops are unreal."</span></div>
  </div>
  <div style="margin-top:20px">${grp([
    li({ plainIcon: 'star', title: '4.6 friends · 4.4 Plansy · 4.5 Google', sub: '4 friends, 212 takes, Google live', chev: true }),
    li({ plainIcon: 'warning-circle', title: 'Peanuts: 18 nut-free dishes', sub: '6 contain nuts · from the venue, 24 Nov', chev: true }),
    li({ plainIcon: 'whatsapp-logo', title: 'Books by WhatsApp', sub: 'Usually replies in 20 min · no deposit', chev: false }),
    li({ plainIcon: 'book-open-text', title: 'Menu', value: '42 dishes', chev: true }),
  ], { cls: 'ico-rows', foot: `${I('info')} Hours checked 2 days ago. Verified by the venue.` })}</div>
</div>
${dock(btn('Pitch to Friday dinner', { go: 'plan-home' }) + btn('Book a table for me', { kind: 'plain', go: 'booking' }))}${hbar()}`);

/* ================= Plan tab ================= */
screen('plans', { group: 'core', name: `Plan tab (plans and crews)`, audit: [10] }, () => `
${sbar()}${nav({ title: tabLabel('plan'), right: gb('plus', 'new-plan') })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle(tabLabel('plan'))}
  <div style="margin-top:14px"><div class="seg"><div class="ov">Plans</div><div>Crews</div></div></div>
  <div class="grp-h big">Happening</div>
  <div class="pad col gap12">
    <div data-go="plan-home" style="cursor:pointer">${ph('saffron', { w: 361, h: 200, cls: 'r-lg', style: 'height:190px', scrim: true, inner: `<div class="ov"><div class="fn" style="color:var(--on-photo-2)">Picks close 6pm · Saffron Yard leading</div><div class="t2">Friday dinner</div><div class="row gap8" style="margin-top:8px">${avStack(CREW, 24, { out: ['Brian'], ring: 'transparent' })}<span class="fn" style="color:var(--on-photo)">4 in</span></div></div>` })}</div>
    <div class="grp" style="margin:0">${li({ img: 'thornhill', title: 'Sunday brunch', sub: "It's on · Thornhill Gardens · Sun 11am", chev: true })}</div>
  </div>
  <div class="grp-h big">Your crews</div>
  ${grp([
    ["Amani's crew", ['Wanjiru', 'Kamau', 'Brian'], '5 people · last: Lantern House'],
    ['Office lunch gang', ['Dev', 'Otieno', 'Halima'], '8 people · last: Bean & Bloom'],
    ['Family Sundays', ['Zara', 'Imani', 'Sami'], '6 people · last: Thornhill Gardens'],
  ].map(([n, p, m]) => li({ title: n, sub: m, chev: true, go: 'plan-home', right: '' }).replace('<div class="grow">', `${avStack(p, 28, { ring: 'var(--surface)' })}<div class="grow">`)), { cls: 'av-rows' })}
</div>${tabbar('plan')}${hbar()}`);

/* ================= Simple mode (decision #36): organiser in 4 steps, friends in 1 tap ================= */
const sheetBehind = (p = 'crew') => `<div class="behind" style="transform:scale(.93) translateY(8px);border-radius:44px;overflow:hidden;background:var(--surface)">${ph(p, { w: 393, h: 852, cls: '', style: 'position:absolute;inset:0;opacity:.85' })}</div>${sbar(true)}`;
const stepHead = (n, title, back) => `<div class="grab"></div><div class="sheet-h"><div class="gb" data-go="${back}">${I(n === 1 ? 'x' : 'caret-left')}</div><span class="ttl">${title}</span><span style="width:36px"></span></div>`;
const OPTS = [['saffron', 'Saffron Yard', 'Indian grill · KSh 2,400', 3, ['Wanjiru', 'Kamau', 'Amani']], ['lantern', 'Lantern House', 'Rooftop grill · KSh 1,800', 1, ['Zara']], ['kiko', "Kiko's Kitchen", 'Street food · KSh 900', 0, []]];

screen('new-plan', { group: 'core', name: 'New plan: what, when, and Let Tilly pick', audit: [11], simple: true }, () => `
${sheetBehind()}
<div class="sheet grouped" style="top:64px">${stepHead(1, 'New plan', 'plans')}
  <div style="margin-top:12px">${grp([li({ title: "Amani's crew", sub: '5 people', chev: true }).replace('<div class="grow">', `${avStack(['Wanjiru', 'Kamau', 'Brian'], 30, { ring: 'var(--surface)' })}<div class="grow">`)], { cls: 'av-rows' })}</div>
  <div class="grp-h big">What</div>
  <div class="chips" style="flex-wrap:wrap">${[['Dinner', 1], ['Drinks'], ['Lunch'], ['Brunch'], ['Night out'], ['An event']].map(([t, on]) => `<span class="chip ${on ? 'on' : ''}">${t}</span>`).join('')}</div>
  <div class="grp-h big">When</div>
  <div class="chips" style="flex-wrap:wrap">${[['Tonight 8pm'], ['Fri 8pm', 1], ['Sat 1pm'], ['Sat 8pm'], ['Other time']].map(([t, on]) => `<span class="chip ${on ? 'on' : ''}">${t}</span>`).join('')}</div>
  <div class="grp-f" style="margin-top:14px">${I('arrow-counter-clockwise')} Filled in from your last plan with this crew. Tap to change.</div>
  ${dock(btn('Let Tilly pick the place', { go: 'plan-share', icon: 'sparkle' }) + btn('Pick 2 or 3 places myself', { kind: 'plain', go: 'plan-options' }), 'Tilly picks one place that fits everyone. Friends just say "I\'m in".')}
</div>${hbar()}`);

screen('plan-options', { group: 'core', name: 'New plan: pick 2 or 3 places (instead of Tilly)', audit: [7, 9], simple: true }, () => `
${sheetBehind()}
<div class="sheet grouped" style="top:64px">${stepHead(2, 'Where?', 'new-plan')}
  <div class="pad sb t-2" style="margin-top:10px">Pick 2 or 3. Your crew taps the one they want.</div>
  <div class="pad" style="margin-top:12px"><div class="search">${I('magnifying-glass')}Search, or paste a link</div></div>
  <div style="margin-top:12px">${grp(OPTS.map(([p, n, m], i) => `<div class="li">${ph(p, { w: 52, h: 52, cls: 'r-md', style: 'width:52px;height:52px' })}<div class="grow"><div class="ttl">${n}</div><div class="sub">${m} · ${['fits all 5', 'loved by Wanjiru', 'walk-in only'][i]}</div></div>${i < 2 ? `<span style="font-size:26px;color:var(--primary)">${IF('check-circle')}</span>` : `<span style="font-size:26px;color:var(--text-muted);opacity:.5">${I('circle')}</span>`}</div>`), { cls: 'img-rows', head: "Tilly's shortlist for your crew" })}</div>
  ${dock(btn('Next: share 2 places', { go: 'plan-share' }))}
</div>${hbar()}`);

screen('plan-share', { group: 'core', name: 'New plan: share to the group', audit: [19], simple: true }, () => `
${sheetBehind()}
<div class="sheet grouped" style="top:64px">${stepHead(3, 'Share', 'plan-options')}
  <div class="pad" style="margin-top:14px">
    <div class="fn mu" style="margin-bottom:8px">${IF('whatsapp-logo', 'ok')} What your group sees</div>
    <div style="background:var(--surface);border-radius:var(--radius-lg);padding:12px 14px" class="bd">Dinner Fri 8pm. Pick one:<br>A) Saffron Yard<br>B) Lantern House<br>One tap, no app needed: <span class="pt">plansy.app/p/fri-dinner</span></div>
  </div>
  <div style="margin-top:20px">${grp([
    li({ title: 'Picks close', value: 'Fri 6pm', chev: true }),
    li({ title: 'More options', sub: 'Swipe In, Maybe or Pass, private needs, suggestions, time slider', chev: true, go: 'huddle' }),
  ], { foot: 'At 6pm the place with the most picks wins. You can lock it sooner.' })}</div>
  ${dock(btn('Share to WhatsApp', { go: 'plan-home', icon: 'whatsapp-logo' }) + btn('Copy link', { kind: 'plain' }))}
</div>${hbar()}`);

screen('plan-home', { group: 'core', name: 'Plan home (picks coming in)', audit: [10, 20], simple: true }, () => `
${sbar(true)}${nav({ back: 'plans', title: 'Friday dinner', onPhoto: true, right: gb('export', 'plan-share', { onPhoto: true }) })}
<div class="main no-tabs">
  ${ph('saffron', { w: 393, h: 290, cls: '', style: 'height:236px', top: true, scrim: true, inner: `<div class="ov" style="bottom:16px"><div class="fn" style="color:var(--on-photo-2)">Amani's crew · Friday 8:00pm</div><div class="t1">Friday dinner</div></div>` })}
  <div class="pad row" style="margin-top:14px;gap:10px">${avStack(CREW, 32, { out: ['Brian'], ring: 'var(--bg)' })}<span class="sb t-2 grow"><b class="semi" style="color:var(--text)">4 in.</b> Brian hasn't replied.</span><span class="sb pt semi">Nudge</span></div>
  <div style="margin-top:4px">${grp(OPTS.map(([p, n, m, c, who], i) => `<div class="li" data-go="${i === 0 ? 'its-on' : ''}">${ph(p, { w: 52, h: 52, cls: 'r-md', style: 'width:52px;height:52px' })}<div class="grow"><div class="ttl">${n}${i === 0 ? ' <span class="fn ok semi">Leading</span>' : ''}</div><div class="sub">${m}</div></div>${who.length ? avStack(who, 22, { ring: 'var(--surface)' }) : ''}<span class="hl tnum" style="width:18px;text-align:right">${c}</span>${i === 0 ? `<span style="font-size:24px;color:var(--primary)">${IF('check-circle')}</span>` : `<span style="font-size:24px;color:var(--text-muted);opacity:.5">${I('circle')}</span>`}</div>`), { cls: 'img-rows', head: 'Pick one · your pick is ticked', foot: 'Picks close at 6pm. The leading place wins, then you book with one tap. Names show in small plans. <span class="pt semi" data-go="huddle">More options</span>' })}</div>
</div>
${dock(btn('Lock Saffron Yard now', { go: 'its-on' }) + btn("I can't make it", { kind: 'plain' }))}${hbar()}`);

/* ================= Full Huddle (More options path) ================= */
screen('huddle', { group: 'core', name: 'Full Huddle, from More options (swipe: In, Maybe, Pass)', audit: [7] }, () => `
<div class="ambient">${`<img src="${photoURL('lantern', 200, 300)}" alt="">`}</div>
${sbar()}${nav({ back: 'plan-home', title: 'Full Huddle', collapses: false, right: gb('list-bullets') })}
<div class="main no-tabs layer" style="padding-bottom:0">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="row pad" style="justify-content:center;gap:10px;margin-top:2px">${avStack(CREW, 24, { out: ['Brian', 'Achieng'], ring: 'var(--bg)' })}<span class="fn mu">3 of 5 voted · closes 6pm</span></div>
  <div style="position:relative;margin:14px 24px 0;height:440px">
    <div class="r-xl" style="position:absolute;left:18px;right:18px;top:16px;bottom:-16px;background:var(--surface-2);opacity:.6"></div>
    <div class="r-xl" style="position:absolute;left:8px;right:8px;top:8px;bottom:-8px;background:var(--surface-2)"></div>
    ${ph('lantern', { w: 345, h: 440, cls: 'r-xl', style: 'position:absolute;inset:0;box-shadow:var(--elev-lg)', scrim: true, inner: `<div class="tl">${tag("Tilly's pick", 'tilly')}</div><div class="ov" style="bottom:18px"><div class="t1">Lantern House</div><div class="sb" style="color:var(--on-photo-2);margin-top:2px">Rooftop grill · Westlands · KSh 1,800</div><div class="sb" style="margin-top:8px">${IF('check-circle')} Halal grill fits everyone · 9 – 22 min for all</div></div>` })}
  </div>
  <div class="dots ink" style="margin-top:30px"><span></span><span class="on"></span><span></span><span></span></div>
  <div class="votes" style="margin-top:16px;gap:28px">
    <div class="vb pass"><span class="c">${IB('x')}</span>Pass</div>
    <div class="vb maybe"><span class="c">${IB('question')}</span>Maybe</div>
    <div class="vb in" data-go="its-on"><span class="c">${IB('check')}</span>In</div>
  </div>
  <div class="center fn mu" style="margin-top:14px">Swipe right In, up Maybe, left Pass. Votes save on tap.<br><span class="pt semi">Can't make it?</span></div>
</div>${hbar()}`);

/* ================= It's on: the one Book tap ================= */
screen('its-on', { group: 'core', name: "It's on: one tap to book", cls: 'plain', audit: [10, 12, 14], simple: true }, () => `
<div class="ambient">${`<img src="${photoURL('saffron', 200, 300)}" alt="">`}</div>
${sbar()}${nav({ back: 'plan-home', close: true, collapses: false })}
<div class="main no-tabs layer">
  <div class="sb-space"></div><div style="height:30px"></div>
  <div class="col" style="align-items:center;text-align:center">
    <div class="pop" style="width:60px;height:60px;border-radius:30px;background:var(--success);display:grid;place-items:center;color:var(--color-neutral-white);font-size:32px">${IB('check')}</div>
    <div class="dxl" style="margin-top:12px">It's on.</div>
    <div class="bd t-2" style="margin-top:4px">Saffron Yard won. 4 are in.</div>
  </div>
  <div class="pad rise" style="margin-top:22px"><div class="wpass">
    ${ph('saffron', { w: 361, h: 170, cls: '', style: 'height:160px' })}
    <div style="padding:14px 16px 4px"><div class="row between"><div><div class="t3">Saffron Yard</div><div class="sb mu">Friday 5 Dec · Westlands</div></div>${avStack(['Amani', 'Wanjiru', 'Kamau', 'Achieng'], 26, { ring: 'var(--surface)' })}</div></div>
    <div style="padding:8px 16px 14px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">${[['Table', 'For 5'], ['Time', '8:00pm'], ['Deposit', 'None']].map(([k, v]) => `<div><div class="fn mu">${k}</div><div class="hl">${v}</div></div>`).join('')}</div>
  </div></div>
  <div class="pad tilly-line" style="margin-top:16px">${tillyAv(26)}<div class="sb t-2" style="padding-top:3px">I'll ask Saffron Yard on WhatsApp. They reply in about 20 min. Nothing is charged.</div></div>
</div>
${dock(btn('Book a table for 5', { go: 'booked' }) + btn('Change details, or book myself', { kind: 'plain', go: 'booking' }))}${hbar()}`);

/* ================= Booking (form sheet) ================= */
function bookingSheetBody() {
  return `<div class="grab"></div>
  <div class="sheet-h"><div class="gb" data-go="its-on">${I('x')}</div><span class="ttl">Booking</span><span style="width:36px"></span></div>
  <div class="pad tilly-line" style="margin-top:12px">${tillyAv(28)}<div class="bd" style="padding-top:3px">Before I book, check the details. Nothing is charged.</div></div>
  <div style="margin-top:16px">${grp([
    li({ img: 'saffron', title: 'Saffron Yard', sub: 'Westlands · verified WhatsApp number' }),
  ], { cls: 'img-rows' })}</div>
  <div style="margin-top:20px">${grp([
    li({ title: 'Party', value: '5 people', chev: true }),
    li({ title: 'Time', value: 'Fri 8:00pm', chev: true }),
    li({ title: 'Deposit', value: 'None' }),
    li({ title: 'Name on booking', value: 'Amani', chev: true }),
  ], { foot: 'If 8:00pm is taken, Tilly asks for a time inside your 7:30 – 10pm window.' })}</div>
  <div style="margin-top:20px">${grp([
    li({ title: 'Tilly sends it', sub: "Our team confirmed Saffron Yard's number by phone", right: `<span style="font-size:24px;color:var(--primary)">${IF('check-circle')}</span>` }),
    li({ title: 'Send it from my WhatsApp', sub: 'Tilly writes the message, you tap send', right: `<span style="font-size:24px;color:var(--text-muted);opacity:.5">${I('circle')}</span>` }),
    li({ title: 'What the venue reads', value: 'Preview', chev: true }),
  ], { head: 'How the ask is sent', foot: 'Tilly only messages venues whose number our team has confirmed by a call. For other places you send it yourself. Cancel any time before they confirm.' })}</div>`;
}
screen('booking', { group: 'core', name: 'Booking details (the change-details path)', audit: [18, 3] }, theme => `
<div class="behind" style="transform:scale(.93) translateY(8px);border-radius:44px;overflow:hidden;background:var(--surface)">
  ${ph('saffron', { w: 393, h: 852, cls: '', style: 'position:absolute;inset:0;opacity:.85' })}
</div>
${sbar(true)}
<div class="sheet grouped" style="top:64px">${bookingSheetBody()}
  ${dock(btn('Send request', { go: 'booked' }), 'Your crew sees "booking in progress".')}
</div>${hbar()}`);

/* ================= Booked ================= */
screen('booked', { group: 'core', name: 'Booked (confirmation and pass)', cls: 'plain', audit: [18, 12] }, () => `
<div class="ambient">${`<img src="${photoURL('saffron', 200, 300)}" alt="">`}</div>
${sbar()}${nav({ back: 'its-on', close: true, collapses: false, right: gb('export') })}
<div class="main no-tabs layer">
  <div class="sb-space"></div><div style="height:30px"></div>
  <div class="col" style="align-items:center;text-align:center">
    <div class="pop" style="width:56px;height:56px;border-radius:28px;background:var(--success);display:grid;place-items:center;color:var(--color-neutral-white);font-size:30px">${IB('check')}</div>
    <div class="dsp" style="margin-top:12px">You're booked.</div>
    <div class="sb t-2" style="margin-top:4px">Saffron Yard confirmed on WhatsApp at 6:21pm.</div>
  </div>
  <div class="pad rise" style="margin-top:22px"><div class="wpass">
    ${ph('saffron', { w: 361, h: 140, cls: '', style: 'height:120px', scrim: true, inner: `<div class="ov" style="bottom:12px"><div class="row between"><span class="t3">Saffron Yard</span>${markImg(22, 'mono-white')}</div></div>` })}
    <div style="padding:14px 16px;display:grid;grid-template-columns:1fr 1fr;gap:12px 16px">
      ${[['Date', 'Fri 5 Dec'], ['Time', '8:00pm'], ['Table', 'For 5'], ['Deposit', 'None']].map(([k, v]) => `<div><div class="fn mu">${k}</div><div class="hl">${v}</div></div>`).join('')}
    </div>
    <div class="perf"></div>
    <div style="padding:12px 16px 14px" class="row between"><div><div class="fn mu">Booking code</div><div class="hl mono" style="letter-spacing:1px">PLN-48K2</div></div><div style="text-align:right"><div class="fn mu">Free cancellation</div><div class="hl">Until 4pm Fri</div></div></div>
  </div></div>
  <div class="center" style="margin-top:6px"><span class="btn plain" style="color:var(--error)">Cancel booking</span></div>
</div>
${dock(btn('Done', { go: 'plan-home' }) + btn('Add to calendar', { kind: 'plain', icon: 'calendar-plus' }), 'Tilly told your crew. Reminder at 7pm.')}${hbar()}`);

/* ================= Square up ================= */
screen('square-up', { group: 'core', name: 'Square up (M-Pesa)', audit: [12, 18] }, () => `
${sbar()}${nav({ back: 'plan-home', title: 'Square up', collapses: false })}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="col center" style="align-items:center;margin-top:8px">
    <div class="sb mu">You pay Wanjiru</div>
    <div class="dxl tnum" style="margin-top:4px">KSh 2,920</div>
    <div class="fn mu" style="margin-top:4px">Your share of KSh 11,680, split evenly by 4</div>
  </div>
  <div style="margin-top:20px"><div class="seg"><div class="ov">Even</div><div>By item</div><div>Custom</div></div></div>
  <div style="margin-top:8px">${grp([
    li({ avatar: 'Wanjiru', title: 'Wanjiru', sub: 'Paid the bill', value: 'KSh 2,920' }),
    li({ avatar: 'Brian', title: 'Brian', sub: `<span class="ok">${IF('check-circle')} Paid · M-Pesa 10:42pm</span>`, value: 'KSh 2,920' }),
    li({ avatar: 'Kamau', title: 'Kamau', sub: `<span class="wn">${I('clock')} Waiting for his PIN</span>`, value: 'KSh 2,920' }),
    li({ avatar: 'Amani', title: 'You', sub: 'Not paid yet', value: 'KSh 2,920' }),
  ], { head: 'Who pays what', cls: 'av-rows', foot: "Achieng couldn't make it, so she's not in the split." })}</div>
  <div style="margin-top:4px">${grp([
    li({ title: 'Bill total', value: 'KSh 11,680' }),
    li({ title: 'Service (10%)', value: 'Included' }),
    li({ title: 'Receipt', value: `<span class="ok">${IF('check-circle')} Scanned</span>`, chev: true }),
  ], { head: 'The bill' })}</div>
</div>
${dock(btn('Pay KSh 2,920 with M-Pesa', { go: 'take' }), 'M-Pesa asks for your PIN on your phone. We never see it. No fee.')}${hbar()}`);

/* ================= Activity ================= */
screen('activity', { group: 'core', name: 'Activity', audit: [24] }, () => {
  const dot = '<span style="width:8px;height:8px;border-radius:4px;background:var(--primary);flex:none;margin-left:-4px"></span>';
  return `${sbar()}${nav({ title: tabLabel('activity'), right: `<span class="btn plain" style="height:44px">Mark all read</span>` })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle(tabLabel('activity'))}
  ${grp([
    li({ avatar: 'Wanjiru', title: '<b class="semi">Wanjiru</b> pitched Kiko\'s Kitchen for Friday. You in?', sub: '2 min ago · Friday dinner', go: 'huddle', right: btn('Vote', { kind: 'tinted sm', full: false, go: 'huddle' }) }),
    li({ icon: 'timer', iconBg: 'var(--warning)', title: '4 in for Friday dinner. Picks close at 6pm.', sub: '1 hour ago', go: 'plan-home', right: dot }),
    li({ icon: 'money', iconBg: 'var(--success)', title: 'You owe Wanjiru KSh 2,920 for Saffron Yard.', sub: 'Yesterday · Square up', go: 'square-up', right: dot }),
  ], { head: 'Needs you', cls: 'av-rows' })}
  ${grp([
    `<div class="li" data-go="its-on">${tillyAv(40)}<div class="grow"><div class="ttl"><b class="semi">It's on:</b> Friday 8pm at Saffron Yard. Table for 5.</div><div class="sub">3h</div></div></div>`,
    li({ icon: 'car-profile', iconBg: 'var(--color-neutral-muted)', title: 'Leave in 15 min to make your 8pm. Traffic is heavy on Waiyaki Way.', sub: '4h' }),
    li({ avatar: 'Brian', title: '<b class="semi">Brian</b> found your take on Lantern House helpful.', sub: 'Tue' }),
    li({ icon: 'sparkle', iconBg: 'var(--accent)', title: '6 new places opened in Westlands this week.', sub: 'Mon', go: 'explore' }),
  ], { head: 'Earlier', cls: 'av-rows' })}
</div>${tabbar('activity')}${hbar()}`;
});

/* ================= Me ================= */
screen('me', { group: 'core', name: 'Me (Seen lives here)', audit: [17] }, () => `
${sbar()}${nav({ title: tabLabel('me') })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle(tabLabel('me'))}
  <div style="margin-top:14px">${grp([
    `<div class="li" data-go="profile" style="padding:14px 16px">${av('Amani', 60)}<div class="grow"><div class="t3">Amani K.</div><div class="fn mu">Westlands · 48 takes · 14 plans</div></div>${I('caret-right', 'chev')}</div>`,
  ])}</div>
  <div style="margin-top:28px">${grp([
    li({ icon: 'eyes', iconBg: 'var(--primary)', title: 'Seen', sub: "Friends' visits and takes", chev: true, go: 'seen' }),
    li({ icon: 'bookmark-simple', iconBg: 'var(--warning)', title: 'Saved places', value: '12', chev: true }),
    li({ icon: 'pencil-simple-line', iconBg: 'var(--success)', title: 'Your takes', value: '48', chev: true, go: 'profile' }),
    li({ icon: 'seal', iconBg: 'var(--accent)', title: 'Stamps', value: '6 of 24', chev: true, go: 'profile' }),
  ], { cls: 'ico-rows' })}</div>
  <div style="margin-top:28px">${grp([
    li({ icon: 'gear-six', iconBg: 'var(--color-neutral-muted)', title: 'Settings', chev: true, go: 'settings' }),
    li({ icon: 'shield-check', iconBg: 'var(--color-neutral-muted)', title: 'Privacy and your data', chev: true, go: 'settings' }),
    li({ icon: 'user-plus', iconBg: 'var(--color-neutral-muted)', title: 'Invite friends', chev: true }),
  ], { cls: 'ico-rows' })}</div>
</div>${tabbar('me')}${hbar()}`);

/* ================= Guest link (mobile web, no app): one tap is the RSVP and the vote ================= */
screen('guest', { group: 'core', name: 'Guest link: one tap (no app)', cls: 'plain', audit: [19], simple: true }, () => `
${sbar(true)}
<div class="main" style="padding-bottom:110px">
  ${ph('saffron', { w: 393, h: 320, cls: '', style: 'height:300px', top: true, scrim: true, inner: `<div style="position:absolute;top:58px;left:16px;z-index:2">${wordmark(22, 'mono-white')}</div><div class="ov" style="bottom:16px"><div class="row gap8">${av('Amani', 26)}<span class="sb" style="color:var(--on-photo-2)">Amani's plan</span></div><div class="t1" style="margin-top:6px">Dinner, Friday 8pm</div><div class="sb" style="color:var(--on-photo-2)">Westlands · 4 in so far</div></div>` })}
  <div class="pad" style="margin-top:20px"><div class="t2">Which works for you?</div><div class="sb mu" style="margin-top:2px">One tap. You're in, and that's your pick.</div></div>
  <div class="pad col gap12" style="margin-top:14px">${OPTS.slice(0, 2).map(([p, n, m, c], i) => `<div class="row soft-row" data-go="guest-done" style="gap:14px;padding:10px;border-radius:var(--radius-lg);cursor:pointer">${ph(p, { w: 72, h: 72, cls: 'r-md', style: 'width:72px;height:72px' })}<div class="grow"><div class="hl">${String.fromCharCode(65 + i)}) ${n}</div><div class="fn mu">${m}</div><div class="fn t-2" style="margin-top:2px">${c} in</div></div><span class="btn tinted sm" style="width:auto">I'm in</span></div>`).join('')}</div>
  <div class="center" style="margin-top:10px"><span class="btn plain">I can't make it</span></div>
</div>
<div class="safari"><div class="url">${I('lock-simple')}plansy.app/p/fri-dinner</div></div>${hbar()}`);

screen('guest-done', { group: 'core', name: "Guest link: you're in (name optional)", cls: 'plain', audit: [19], simple: true }, () => `
${sbar()}
<div class="main" style="padding-bottom:110px">
  <div class="sb-space"></div>
  <div class="pad row between" style="margin-top:10px">${wordmark(22)}<span class="fn mu">No app needed</span></div>
  <div class="col" style="align-items:center;text-align:center;margin-top:40px">
    <div class="pop" style="width:56px;height:56px;border-radius:28px;background:var(--success);display:grid;place-items:center;color:var(--color-neutral-white);font-size:30px">${IB('check')}</div>
    <div class="dsp" style="margin-top:12px">You're in.</div>
    <div class="bd t-2" style="margin-top:4px">Your pick: Saffron Yard. 5 in so far.</div>
  </div>
  <div class="pad" style="margin-top:30px">
    <div class="hl">Add your name? <span class="mu" style="font-weight:400">Optional</span></div>
    <div class="field soft-row" style="margin-top:10px"><span class="ph-t">So the crew knows it's you</span></div>
    <div class="fn mu" style="margin-top:8px">Amani shares the winner in your group at 6pm. Changed your mind? Open the link again.</div>
  </div>
</div>
<div class="dock on-surface" style="bottom:86px;padding-bottom:12px">${btn('Done', { kind: 'tinted' })}</div>
<div class="safari"><div class="url">${I('lock-simple')}plansy.app/p/fri-dinner</div></div>${hbar()}`);
