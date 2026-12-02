/* Plansy prototype v2: Onboarding extras and discovery: taste, allergies, permissions, search, filters, feed pages, Right Now, menu, reviews, event page, saves.
   Group 'discover'. iOS 26 frames unless desk(). Content is made up. */
(() => {
  /* ---------- small parts (scoped to this file) ---------- */
  const bd = (t, k = '', icon = '') => `<span class="dz-b ${k}">${icon ? IF(icon) : ''}${t}</span>`;
  const B = {
    claimed: () => bd('Claimed', 'pr', 'seal-check'),
    verified: () => bd('Verified visit', 'ok', 'check-circle'),
    infoOk: () => bd('Info Verified', 'ok', 'seal-check'),
    halal: () => bd('Halal certified', '', 'certificate'),
    adult: () => bd('18+', 'ink'),
    fresh: () => bd('New', 'pr', 'sparkle'),
    live: (t = 'Live now') => bd(t, 'live'),
    deal: t => bd(t, 'wn', 'tag'),
    fast: (t = 'Selling fast') => bd(t, 'er', 'lightning'),
    buzz: t => bd(t, 'pr', 'trend-up'),
    walk: () => bd('Walk-ins welcome', '', 'door-open'),
    wa: () => bd('Books by WhatsApp', '', 'whatsapp-logo'),
    free: () => bd('Free entry', 'ok'),
    veg: () => bd('Vegetarian', 'ok', 'leaf'),
  };
  const badges = list => `<div class="dz-badges">${list.join('')}</div>`;
  const rate = parts => `<div class="dz-rate">${IF('star')}${parts.map(([n, src, c]) => `<b>${n}</b> ${src}${c ? ` <span class="mu">(${c})</span>` : ''}`).join(' <span class="mu">·</span> ')}</div>`;
  const fresh = (t, icon = 'clock-counter-clockwise') => `<div class="dz-fresh">${I(icon)}<span class="ell">${t}</span></div>`;
  const friends = (names, t, s = 20) => `<div class="dz-fr">${avStack(names, s, { ring: 'var(--surface)' })}<span class="ell">${t}</span></div>`;
  const status = (k, a, b) => `<span class="${k} semi">${a}</span> <span class="t-2">${b}</span>`;
  const stars = (n, size = 14) => `<span class="dz-stars" style="font-size:${size}px">${[1, 2, 3, 4, 5].map(i => i <= n ? IF('star') : (i - 0.5 <= n ? IF('star-half') : IF('star', 'off'))).join('')}</span>`;
  const save = (on = false) => `<span class="dz-save ${on ? 'on' : ''}">${on ? IF('bookmark-simple') : I('bookmark-simple')}</span>`;
  const steps = (n, of = 4) => `<div class="dz-steps">${Array.from({ length: of }, (_, i) => `<span class="${i < n ? 'on' : ''}"></span>`).join('')}</div>`;
  const obNav = (back, n) => `${sbar()}<div class="nav">${gb('caret-left', back)}<span class="sp"></span><span class="fn mu" style="margin-right:6px">${n} of 4</span>${btn('Skip', { kind: 'plain', full: false, go: 'tonight' })}</div>`;

  /* made-up venues with full detail */
  const V = {
    lantern: { p: 'lantern', name: 'Lantern House', claimed: 1, kind: 'Rooftop grill', area: 'Westlands', price: 'KSh 1,800', st: status('ok', 'Open', 'till 12am'), travel: '6 min drive', rate: [['4.6', 'Google', '840'], ['4.8', 'Plansy', '32 Takes']], b: [B.claimed(), B.halal(), B.buzz('60+ mentions')], fr: [['Wanjiru', 'Kamau', 'Zara'], '<b>Wanjiru</b> and 2 friends saved this'], fresh: 'Hours checked by venue · 3 days ago' },
    kanzi: { p: 'kanzi', name: 'Kanzi Rooftop', kind: 'Cocktails', area: 'Kilimani', price: 'KSh 2,000', st: status('ok', 'Open', 'till 2am'), travel: '12 min drive', rate: [['4.3', 'Google', '512'], ['4.5', 'Plansy', '48 Takes']], b: [B.adult(), B.deal('2 for 1 till 7pm'), B.buzz('150+ mentions')], fr: [['Zara', 'Dev'], '<b>Zara</b> and Dev went last week'], fresh: 'Hours from Google · checked yesterday' },
    skyline: { p: 'skyline', name: 'Skyline Terrace', kind: 'Grill and shisha', area: 'Westlands', price: 'KSh 1,600', st: status('wn', 'Hours not confirmed', '· call first'), travel: '8 min drive', rate: [['4.1', 'Google', '390'], ['4.0', 'Plansy', '11 Takes']], b: [B.adult(), B.wa()], fr: null, fresh: 'Hours from third-party data · 41 days ago, may be out of date', warn: 1 },
    nightjar: { p: 'cocktail', name: 'Nightjar Lounge', kind: 'Cocktail bar', area: 'CBD', price: 'KSh 2,200', st: status('ok', 'Open', 'till 1am'), travel: '18 min drive', rate: [['4.7', 'Plansy', '9 Takes']], b: [B.fresh(), B.adult()], fr: [['Brian'], '<b>Brian</b> wants to go'], fresh: 'Opened Fri · listed by the venue' },
    saffron: { p: 'saffron', name: 'Saffron Yard', claimed: 1, kind: 'Indian grill', area: 'Westlands', price: 'KSh 2,400', st: status('ok', 'Open', 'till 11pm'), travel: '9 min drive', rate: [['4.5', 'Google', '1,210'], ['4.4', 'Plansy', '212 Takes']], b: [B.claimed(), B.halal(), B.infoOk()], fr: [['Wanjiru', 'Brian', 'Kamau'], '<b>Wanjiru, Brian</b> and Kamau have been'], fresh: 'Hours and menu checked by venue · 2 days ago' },
  };
  const rrow = (v, { go = 'place', saved = false, extra = '' } = {}) => `<div class="dz-row" data-go="${go}">
    ${ph(v.p, { w: 84, h: 132, cls: 'r-md', style: 'width:84px;height:132px' })}
    <div class="grow">
      <div class="row between" style="align-items:flex-start;gap:8px"><div class="hl ell">${v.name}${v.claimed ? ' ' + seal() : ''}</div>${save(saved)}</div>
      <div class="fn mu ell">${v.kind} · ${v.area}</div>
      <div class="fn t-2 ell">${v.price} a head · ${v.travel}</div>
      <div class="fn ell" style="margin-top:2px">${v.st}</div>
      ${rate(v.rate.map(([n, s, c]) => [n, s, s === 'Google' ? '' : c]))}
      ${badges(v.b)}
      ${v.fr ? friends(...v.fr) : ''}
      ${extra}
      ${fresh(v.fresh, v.warn ? 'warning' : 'clock-counter-clockwise').replace('dz-fresh', v.warn ? 'dz-fresh wn' : 'dz-fresh')}
    </div></div>`;

  /* ================= persona (onboarding extra 1 of 4) ================= */
screen('persona', { group: 'discover', name: 'Persona start: who you are, budget, area (3 taps, skippable)', cls: 'plain' }, () => `
${obNav('code', 1)}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="pad">${steps(1)}
    <div class="t1" style="margin-top:14px">Your nights out</div>
    <div class="sb t-2" style="margin-top:4px">Three taps so Tilly picks better from day one. Skip any of them.</div>
  </div>
  <div class="dz-q pad"><span class="hl">Which sounds like you?</span><span class="fn mu">Tap 1</span></div>
  <div class="dz-cards pad">${[
    ['calendar-check', 'The planner', 'I get the crew out', 1], ['fork-knife', 'The foodie', "It's about the food"],
    ['moon-stars', 'The night owl', 'Drinks, music, late'], ['smiley', 'Easy-going', 'I go where the group goes'],
  ].map(([ic, t, s, on]) => `<div class="dz-pc ${on ? 'on' : ''}">${on ? `<span class="ck">${IB('check')}</span>` : ''}<span class="pi">${I(ic)}</span><div class="hl">${t}</div><div class="fn mu">${s}</div></div>`).join('')}</div>
  <div class="dz-q pad"><span class="hl">Usual spend a head</span><span class="fn mu">Tap 2</span></div>
  <div class="seg dz-seg"><div>Under 1k</div><div class="on">1k – 2.5k</div><div>2.5k – 4k</div><div>4k+</div></div>
  <div class="fn mu pad" style="margin-top:6px">KSh, food and drinks, before the tip.</div>
  <div class="dz-q pad"><span class="hl">Where you go out most</span><span class="fn mu">Tap 3</span></div>
  <div class="chips" style="flex-wrap:wrap">${[['Westlands', 1], ['Kilimani'], ['Lavington'], ['CBD'], ['Karen'], ['Kileleshwa'], ['Somewhere else']].map(([t, on]) => `<span class="chip ${on ? 'on' : ''}">${on ? I('check') : ''}${t}</span>`).join('')}</div>
</div>
${dock(btn('Continue', { go: 'allergies' }), 'Only you see this. Change it any time in Me › Preferences.')}${hbar()}`);

  /* ================= allergies ================= */
  const ALG = [['🥜', 'Peanuts', 1], ['🌰', 'Tree nuts'], ['🌾', 'Gluten'], ['🥛', 'Dairy'], ['🥚', 'Eggs'], ['🦐', 'Shellfish', 1], ['🐟', 'Fish'], ['🫘', 'Soy'], ['🥯', 'Sesame'], ['🌭', 'Mustard'], ['➕', 'Other'], ['✋', 'None']];
screen('allergies', { group: 'discover', name: 'Allergies: allergen tiles, "none", severity', cls: 'plain' }, () => `
${obNav('persona', 2)}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="pad">${steps(2)}
    <div class="t1" style="margin-top:14px">Any food allergies?</div>
    <div class="sb t-2" style="margin-top:4px">Tilly hides dishes and places that aren't safe for you, and warns when a venue hasn't confirmed.</div>
  </div>
  <div class="dz-tiles pad" style="margin-top:18px">${ALG.map(([e, t, on]) => `<div class="dz-tile ${on ? 'on' : ''} ${t === 'None' ? 'none' : ''}">${on ? `<span class="ck">${IB('check')}</span>` : ''}<span class="em">${e}</span><span>${t}</span></div>`).join('')}</div>
  <div class="dz-q pad" style="margin-top:22px"><span class="hl">How careful should Tilly be?</span></div>
  <div class="dz-list">${[['🥜', 'Peanuts', 'Hide places that can\'t confirm, even traces', 1], ['🦐', 'Shellfish', 'Hide dishes with it, show the place', 0]].map(([e, t, s, sev]) => `<div class="dz-sev"><span class="em">${e}</span><div class="grow"><div class="hl">${t}</div><div class="fn mu">${s}</div></div><div class="dz-mseg"><span class="${sev ? '' : 'on'}">Avoid</span><span class="${sev ? 'on er' : ''}">Severe</span></div></div>`).join('')}</div>
</div>
${dock(btn('Continue', { go: 'diet' }), `${I('lock-simple')} Health data: kept on your account only. Friends see "someone avoids nuts", never your name. Delete it any time.`)}${hbar()}`);

  /* ================= diet and faith ================= */
screen('diet', { group: 'discover', name: 'Diet and faith: halal, vegetarian, no alcohol', cls: 'plain' }, () => {
    const sec = (h, items) => `<div class="dz-q pad"><span class="hl">${h}</span></div><div class="chips" style="flex-wrap:wrap">${items.map(([t, ic, on]) => `<span class="chip ${on ? 'on' : ''}">${on ? I('check') : I(ic)}${t}</span>`).join('')}</div>`;
    return `
${obNav('allergies', 3)}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="pad">${steps(3)}
    <div class="t1" style="margin-top:14px">Diet and faith</div>
    <div class="sb t-2" style="margin-top:4px">Pick what you always keep to. Tilly only suggests places that fit.</div>
  </div>
  ${sec('Faith', [['Halal', 'moon-stars', 1], ['No pork', 'prohibit'], ['Kosher', 'star-of-david'], ['Jain', 'flower-lotus']])}
  <div class="dz-list" style="margin-top:12px">
    <div class="dz-sev"><span class="pi">${I('certificate')}</span><div class="grow"><div class="hl">How strict on halal?</div><div class="fn mu">Certified: the venue showed a certificate.</div></div></div>
    <div class="seg dz-seg" style="margin:0 12px 12px"><div class="on">Certified only</div><div>Halal options are fine</div></div>
  </div>
  ${sec('Food', [['Vegetarian', 'leaf'], ['Vegan', 'plant'], ['Pescatarian', 'fish'], ['Gluten-free', 'grains-slash'], ['Low spice', 'pepper']])}
  ${sec('Drinks', [['No alcohol', 'prohibit', 1], ['Alcohol-free places only', 'beer-bottle']])}
  <div class="dz-note pr pad" style="margin:18px 16px 0"><span>${I('map-pin')}</span><div><b>In Westlands:</b> 46 halal-certified places, 31 with good alcohol-free drinks.</div></div>
</div>
${dock(btn('Continue', { go: 'taste' }), "Your crew sees \"someone eats halal\", not who.")}${hbar()}`;
  });

  /* ================= taste picks ================= */
screen('taste', { group: 'discover', name: 'Taste picks: food and going-out tiles, pick 3', cls: 'plain' }, () => {
    const tile = ([p, t, on]) => `<div class="dz-ptile ${on ? 'on' : ''}">${ph(p, { w: 114, h: 100, cls: 'r-lg', scrim: true, style: 'width:100%;height:100px', inner: `<div class="ov" style="left:10px;right:8px;bottom:8px"><div class="lb">${t}</div></div>${on ? `<span class="ck">${IB('check')}</span>` : ''}` })}</div>`;
    return `
${obNav('diet', 4)}
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="pad">${steps(4)}
    <div class="row between" style="margin-top:14px;align-items:flex-end"><div class="t1">What do you love?</div><span class="dz-count">${IF('check-circle')} 3 picked</span></div>
    <div class="sb t-2" style="margin-top:4px">Pick 3 or more. Your Today feed starts here.</div>
  </div>
  <div class="dz-q pad"><span class="hl">Food</span></div>
  <div class="dz-tiles three pad">${[['ember', 'Nyama choma', 1], ['saffronFood', 'Indian'], ['mercato', 'Italian'], ['kiko', 'Street food', 1], ['thornhill', 'Brunch'], ['bean', 'Coffee']].map(tile).join('')}</div>
  <div class="dz-q pad"><span class="hl">Going out</span></div>
  <div class="dz-tiles three pad">${[['lantern2', 'Rooftops', 1], ['cocktail', 'Cocktails'], ['jazz', 'Live music'], ['salsa', 'Dancing'], ['openmic', 'Comedy'], ['copper', 'Bars']].map(tile).join('')}</div>
</div>
${dock(btn('Show me tonight', { go: 'tonight' }), 'Tilly learns from what you save and rate. Edit in Me › Taste.')}${hbar()}`;
  });

  /* ================= location permission in context ================= */
screen('perm-location', { group: 'discover', name: 'Location permission, asked on the first tap of Near me', cls: 'plain' }, () => `
${sbar()}<div class="nav">${gb('x', 'explore')}<span class="sp"></span></div>
<div class="main no-tabs">
  <div class="sb-space"></div><div style="height:56px"></div>
  <div class="pad"><div class="dz-mapbox">${mapArt()}
    ${[[96, 64, 'saffron', '6 min'], [262, 52, 'kanzi', '12 min'], [300, 132, 'kiko', '4 min'], [70, 140, 'lantern', '9 min']].map(([x, y, p, t]) => `<div class="pin" style="left:${x}px;top:${y}px"><div class="pb"><img src="${photoURL(p, 22, 22)}" alt="">${t}</div></div>`).join('')}
    <div class="me-dot" style="left:172px;top:96px"></div>
    <div class="dz-maptag">${I('hand-tap')} You tapped <b>Near me</b></div></div></div>
  <div class="pad" style="margin-top:18px"><div class="t2">See what's near you</div>
    <div class="sb t-2" style="margin-top:4px">Plansy uses your location to show what's open around you and how long it takes to get there.</div></div>
  <div style="margin-top:16px">${grp([
    li({ icon: 'navigation-arrow', title: 'Only while the app is open', sub: 'For distance, travel time and Right Now.' }),
    li({ icon: 'eye-slash', iconBg: 'var(--text-2)', title: 'Friends never see it', sub: 'Unless you share your live spot on a plan night.' }),
    li({ icon: 'clock-counter-clockwise', iconBg: 'var(--text-2)', title: 'No history kept', sub: 'We use where you are now, not a trail of where you went.' }),
    li({ icon: 'shield-check', iconBg: 'var(--success)', title: 'Your right to say no', sub: 'Kenya Data Protection Act: switch it off or delete it any time in Me › Privacy.' }),
  ], { cls: 'ico-rows dz-perm' })}</div>
</div>
${dock(btn('Allow while using the app', { go: 'right-now' }) + btn('Not now', { kind: 'plain', go: 'explore' }), 'Your phone asks next. Not now: pick an area by hand.')}${hbar()}`);

  /* ================= search results ================= */
screen('search', { group: 'discover', name: 'Search results: list or map, rows with badges' }, () => `
${sbar()}
<div class="dz-top">
  <div class="row gap8 pad"><div class="search filled grow">${I('magnifying-glass')}<span class="ell">rooftop</span><span class="mic mu">${IF('x-circle')}</span></div><span class="sb pt" data-go="explore">Cancel</span></div>
  <div class="chips" style="margin-top:10px">${[['Filters · 2', 'sliders-horizontal', 'filters', 1], ['Open now', '', '', 1], ['Under KSh 2,500', '', '', 1], ['Halal'], ['Bookable'], ['Live music']].map(([t, ic, go, on]) => `<span class="chip sm ${on ? 'on' : ''}" ${go ? `data-go="${go}"` : ''}>${ic ? I(ic) : ''}${t}</span>`).join('')}</div>
  <div class="row between pad" style="margin-top:10px"><span class="fn mu"><b class="t-2">24 places</b> · best match ${I('caret-down')}</span><div class="dz-tog"><span class="on">${I('list')}List</span><span>${I('map-trifold')}Map</span></div></div>
</div>
<div class="main" style="padding-top:196px">
  <div class="dz-list">${rrow(V.lantern)}${rrow(V.kanzi, { saved: true })}${rrow(V.skyline)}${rrow(V.nightjar)}</div>
  <div class="fn mu pad center" style="margin-top:14px">Ratings show their source. Places with hours we can't confirm come after open ones.</div>
</div>${tabbar('explore')}${hbar()}`);

  /* ================= filters sheet ================= */
screen('filters', { group: 'discover', name: 'Filters sheet: every filter' }, () => {
    const chipRow = items => `<div class="chips" style="flex-wrap:wrap">${items.map(([t, on, ic]) => `<span class="chip sm ${on ? 'on' : ''}">${ic ? I(ic) : ''}${t}</span>`).join('')}</div>`;
    const h = (t, r = '') => `<div class="dz-fh"><span class="hl">${t}</span>${r}</div>`;
    return `
<div class="behind" style="transform:scale(.93) translateY(8px);border-radius:44px;overflow:hidden;background:var(--bg)">${mapArt()}</div>${sbar(true)}
<div class="sheet grouped" style="top:62px">
  <div class="grab"></div>
  <div class="sheet-h">${btn('Reset', { kind: 'plain', full: false })}<span class="ttl">Filters</span><div class="gb" data-go="search">${I('x')}</div></div>
  <div class="dz-fscroll">
    ${grp([li({ plainIcon: 'clock', title: 'Open now', sw: true }), li({ plainIcon: 'calendar-blank', title: 'Or open at', value: 'Fri 8:00pm', chev: true })], { cls: 'ico-rows' })}
    ${h('Price a head', '<span class="fn mu">KSh</span>')}${chipRow([['Any'], ['Under 1k'], ['1k – 2.5k', 1], ['2.5k – 4k'], ['4k+']])}
    ${h('Distance', '<span class="fn pt semi">Up to 15 min</span>')}
    <div class="pad"><div class="dz-slider"><span class="fill" style="width:46%"></span><span class="knob" style="left:46%"></span></div><div class="row between fn mu" style="margin-top:6px"><span>${I('person-simple-walk')} Walk</span><span>10 min</span><span>20 min</span><span>${I('car')} 30+ min</span></div></div>
    ${h('Allergies')}
    ${grp([`<div class="li"><span class="ico" style="background:var(--success)">${IF('shield-check')}</span><div class="grow"><div class="ttl">Safe for my crew</div><div class="sub">Amani's crew: no peanuts, no shellfish</div><div style="margin-top:6px">${avStack(CREW, 20, { ring: 'var(--surface)' })}</div></div><span class="sw on"></span></div>`,
      li({ icon: 'warning', iconBg: 'var(--warning)', title: 'Hide places that can\'t confirm', sub: 'Off: they show, flagged "not confirmed"', sw: false })], { cls: 'ico-rows' })}
    ${h('Diet and faith')}${chipRow([['Halal', 1, 'check'], ['Vegetarian'], ['Vegan'], ['No alcohol'], ['Gluten-free']])}
    ${h('Vibe')}${chipRow([['Rooftop', 1, 'check'], ['Chill'], ['Lively'], ['Date night'], ['Outdoor'], ['Live music'], ['Dancing']])}
    ${h('Group size')}
    ${grp([`<div class="li"><span class="ico plain">${I('users-three')}</span><div class="grow"><div class="ttl">Room for</div><div class="sub">Tables or space for the whole group</div></div><div class="dz-step"><span>${I('minus')}</span><b>6</b><span>${I('plus')}</span></div></div>`], { cls: 'ico-rows' })}
    ${h('How to book')}${chipRow([['Any', 1], ['WhatsApp', 0, 'whatsapp-logo'], ['Online'], ['Walk-in'], ['No deposit']])}
    ${h('More')}
    ${grp([li({ plainIcon: 'identification-card', title: 'Show 18+ places', sub: 'Bars, clubs, shisha. Shown with an 18+ flag.', sw: true }), li({ plainIcon: 'seal-check', title: 'Info Verified only', sub: 'Menu, allergens and hours confirmed by the venue', sw: false }), li({ plainIcon: 'star', title: 'Rating', value: '4.0 and up', chev: true })], { cls: 'ico-rows' })}
  </div>
  ${dock(btn('Show 24 places', { go: 'search' }), '')}
</div>${hbar()}`;
  });

  /* ================= collection feed page ================= */
  const ccard = (v, { tg = '', why = '', rank = 0 } = {}) => `<div class="dz-card" data-go="place">
    ${ph(v.p, { w: 361, h: 200, cls: 'r-lg', style: 'height:184px', inner: tg ? `<div class="tl">${tg}</div>` : '' })}
    <div style="padding:12px 4px 0">
      <div class="row between" style="align-items:flex-start"><div class="hl">${rank ? `<span class="mu tnum">${rank}.</span> ` : ''}${v.name}${v.claimed ? ' ' + seal() : ''}</div>${save(false)}</div>
      <div class="fn mu">${v.kind} · ${v.area} · ${v.price} a head</div>
      <div class="fn" style="margin-top:2px">${v.st} <span class="mu">· ${v.travel}</span></div>
      ${rate(v.rate)}${badges(v.b)}
      ${why ? `<div class="dz-why">${I('quotes')}${why}</div>` : ''}
      ${v.fr ? friends(...v.fr) : ''}${fresh(v.fresh)}
    </div></div>`;
screen('collection', { group: 'discover', name: 'Collection page: Rooftops in Nairobi (24 places)' }, () => `
${sbar(true)}${nav({ back: 'tonight', title: 'Rooftops in Nairobi', onPhoto: true, right: `<div class="row gap8">${gb('export', '', { onPhoto: true })}${gb('bookmark-simple', '', { onPhoto: true })}</div>` })}
<div class="main">
  ${ph('lantern2', { w: 393, h: 300, cls: '', style: 'height:286px', scrim: true, top: true, inner: `<div class="ov" style="bottom:16px">
    <div class="sh" style="color:var(--on-photo-2)">COLLECTION</div><div class="t1">Rooftops in Nairobi</div>
    <div class="fn" style="color:var(--on-photo-2);margin-top:2px">24 places · picked by Plansy editors · updated Mon</div>
    <div class="row gap8" style="margin-top:10px">${avStack(['Wanjiru', 'Zara', 'Dev'], 22, { ring: 'transparent' })}<span class="fn" style="color:var(--on-photo)">1.2k saves · Wanjiru follows this</span></div></div>` })}
  <div class="chips" style="margin-top:14px">${[['Top rated', 1], ['Nearest'], ['Open now'], ['Under KSh 2k'], ['Halal']].map(([t, on]) => `<span class="chip sm ${on ? 'on' : ''}">${t}</span>`).join('')}</div>
  <div class="pad col" style="gap:22px;margin-top:14px">
    ${ccard(V.lantern, { tg: tag('Sunset at 6:41pm', 'glass'), why: 'Best sunset seat in Westlands. Go before 6.', rank: 1 })}
    ${ccard(V.kanzi, { tg: tag('Live DJ tonight', 'glass'), why: 'Cocktails with a view of the whole city.', rank: 2 })}
    ${ccard(V.skyline, { rank: 3 })}
  </div>
</div>${tabbar('home')}${hbar()}`);

  /* ================= This weekend ================= */
  const EV = [
    { day: 'Friday 5 Dec', n: '2 events', items: [
      { p: 'openmic', name: 'Laugh Lab Open Mic', when: 'Fri 8:00pm', where: 'The Copper Pot', price: 'Free entry', src: 'No tickets · from the venue\'s Instagram, 1 day ago', b: [B.free(), B.adult()], fr: [['Kamau'], '<b>Kamau</b> is going'] },
      { p: 'jazz', name: 'Jazz on the Terrace', when: 'Fri 7:30pm', where: 'Mercato Verde', price: 'Free · book a table', src: 'From the venue · checked 5h ago', b: [B.live('Weekly'), B.wa()], fr: [['Achieng', 'Nia'], '<b>Achieng</b> and Nia saved this'] },
    ] },
    { day: 'Saturday 6 Dec', n: '5 events', items: [
      { p: 'sundowner', name: 'Afro House Sundowner', when: 'Sat 4:00pm – 11pm', where: 'Lantern House', price: 'From KSh 1,500', src: 'Tickets on Mookh · checked 2h ago', b: [B.fast('Selling fast · 80% sold'), B.adult(), B.buzz('120+')], fr: [['Kamau', 'Zara', 'Wanjiru', 'Dev'], '<b>Kamau, Zara</b> and 2 friends going'], go: 'event' },
    ] },
  ];
  const erow = (e, saved = false) => `<div class="dz-row" data-go="${e.go || 'event'}">
    ${ph(e.p, { w: 84, h: 124, cls: 'r-md', style: 'width:84px;height:124px', inner: `<div class="dz-date"><b>${e.when.split(' ')[0]}</b><span>${e.when.split(' ')[1].replace(/:00|–.*/g, '')}</span></div>` })}
    <div class="grow">
      <div class="row between" style="align-items:flex-start;gap:8px"><div class="hl ell">${e.name}</div>${save(saved)}</div>
      <div class="fn t-2 ell">${e.when.replace(/^\w+ /, '')} · ${e.where}</div>
      <div class="fn semi" style="margin-top:2px">${e.price}</div>
      ${badges(e.b)}${friends(...e.fr)}${fresh(e.src, e.src.startsWith('Tickets') ? 'ticket' : 'info')}
    </div></div>`;
screen('weekend', { group: 'discover', name: 'This weekend: events by day' }, () => `
${sbar()}${nav({ back: 'tonight', title: 'This weekend' })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('This weekend', `<div class="subt">Fri 5 – Sun 7 Dec · <b>Nairobi</b></div>`)}
  <div class="chips" style="margin-top:12px">${[['All', 1], ['Fri 5'], ['Sat 6'], ['Sun 7'], ['Free'], ['Under KSh 1k'], ['Friends going']].map(([t, on]) => `<span class="chip sm ${on ? 'on' : ''}">${t}</span>`).join('')}</div>
  ${EV.map(d => `<div class="dz-day pad"><span class="t3">${d.day}</span><span class="fn mu">${d.n}</span></div><div class="dz-list">${d.items.map(erow).join('')}</div>`).join('')}
  <div class="fn mu pad center" style="margin-top:14px">Plansy doesn't sell tickets. Each event links to its seller and says when we last checked.</div>
</div>${tabbar('home')}${hbar()}`);

  /* ================= Right Now ================= */
  const sig = (k, t, src) => `<div class="dz-sig ${k}"><span class="d"></span><b>${t}</b><span class="mu ell">· ${src}</span></div>`;
  const nrow = ({ p, name, claimed, sub, st, mode, mins, r, s, b = [] }) => `<div class="dz-row sm" data-go="place">
    ${ph(p, { w: 72, h: 72, cls: 'r-md', style: 'width:72px;height:72px' })}
    <div class="grow">
      <div class="row between" style="gap:8px"><div class="hl ell">${name}${claimed ? ' ' + seal() : ''}</div><span class="dz-eta">${I(mode)}${mins}</span></div>
      <div class="fn mu ell">${sub}</div>
      <div class="fn ell" style="margin-top:1px">${st} <span class="mu">· ${r}</span></div>
      ${s}${b.length ? badges(b) : ''}
    </div></div>`;
screen('right-now', { group: 'discover', name: 'Right Now: open, walk-in friendly, travel, space, unknown hours last' }, () => `
${sbar()}${nav({ back: 'explore', title: 'Right now', right: gb('map-trifold') })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Right now', `<div class="subt">${I('navigation-arrow')}<b>Westlands</b> · 6:42pm · 38 open</div>`)}
  <div class="chips" style="margin-top:12px">${[['Walk-in friendly', 1], ['Under 15 min'], ['Food'], ['Drinks'], ['Quiet'], ['Halal']].map(([t, on]) => `<span class="chip sm ${on ? 'on' : ''}">${t}</span>`).join('')}</div>
  <div class="dz-day pad"><span class="hl">Open now, walk right in</span><span class="fn mu">Nearest first</span></div>
  <div class="dz-list">
    ${nrow({ p: 'kiko', name: "Kiko's Kitchen", sub: 'Street food · KSh 900 a head', st: status('ok', 'Open', 'till 11pm'), mode: 'person-simple-walk', mins: '4 min', r: '★ 4.4 Google (620)', s: sig('ok', 'Space now', 'venue said 20 min ago'), b: [B.walk()] })}
    ${nrow({ p: 'lantern', name: 'Lantern House', claimed: 1, sub: 'Rooftop grill · KSh 1,800 a head', st: status('ok', 'Open', 'till 12am'), mode: 'car', mins: '6 min', r: '★ 4.8 Plansy (32)', s: sig('wn', 'Wait about 10 min', '3 check-ins'), b: [B.live('DJ from 7pm')] })}
    ${nrow({ p: 'bean', name: 'Bean & Bloom', sub: 'Café · KSh 1,200 a head', st: status('wn', 'Closes soon', '7:30pm'), mode: 'car', mins: '9 min', r: '★ 4.6 Google (310)', s: sig('ok', 'Quiet', 'usual at 7pm') })}
  </div>
  <div class="dz-day pad"><span class="hl">${I('warning', 'wn')} Hours not confirmed</span><span class="fn mu">Call before you go</span></div>
  <div class="dz-list">
    ${nrow({ p: 'skyline', name: 'Skyline Terrace', sub: 'Grill and shisha · KSh 1,600 a head', st: status('wn', 'May be open', ''), mode: 'car', mins: '8 min', r: 'hours 41 days old', s: `<div class="dz-sig"><span class="pt semi">${I('phone')} Call 0700 000 000</span></div>`, b: [B.adult()] })}
  </div>
</div>${tabbar('explore')}${hbar()}`);

  /* ================= menu ================= */
  const AL = { dairy: ['🥛', 'Dairy'], gluten: ['🌾', 'Gluten'], egg: ['🥚', 'Eggs'], nuts: ['🥜', 'Peanuts'], sesame: ['🥯', 'Sesame'], fish: ['🐟', 'Fish'] };
  const dish = ({ img, name, desc, price, al = [], st, crew = '', tags = [] }) => `<div class="dz-dish">
    <div class="grow">
      <div class="row between" style="align-items:flex-start;gap:8px"><div class="hl">${name}</div><span class="sb semi tnum">${price}</span></div>
      <div class="fn mu" style="margin-top:1px">${desc}</div>
      <div class="dz-al">${al.length ? al.map(k => `<span>${AL[k][0]} ${AL[k][1]}</span>`).join('') : '<span>No major allergens</span>'}${tags.join('')}</div>
      <div class="dz-ds">${st}${crew ? `<span class="mu"> · ${crew}</span>` : ''}</div>
    </div>${img ? ph(img, { w: 76, h: 76, cls: 'r-md', style: 'width:76px;height:76px' }) : ''}</div>`;
  const safe = `<span class="ok semi">${IF('check-circle')} Safe for you</span>`;
screen('menu', { group: 'discover', name: 'Menu: search, allergy filters, allergens per dish' }, () => `
${sbar()}${nav({ back: 'place', title: 'Menu', right: gb('export') })}
<div class="main no-tabs" style="padding-bottom:40px">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="pad"><div class="t2">Saffron Yard ${seal()}</div><div class="fn mu">42 dishes · KSh 450 – 3,200 · halal certified kitchen</div></div>
  <div class="dz-note ok pad" style="margin:12px 16px 0"><span>${IF('seal-check')}</span><div><b>Allergens checked by the venue on 24 Nov</b><div class="fn t-2">36 of 42 dishes confirmed. The other 6 say "not confirmed".</div></div></div>
  <div class="pad" style="margin-top:12px"><div class="search">${I('magnifying-glass')}Search 42 dishes</div></div>
  <div class="chips" style="margin-top:10px">${[['Safe for my allergies', 1, 'shield-check'], ['Safe for my crew', 0, 'users-three'], ['Vegetarian', 0, 'leaf'], ['Spicy', 0, 'pepper'], ['Under KSh 1k']].map(([t, on, ic]) => `<span class="chip sm ${on ? 'on' : ''}">${ic ? I(ic) : ''}${t}</span>`).join('')}</div>
  <div class="fn mu pad" style="margin-top:8px">${I('eye-slash')} 7 dishes with peanuts or shellfish are hidden. <span class="pt semi">Show them</span></div>
  <div class="dz-day pad" style="margin-top:14px"><span class="hl">From the grill</span><span class="fn mu">12 dishes</span></div>
  <div class="dz-list">
    ${dish({ img: 'saffronFood', name: 'Tandoori lamb chops', desc: 'Four chops, mint chutney, onion salad', price: 'KSh 1,850', al: ['dairy'], st: safe, crew: '1 in your crew avoids dairy', tags: ['<span class="pop">' + IF('fire') + ' Most ordered</span>'] })}
    ${dish({ img: 'saffronDish', name: 'Paneer tikka', desc: 'Charred paneer, peppers, green chutney', price: 'KSh 1,100', al: ['dairy'], st: safe, tags: ['<span class="veg">' + I('leaf') + ' Veg</span>'] })}
    ${dish({ name: 'Chicken malai kebab', desc: 'Cream and cardamom marinade', price: 'KSh 1,350', al: [], st: `<span class="wn semi">${IF('warning')} Allergens not confirmed</span>`, crew: '<span class="pt">Ask the venue</span>' })}
    ${dish({ name: 'Garlic naan', desc: 'From the clay oven, butter on top', price: 'KSh 350', al: ['gluten', 'dairy', 'sesame'], st: safe })}
  </div>
  <div class="fn mu pad" style="margin-top:12px">Menu and prices from the venue, 24 Nov. Prices may change. Report a wrong item.</div>
</div>${hbar()}`);

  /* ================= reviews ================= */
  const review = ({ who, meta, n, crit, text, imgs = [], y, h, reply }) => `<div class="dz-rev">
    <div class="row gap12">${av(who, 38)}<div class="grow"><div class="row gap6"><span class="hl">${who}</span>${B.verified()}</div><div class="fn mu">${meta}</div></div></div>
    <div class="row gap8" style="margin-top:10px">${stars(n)}<span class="fn mu">${crit}</span></div>
    <div class="sb" style="margin-top:6px">${text}</div>
    ${imgs.length ? `<div class="row gap8" style="margin-top:10px">${imgs.map(p => ph(p, { w: 84, h: 84, cls: 'r-md', style: 'width:84px;height:84px' })).join('')}</div>` : ''}
    <div class="row" style="gap:18px;margin-top:10px;color:var(--text-2)"><span class="fn">${I('fork-knife')} Yummy ${y}</span><span class="fn">${I('thumbs-up')} Helpful ${h}</span><span class="fn mu" style="margin-left:auto">${I('dots-three')}</span></div>
    ${reply ? `<div class="dz-reply"><div class="row gap8"><span class="ri">${IF('storefront')}</span><span class="fn semi">Owner reply</span>${B.claimed()}<span class="fn mu">1 day later</span></div><div class="fn t-2" style="margin-top:6px">${reply}</div></div>` : ''}
  </div>`;
screen('reviews', { group: 'discover', name: 'Reviews: network or everyone, sources, verified visits, owner reply' }, () => `
${sbar()}${nav({ back: 'place', title: 'Reviews', right: `<div class="gb pill" data-go="take" style="display:flex;gap:6px;font-size:16px">${I('note-pencil')}Write a Take</div>` })}
<div class="main no-tabs" style="padding-bottom:40px">
  <div class="sb-space"></div><div style="height:52px"></div>
  <div class="pad"><div class="t2">Saffron Yard ${seal()}</div><div class="fn mu">Indian grill · Westlands</div></div>
  <div class="dz-srcs pad">${[['4.6', 'Friends', '4 friends'], ['4.4', 'Plansy', '212 Takes'], ['4.5', 'Google', '1,210 · via data partner, 12 Nov']].map(([n, s, c], i) => `<div class="${i === 0 ? 'on' : ''}"><div class="num">${n}</div><div class="fn semi">${s}</div><div class="cp mu">${c}</div></div>`).join('')}</div>
  <div class="dz-crit pad">${[['Food', 4.6], ['Service', 4.1], ['Value', 3.9], ['Vibe', 4.5]].map(([t, v]) => `<div><span class="fn t-2">${t}</span><div class="bar"><span style="width:${v / 5 * 100}%"></span></div><span class="fn semi tnum">${v}</span></div>`).join('')}</div>
  <div class="seg" style="margin-top:14px"><div class="on">Your network · 9</div><div>Everyone · 212</div></div>
  <div class="chips" style="margin-top:10px">${[['Most helpful', 1], ['Newest'], ['Verified visits'], ['With photos'], ['Halal']].map(([t, on]) => `<span class="chip sm ${on ? 'on' : ''}">${t}</span>`).join('')}</div>
  <div class="dz-list" style="margin-top:12px">
    ${review({ who: 'Wanjiru', meta: '28 Nov · Friday dinner, 5 people', n: 5, crit: 'Food 5 · Service 4 · Value 4', text: 'The lamb chops are unreal. Ask for the window table, and say if anyone has a nut allergy. They were careful with us.', imgs: ['saffronFood', 'saffronDish', 'saffronRoom'], y: 12, h: 4, reply: 'Thank you Wanjiru! The window table is yours next time. Ask for Joseph.' })}
    ${review({ who: 'Brian', meta: '14 Nov · with Kamau', n: 4, crit: 'Food 5 · Service 3 · Value 4', text: 'Great food, slow on a Friday. Book ahead.', y: 6, h: 9 })}
  </div>
  <div class="fn mu pad" style="margin-top:12px">Verified visit: booked or paid through Plansy, or checked in at the place. Google rating shown as given, never mixed into ours.</div>
</div>${hbar()}`);

  /* ================= event page ================= */
screen('event', { group: 'discover', name: 'Event page: poster, tickets with source, friends going, 18+' }, () => `
${sbar(true)}${nav({ back: 'weekend', title: 'Afro House Sundowner', onPhoto: true, right: `<div class="row gap8">${gb('export', '', { onPhoto: true })}${gb('bookmark-simple', '', { onPhoto: true })}</div>` })}
<div class="main no-tabs">
  ${ph('sundowner', { w: 393, h: 360, cls: '', style: 'height:340px', top: true, scrim: true, inner: `<div class="ov" style="bottom:16px"><div style="margin-bottom:8px">${tag(IF('trend-up') + ' 120+ mentions', 'glass')}</div><div class="fn semi" style="color:var(--on-photo-2)">SAT 6 DEC · 4PM – 11PM</div><div class="t1">Afro House Sundowner</div></div>` })}
  <div class="pad" style="margin-top:12px">
    <div class="sb"><span class="semi">Lantern House</span> ${seal()} <span class="mu">· Westlands · 9 min</span></div>
    ${badges([B.fast('Selling fast · 80% sold'), B.adult(), B.live('Live DJ'), B.halal()])}
    <div class="row" style="margin-top:12px;gap:10px">${avStack(['Kamau', 'Zara', 'Wanjiru', 'Dev', 'Nia'], 28, { ring: 'var(--bg)' })}<span class="sb t-2 grow"><b class="semi" style="color:var(--text)">Kamau, Zara</b> and 3 friends are going</span></div>
  </div>
  <div style="margin-top:16px">${grp([
    li({ plainIcon: 'ticket', title: 'From KSh 1,500', sub: 'Early bird KSh 1,500 · door KSh 2,000<br>Tickets on Mookh · price checked 2h ago', value: '', chev: true }),
    li({ plainIcon: 'calendar-blank', title: 'Sat 6 Dec, 4pm – 11pm', sub: 'Doors 3:30pm · sunset 6:41pm', chev: true }),
    li({ plainIcon: 'map-pin', title: 'Lantern House, Westlands', sub: '9 min drive · parking on site', chev: true }),
    li({ plainIcon: 'identification-card', title: '18+ · ID at the door', sub: 'Halal grill menu, alcohol served' }),
  ], { cls: 'ico-rows', foot: `${I('info')} From the Mookh listing and @lanternhouse on Instagram. Plansy doesn't sell these tickets. <span class="pt">Report a problem</span>` })}</div>
</div>
${dock(btn('Plan this with friends', { go: 'new-plan', icon: 'users-three' }) + btn('Get tickets on Mookh', { kind: 'plain', icon: 'arrow-square-out' }))}${hbar()}`);

  /* ================= saves and collections ================= */
screen('saves', { group: 'discover', name: 'Saves: favourites, your collections, want to go' }, () => `
${sbar()}${nav({ back: 'me', title: 'Saved', right: gb('plus') })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Saved', `<div class="subt">42 places · 6 events · 4 collections</div>`)}
  <div class="dz-coll pad" style="margin-top:16px">${[
    ['saffron', 'Favourites', '18 places', 'heart', ''], ['kanzi', 'Want to go', '12 places · 2 events', 'bookmark-simple', ''],
    ['saffronRoom', 'Date night ideas', '7 places · with Wanjiru', 'users', ['Wanjiru']], ['lantern', "Achieng's birthday", '5 places · crew of 8', 'users-three', ['Achieng', 'Kamau', 'Brian']],
  ].map(([p, t, s, ic, people]) => `<div>${ph(p, { w: 174, h: 118, cls: 'r-lg', scrim: true, style: 'height:112px', inner: `<div class="tl"><span class="dz-ci">${IF(ic)}</span></div>${people ? `<div class="tr">${avStack(people, 22, { ring: 'transparent' })}</div>` : ''}<div class="ov" style="bottom:10px;left:12px"><div class="hl">${t}</div><div class="fn" style="color:var(--on-photo-2)">${s}</div></div>` })}</div>`).join('')}</div>
  <div class="dz-day pad"><span class="t3">Want to go</span><span class="fn pt">Map</span></div>
  <div class="dz-list">
    ${rrow(V.kanzi, { saved: true, extra: `<div class="dz-why">${I('bookmark-simple')}Saved 3 days ago · Zara loved it</div>` })}
    ${erow(EV[1].items[0], true)}
  </div>
</div>${tabbar('me')}${hbar()}`);
})();
