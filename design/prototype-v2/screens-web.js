/* Plansy prototype v2: web at 1440 (desktop) and 390 (phone browser). Same structure as the app.
   The guest link at 390 is the core "guest" screen. Content is made up. */
function desk(id, meta, fn) { SCREENS.push({ id, kind: 'desk', group: 'web', ...meta, fn }); }
const webNav = (on = 'home') => `<div class="dnav">${wordmark(28)}<div class="row" style="gap:26px;margin-left:12px">${ACTIVE_TABS.tabs.filter(t => !t.avatar).map(t => `<span class="nl ${on === t.key ? 'on' : ''}">${t.label}</span>`).join('')}</div><span class="grow"></span><div class="search" style="width:360px">${I('magnifying-glass')}Ask Plansy</div>${av('Amani', 36)}</div>`;

desk('web-home', { name: 'Web home at 1440', url: 'plansy.app', audit: [1, 20] }, () => `${webNav('home')}
<div class="dwrap" style="padding-top:32px;padding-bottom:40px">
  <div class="row between" style="align-items:flex-end"><div><div class="lt">${homeTitle()}</div><div class="sb mu" style="margin-top:2px">${I('navigation-arrow')} <b style="color:var(--text);font-weight:600">Westlands</b>, Friday 5 Dec</div></div></div>
  <div style="display:grid;grid-template-columns:1.6fr 1fr;gap:24px;margin-top:22px">
    ${ph('saffron', { w: 700, h: 400, cls: 'r-xl', style: 'height:400px', scrim: true, inner: `<div class="ov" style="left:28px;right:28px;bottom:26px"><div class="sb" style="color:var(--on-photo-2)">Amani's crew · Friday 8:00pm · Saffron Yard is leading</div><div class="lt" style="margin-top:2px">Friday dinner</div><div class="row" style="margin-top:12px;gap:12px">${avStack(CREW, 32, { out: ['Brian'], ring: 'transparent' })}<span class="bd">4 in · picks close in 2h 18m</span><span class="grow"></span>${btn('Pick your spot', { full: false })}</div></div>` })}
    <div class="col" style="gap:12px">
      <div class="t2">Friends went</div>
      ${grp([['Wanjiru', 'Lantern House', '"Best sunset in Westlands."', 'lantern'], ['Brian', "Kiko's Kitchen", 'with Kamau and Otieno', 'kiko'], ['Achieng', 'Mercato Verde', '"Ask for the garden table."', 'mercato'], ['Zara', 'Bean & Bloom', '"Vegan brunch done right."', 'bean']].map(([n, p, q, img], i) => li({ avatar: n, title: `<span class="semi">${n}</span> · ${p}`, sub: `${q} · <span class="ok">${IF('seal-check')} ${['Booked with Plansy', 'Visited', 'Visited', 'Verified receipt'][i]}</span>`, right: ph(img, { w: 44, h: 44, cls: 'thumb r-md', style: 'width:44px;height:44px' }) })), { cls: 'av-rows' }).replace('class="grp av-rows"', 'class="grp av-rows" style="margin:0"')}
    </div>
  </div>
  <div class="row between" style="margin-top:36px"><span class="t2">Tonight near you</span><span class="bd pt">See all</span></div>
  <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:20px;margin-top:14px">${[{ p: 'sundowner', name: 'Afro House Sundowner', meta: 'Lantern House · till 11pm', tagHtml: tag('Live', 'live'), sub: `<div class="fn t-2">KSh 1,500 · 9 min · 18+</div>${freshLine('Mookh', '2h ago', { icon: 'ticket' })}` }, { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Mercato Verde · Free', sub: `<div class="fn t-2">Free · Achieng going</div>${freshLine('The venue', 'today', { icon: 'seal-check' })}` }, { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · 12 min', sub: `<div class="fn t-2">${srcRating('4.7', 'Plansy')} · KSh 2k · 18+</div>${freshLine('Hours by venue', '3d ago', { icon: 'seal-check' })}` }, { p: 'kiko', name: "Kiko's Kitchen", meta: 'Walk in now · 8 min', sub: `<div class="fn t-2">${srcRating('4.5', 'Google')} · KSh 900</div>${freshLine('Google live', 'now', { icon: 'globe-simple' })}` }, { p: 'copper', name: 'The Copper Pot', meta: 'Bar · Lavington', sub: `<div class="fn t-2">${vLabel('verified')} · KSh 1,500 · 18+</div>${freshLine('Venue', 'today', { icon: 'seal-check' })}` }].map(c => pcard({ ...c, w: 205, ratio: 1 })).join('')}</div>
</div>`);

desk('web-place', { name: 'Web place page at 1440', url: 'plansy.app/nairobi/saffron-yard', audit: [2, 8] }, () => `${webNav('explore')}
<div class="dwrap" style="padding-top:24px;padding-bottom:40px">
  <div class="fn mu">Nairobi › Westlands › Restaurants</div>
  <div class="row between" style="margin-top:6px;align-items:flex-end"><div><div class="row gap12"><span class="lt">Saffron Yard ${seal()}</span><span data-go="buzz">${buzz('90+ mentions this week', false)}</span></div><div class="bd mu" style="margin-top:2px">Indian grill · Westlands · KSh 2,400 a head · Woodvale Grove · 9 min drive</div>
    ${factBadges([factBadge('Claimed', { icon: 'seal-check', k: 'pri' }), factBadge('Open till 11pm', { icon: 'clock', k: 'ok' }), factBadge('Halal', { icon: 'check-circle' }), factBadge('Walk-in friendly', { icon: 'door-open', fill: false }), factBadge('Night Safe', { icon: 'shield-check', fill: false })], 'margin-top:10px')}</div>
    <div class="row gap8">${btn('Save', { kind: 'tinted sm', full: false, icon: 'bookmark-simple' })}${btn('Write a Take', { kind: 'tinted sm', full: false, icon: 'pencil-simple-line' })}${btn('Directions', { kind: 'tinted sm', full: false, icon: 'navigation-arrow' })}${gb('export')}</div></div>
  <div style="display:grid;grid-template-columns:2fr 1fr 1fr;grid-template-rows:150px 150px;gap:8px;margin-top:18px;border-radius:var(--radius-xl);overflow:hidden">${ph('saffron', { w: 560, h: 308, cls: '', style: 'grid-row:span 2', inner: `<div class="tl" style="top:auto;bottom:12px">${tag(`${IF('camera')} By the venue · 24 photos`, 'glass')}</div>` })}${ph('saffronFood', { w: 280, h: 150, cls: '' })}${ph('saffronDish', { w: 280, h: 150, cls: '' })}${ph('saffronRoom', { w: 280, h: 150, cls: '' })}${ph('cocktail', { w: 280, h: 150, cls: '' })}</div>
  <div style="display:grid;grid-template-columns:1fr 380px;gap:48px;margin-top:22px">
    <div>
      ${pageTabs([['Overview'], ['Menu', 42], ['Takes', 32], ['Events', 2]], 0, 'padding:0')}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:18px">
        <div>
          ${ratingCells([['4.6', 'Friends', '4 went'], ['4.8', 'Plansy', '32 Takes'], ['4.5', 'Google', '1.2k']], 'margin:0')}
          <div style="margin-top:8px">${freshLine('Hours confirmed by the venue 3 days ago', 'Google rating live', { icon: 'seal-check' })}</div>
          <div class="row gap12" style="margin-top:18px">${avStack(['Wanjiru', 'Brian', 'Kamau'], 32, { ring: 'var(--bg)' })}<span class="sb t-2"><b class="semi" style="color:var(--text)">Wanjiru, Brian</b> and 2 friends went</span></div>
          <div class="sb" style="margin-top:8px">"The lamb chops are unreal. Ask for the window table." <span class="mu">Wanjiru · ${starRow(5, 11)} · <span class="ok">${IF('seal-check')} Booked with Plansy</span></span></div>
          <div class="hl" style="margin-top:18px">What Takes say</div>
          <div class="tk-chips" style="margin-top:8px">${[['Lamb chops', 14], ['Live band', 9], ['Good for groups', 8], ['Great value', 6], ['Slow at first', 3]].map(([t, n]) => `<span>${t} <b>${n}</b></span>`).join('')}</div>
        </div>
        <div>
          ${grp([
            li({ plainIcon: 'clock', title: '<span class="ok semi">Open now</span> · till 11pm', sub: 'Fri – Sat till 11pm · Sun till 9pm', chev: true }),
            li({ plainIcon: 'warning-circle', title: '18 nut-free dishes', sub: '6 with peanuts · venue, 24 Nov', chev: true }),
            li({ plainIcon: 'shield-check', title: 'Night Safe', sub: 'Door security · lit parking', chev: true }),
            li({ plainIcon: 'wheelchair', title: 'Step-free entrance', sub: 'Parking for 20 cars' }),
          ], { cls: 'ico-rows' }).replace('class="grp ico-rows"', 'class="grp ico-rows" style="margin:0"')}
          <div class="row between" style="margin-top:12px"><span class="fn mu">${I('flag')} <span class="pt semi">Report a problem</span></span><span class="fn mu">Facts: venue (claimed 12 Oct), Overture, OSM</span></div>
        </div>
      </div>
    </div>
    <div class="grp" style="margin:0;padding:22px;align-self:start;box-shadow:var(--shadow-md)">
      <div class="t3">Friday dinner is on</div><div class="sb mu" style="margin-top:2px">Pitch it to Amani's crew, or book just for you.</div>
      <div class="row" style="margin-top:12px;gap:8px">${avStack(CREW, 26, { out: ['Brian'], ring: 'var(--surface)' })}<span class="fn t-2">4 in · picks close 6pm</span></div>
      <div style="margin-top:16px">${btn('Pitch to Friday dinner')}</div>
      <div class="center">${btn('Book a table for me', { kind: 'plain', full: false })}</div>
      <div class="row gap8" style="margin-top:8px;padding-top:12px;box-shadow:inset 0 .5px 0 var(--hair)">${IF('whatsapp-logo', 'ok')}<span class="fn t-2 grow">Books on WhatsApp · usually replies in 15 min · no deposit</span></div>
      <div class="minimap" style="margin-top:12px;height:110px">${mapArt()}<div class="pin on" style="left:50%;top:62%"><div class="pb"><img src="${photoURL('saffron', 22, 22)}" alt="">Saffron Yard</div></div></div>
      <div class="fn mu" style="margin-top:6px">Woodvale Grove, Westlands · Bolt · Uber · Maps</div>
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
  <div class="hs">${[{ p: 'sundowner', name: 'Afro House Sundowner', meta: 'Lantern House · till 11pm', tagHtml: tag('Live', 'live'), sub: `<div class="fn t-2">KSh 1,500 · 9 min · 18+</div>${freshLine('Mookh', '2h ago', { icon: 'ticket' })}` }, { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Mercato Verde · Free', sub: `<div class="fn t-2">Free · Achieng going</div>${freshLine('The venue', 'today', { icon: 'seal-check' })}` }, { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails', sub: `<div class="fn t-2">${srcRating('4.7', 'Plansy')} · KSh 2k · 18+</div>${freshLine('Hours by venue', '3d ago', { icon: 'seal-check' })}` }].map(c => pcard({ ...c, w: 156 })).join('')}</div>
</div>
<div class="safari"><div class="url">${I('lock-simple')}plansy.app</div></div>${hbar()}`);

screen('web-place-390', { group: 'web', name: 'Web place page at 390', cls: 'plain', audit: [8] }, () => `
${sbar()}${mwebTop()}
<div class="main" style="padding-bottom:220px">
  <div class="sb-space"></div><div style="height:52px"></div>
  ${ph('saffron', { w: 393, h: 260, cls: '', style: 'height:230px', inner: `<div class="ov" style="bottom:14px"><div class="dots"><span class="on"></span><span></span><span></span><span></span></div></div><div class="tr" style="top:auto;bottom:10px">${tag('1 of 24', 'glass')}</div>` })}
  ${placeBody()}
</div>
<div class="dock on-surface" style="bottom:86px;padding-bottom:10px">${btn('Pitch to Friday dinner')}</div>
<div class="safari"><div class="url">${I('lock-simple')}plansy.app/nairobi/saffron-yard</div></div>${hbar()}`);
