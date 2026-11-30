/* Plansy prototype v2: web at 1440 (desktop) and 390 (phone browser). Same structure as the app.
   The guest link at 390 is the core "guest" screen. Content is made up. */
function desk(id, meta, fn) { SCREENS.push({ id, kind: 'desk', group: 'web', ...meta, fn }); }
const webNav = (on = 'home') => `<div class="dnav">${wordmark(28)}<div class="row" style="gap:26px;margin-left:12px">${ACTIVE_TABS.tabs.filter(t => !t.avatar).map(t => `<span class="nl ${on === t.key ? 'on' : ''}">${t.label}</span>`).join('')}</div><span class="grow"></span><div class="search" style="width:360px">${I('magnifying-glass')}Ask Plansy</div>${av('Amani', 36)}</div>`;

desk('web-home', { name: 'Web home at 1440', url: 'plansy.app', audit: [1, 20] }, () => `${webNav('home')}
<div class="dwrap" style="padding-top:32px;padding-bottom:40px">
  <div class="row between" style="align-items:flex-end"><div><div class="lt">${homeTitle()}</div><div class="sb mu" style="margin-top:2px">${I('navigation-arrow')} <b style="color:var(--text);font-weight:600">Westlands</b>, Friday 5 Dec</div></div></div>
  <div style="display:grid;grid-template-columns:1.6fr 1fr;gap:24px;margin-top:22px">
    ${ph('saffron', { w: 700, h: 400, cls: 'r-xl', style: 'height:400px', scrim: true, inner: `<div class="ov" style="left:28px;right:28px;bottom:26px"><div class="sb" style="color:var(--on-photo-2)">Amani's crew · Friday 8:00pm · Saffron Yard is leading</div><div class="lt" style="margin-top:2px">Friday dinner</div><div class="row" style="margin-top:12px;gap:12px">${avStack(CREW, 32, { out: ['Brian'], ring: 'transparent' })}<span class="bd">4 in · picks close 6pm</span><span class="grow"></span>${btn('Pick your spot', { full: false })}</div></div>` })}
    <div class="col" style="gap:12px">
      <div class="t2">Friends went</div>
      ${grp([['Wanjiru', 'Lantern House', '"Best sunset in Westlands."', 'lantern'], ['Brian', "Kiko's Kitchen", 'with Kamau and Otieno', 'kiko'], ['Achieng', 'Mercato Verde', '"Ask for the garden table."', 'mercato'], ['Zara', 'Bean & Bloom', '"Vegan brunch done right."', 'bean']].map(([n, p, q, img]) => li({ avatar: n, title: `<span class="semi">${n}</span> · ${p}`, sub: q, right: ph(img, { w: 44, h: 44, cls: 'thumb r-md', style: 'width:44px;height:44px' }) })), { cls: 'av-rows' }).replace('class="grp av-rows"', 'class="grp av-rows" style="margin:0"')}
    </div>
  </div>
  <div class="row between" style="margin-top:36px"><span class="t2">Tonight near you</span><span class="bd pt">See all</span></div>
  <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:20px;margin-top:14px">${[{ p: 'sundowner', name: 'Afro House Sundowner', meta: 'Lantern House · till 11pm', tagHtml: tag('Live', 'live') }, { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Mercato Verde · Free' }, { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · 12 min' }, { p: 'kiko', name: "Kiko's Kitchen", meta: 'Walk in now · 8 min' }, { p: 'copper', name: 'The Copper Pot', meta: 'Bar · Lavington' }].map(c => pcard({ ...c, w: 205, ratio: 1 })).join('')}</div>
</div>`);

desk('web-place', { name: 'Web place page at 1440', url: 'plansy.app/nairobi/saffron-yard', audit: [2, 8] }, () => `${webNav('explore')}
<div class="dwrap" style="padding-top:28px;padding-bottom:40px">
  <div class="fn mu">Nairobi › Westlands › Restaurants</div>
  <div class="row between" style="margin-top:6px;align-items:flex-end"><div><div class="lt">Saffron Yard ${seal()}</div><div class="bd mu" style="margin-top:2px">Indian grill · Westlands · KSh 2,400 a head · <span class="ok semi">Open</span> till 11pm</div></div><div class="row gap8">${gb('export')}${gb('heart')}</div></div>
  <div style="display:grid;grid-template-columns:2fr 1fr 1fr;grid-template-rows:180px 180px;gap:8px;margin-top:20px;border-radius:var(--radius-xl);overflow:hidden">${ph('saffron', { w: 560, h: 368, cls: '', style: 'grid-row:span 2' })}${ph('saffronFood', { w: 280, h: 180, cls: '' })}${ph('saffronDish', { w: 280, h: 180, cls: '' })}${ph('saffronRoom', { w: 280, h: 180, cls: '' })}${ph('cocktail', { w: 280, h: 180, cls: '' })}</div>
  <div style="display:grid;grid-template-columns:1fr 380px;gap:48px;margin-top:28px">
    <div>
      <div class="row gap12">${avStack(['Wanjiru', 'Brian', 'Kamau'], 32, { ring: 'var(--bg)' })}<span class="bd t-2"><b class="semi" style="color:var(--text)">Wanjiru, Brian</b> and 2 friends have been. "The lamb chops are unreal."</span></div>
      <div style="margin-top:20px">${grp([
        li({ plainIcon: 'star', title: '4.6 friends · 4.4 Plansy · 4.5 Google', sub: '4 friends, 212 takes, Google live', chev: true }),
        li({ plainIcon: 'warning-circle', title: 'Peanuts: 18 nut-free dishes', sub: '6 contain nuts · allergy info from the venue, 24 Nov', chev: true }),
        li({ plainIcon: 'book-open-text', title: 'Menu', value: '42 dishes', chev: true }),
      ], { cls: 'ico-rows', foot: 'Hours checked 2 days ago. Verified by the venue.' }).replace('class="grp ico-rows"', 'class="grp ico-rows" style="margin:0"')}</div>
    </div>
    <div class="grp" style="margin:0;padding:22px;align-self:start;box-shadow:var(--shadow-md)">
      <div class="t3">Friday dinner is on</div><div class="sb mu" style="margin-top:2px">Pitch it to Amani's crew, or book just for you.</div>
      <div style="margin-top:16px">${btn('Pitch to Friday dinner')}</div>
      <div class="center">${btn('Book a table for me', { kind: 'plain', full: false })}</div>
      <div class="fn mu center">Books by WhatsApp · replies in about 20 min · no deposit</div>
    </div>
  </div>
</div>`);

desk('web-guest', { name: 'Web guest link at 1440 (one tap)', url: 'plansy.app/p/fri-dinner', audit: [19] }, () => `
<div class="row between" style="padding:18px 48px">${wordmark(26)}<span class="fn mu">No app needed</span></div>
<div class="dcol" style="padding-top:6px;padding-bottom:40px">
  ${ph('saffron', { w: 680, h: 330, cls: 'r-xl', style: 'height:320px', scrim: true, inner: `<div class="ov" style="left:24px;bottom:22px"><div class="row gap8">${av('Amani', 28)}<span class="sb" style="color:var(--on-photo-2)">Amani's plan</span></div><div class="lt" style="margin-top:6px">Dinner, Friday 8pm</div><div class="bd" style="color:var(--on-photo-2)">Westlands · 4 in so far</div></div>` })}
  <div class="t2" style="margin-top:28px">Which works for you?</div><div class="bd mu" style="margin-top:2px">One tap. You're in, and that's your pick.</div>
  <div class="col gap12" style="margin-top:16px">${OPTS.slice(0, 2).map(([p, n, m, c], i) => `<div class="row soft-row" style="gap:16px;padding:12px;border-radius:var(--radius-lg)">${ph(p, { w: 80, h: 80, cls: 'r-md', style: 'width:80px;height:80px' })}<div class="grow"><div class="hl">${String.fromCharCode(65 + i)}) ${n}</div><div class="sb mu">${m} · ${c} in</div></div>${btn("I'm in", { kind: 'tinted', full: false })}</div>`).join('')}</div>
  <div class="center" style="margin-top:12px">${btn("I can't make it", { kind: 'plain', full: false })}</div>
</div>`);

/* ---------- 390: phone browser ---------- */
const mwebTop = () => `<div style="position:absolute;top:54px;left:0;right:0;height:52px;display:flex;align-items:center;gap:10px;padding:0 16px;z-index:60;background:var(--bg)">${wordmark(22)}<span class="grow"></span>${gb('magnifying-glass')}${meBtn()}</div>`;
screen('web-home-390', { group: 'web', name: 'Web home at 390', audit: [1, 20] }, () => `
${sbar()}${mwebTop()}
<div class="main" style="padding-bottom:110px">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="pad" style="margin-top:8px"><div class="t1">${homeTitle()}</div><div class="sb mu">Westlands, Friday 5 Dec</div></div>
  <div class="pad" style="margin-top:14px">${ph('saffron', { w: 361, h: 400, cls: 'r-xl', style: 'height:390px', scrim: true, inner: `<div class="ov" style="bottom:16px"><div class="fn" style="color:var(--on-photo-2)">Amani's crew · Friday 8:00pm</div><div class="t1">Friday dinner</div><div class="sb" style="color:var(--on-photo-2)">Saffron Yard is leading</div><div class="row" style="margin-top:10px;gap:10px">${avStack(CREW, 26, { out: ['Brian'], ring: 'transparent' })}<span class="sb semi">4 in · picks close 6pm</span></div>${btn('Pick your spot', { style: 'margin-top:14px' })}</div>` })}</div>
  ${shelfHead('Tonight near you')}
  <div class="hs">${[{ p: 'sundowner', name: 'Afro House Sundowner', meta: 'Lantern House · till 11pm', tagHtml: tag('Live', 'live') }, { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Mercato Verde · Free' }, { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails' }].map(c => pcard({ ...c, w: 156 })).join('')}</div>
</div>
<div class="safari"><div class="url">${I('lock-simple')}plansy.app</div></div>${hbar()}`);

screen('web-place-390', { group: 'web', name: 'Web place page at 390', cls: 'plain', audit: [8] }, () => `
${sbar()}${mwebTop()}
<div class="main" style="padding-bottom:220px">
  <div class="sb-space"></div><div style="height:52px"></div>
  ${ph('saffron', { w: 393, h: 300, cls: '', style: 'height:280px', inner: `<div class="ov" style="bottom:14px"><div class="dots"><span class="on"></span><span></span><span></span><span></span></div></div>` })}
  <div class="pad" style="margin-top:14px"><div class="t1">Saffron Yard ${seal()}</div><div class="sb mu">Indian grill · Westlands · KSh 2,400 a head</div>
  <div class="row" style="margin-top:12px;gap:10px">${avStack(['Wanjiru', 'Brian', 'Kamau'], 28, { ring: 'var(--surface)' })}<span class="sb t-2 grow"><b class="semi" style="color:var(--text)">Wanjiru, Brian</b> and 2 friends have been.</span></div></div>
  <div style="margin-top:16px">${grp([
    li({ plainIcon: 'star', title: '4.6 friends · 4.5 Google', chev: true }),
    li({ plainIcon: 'warning-circle', title: 'Peanuts: 18 nut-free dishes', chev: true }),
  ], { cls: 'ico-rows' })}</div>
</div>
<div class="dock on-surface" style="bottom:86px;padding-bottom:10px">${btn('Pitch to Friday dinner')}${btn('Book a table for me', { kind: 'plain' })}</div>
<div class="safari"><div class="url">${I('lock-simple')}plansy.app/nairobi/saffron-yard</div></div>${hbar()}`);
