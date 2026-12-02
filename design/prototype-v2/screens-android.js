/* Plansy prototype v2: Android (Material 3) versions of Tonight, Place and the Huddle.
   Same structure as iOS, platform controls: large top app bar, search bar, navigation bar with a pill
   indicator, Material Symbols Rounded, Roboto Flex. 412 x 892. */
function droid(id, meta, fn) { SCREENS.push({ id, kind: 'droid', group: 'android', ...meta, fn }); }
const asbar = (onPhoto = false) => `<div class="sbar ${onPhoto ? 'on-photo' : ''}"><span>6:42</span><span class="ic">${MS('signal_cellular_alt', true)}${MS('wifi', true)}${MS('battery_full', true)}</span></div>`;
const RF = (size, lh, w = 400) => `font:${w} ${size}px/${lh}px 'Roboto Flex',Roboto,sans-serif;letter-spacing:0`;
function m3nav(on) {
  const map = { home: 'tonight-android', explore: 'explore', plan: 'plans', activity: 'activity', me: 'me', crews: 'plans' };
  return `<nav class="m3-nav">${ACTIVE_TABS.tabs.map(t => `<div class="it ${on === t.key ? 'on' : ''}" data-go="${map[t.key]}"><span class="ind">${t.avatar ? `<img src="${faceURL('Amani', 24)}" style="width:24px;height:24px;border-radius:12px;object-fit:cover" alt="">` : MS(t.ms, on === t.key)}</span>${t.label}</div>`).join('')}</nav>`;
}

droid('tonight-android', { name: 'Android: Tonight (home)', audit: [1, 3] }, () => `
${asbar()}
<div class="m3-top"><span class="grow"></span><div class="m3-ib">${MS('notifications')}</div><div class="m3-ib" data-go="me"><img src="${faceURL('Amani', 32)}" style="width:32px;height:32px;border-radius:16px;object-fit:cover" alt=""></div></div>
<div class="main" style="padding-bottom:120px">
  <div class="m3-large">${homeTitle()}</div>
  <div style="padding:2px 16px 0;${RF(14, 20)};color:var(--text-2)" class="row gap4">${MS('near_me')}Westlands${MS('arrow_drop_down')}</div>
  <div style="padding:16px 16px 0"><div class="m3-search">${MS('search')}<span class="grow">Ask Plansy</span>${MS('mic')}</div></div>
  <div style="padding:20px 16px 0" data-go="plan-home">${ph('saffron', { w: 380, h: 400, cls: 'r-xl', style: 'height:400px', scrim: true, inner: `<div class="ov" style="bottom:16px">
    <div style="${RF(14, 20)};color:var(--on-photo-2)">Amani's crew · Friday 8:00pm</div>
    <div style="${RF(28, 36, 500)}">Friday dinner</div>
    <div style="${RF(14, 20)};color:var(--on-photo-2)">Saffron Yard is leading</div>
    <div class="row" style="margin-top:12px;gap:10px">${avStack(CREW, 28, { out: ['Brian'], ring: 'transparent' })}<span style="${RF(14, 20, 500)}">4 in · picks close 6pm</span></div>
    <div style="${RF(12, 16)};color:var(--on-photo-2);margin-top:8px" class="row gap4">${MS('timer', true)}Closes in 2h 18m · Saffron Yard 3, Lantern House 1</div>
    <button class="m3-btn" style="width:100%;margin-top:16px" data-go="plan-home">Pick your spot</button></div>` })}</div>
  <div class="shelf-h" style="margin-top:28px"><span style="${RF(22, 28)}">Tonight near you</span><span class="pt" style="${RF(14, 20, 500)}">See all</span></div>
  <div class="hs">${[{ p: 'sundowner', name: 'Afro House Sundowner', meta: 'Lantern House · till 11pm', tagHtml: tag('Live', 'live'), sub: `<div class="fn t-2">KSh 1,500 · 9 min · 18+</div>${freshLine('Mookh', '2h ago', { icon: 'ticket' })}` }, { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Mercato Verde · Free', sub: `<div class="fn t-2">Free · Achieng going</div>${freshLine('The venue', 'today', { icon: 'seal-check' })}` }, { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · 12 min', sub: `<div class="fn t-2">${srcRating('4.7', 'Plansy')} · KSh 2k · 18+</div>${freshLine('Hours by venue', '3d ago', { icon: 'seal-check' })}` }].map(c => pcard({ ...c, w: 160, go: 'place-android' })).join('')}</div>
</div>
${m3nav('home')}`);

droid('place-android', { name: 'Android: Place page', audit: [8] }, () => {
  const row = (ic, t, sub, chev = true) => `<div class="row" style="padding:12px 16px;gap:16px;min-height:72px">${MS(ic, false, 't-2')}<div class="grow"><div style="${RF(16, 24)}">${t}</div><div style="${RF(14, 20)};color:var(--text-muted)">${sub}</div></div>${chev ? MS('chevron_right', false, 'mu') : ''}</div>`;
  const chip = (ic, t, k = '') => `<span class="m3-chip" style="${k}">${MS(ic, true)}${t}</span>`;
  const head = t => `<div style="${RF(14, 20, 500)};color:var(--primary-text);padding:20px 16px 4px">${t}</div>`;
  return `
${asbar(true)}
<div class="m3-top" style="padding:0 8px"><div class="m3-ib on-photo" data-go="tonight-android">${MS('arrow_back')}</div><span class="grow"></span><div class="m3-ib on-photo">${MS('share')}</div><div class="m3-ib on-photo">${MS('favorite')}</div></div>
<div class="main" style="padding-bottom:120px">
  ${ph('saffron', { w: 412, h: 300, cls: '', style: 'height:280px', top: true, inner: `<div class="ov" style="bottom:14px"><div class="dots"><span class="on"></span><span></span><span></span><span></span><span></span></div></div><div class="tr" style="top:auto;bottom:10px">${tag('1 of 24', 'glass')}</div>` })}
  <div style="padding:16px 16px 0">
    <div class="row between"><div style="${RF(28, 36)}" class="row gap6">Saffron Yard <span class="ms f" style="color:var(--primary-text);font-size:22px">verified</span></div><span data-go="buzz">${buzz('90+ mentions', false)}</span></div>
    <div style="${RF(14, 20)};color:var(--text-2);margin-top:2px">Indian grill · Westlands · KSh 2,400 a head</div>
    <div class="row" style="flex-wrap:wrap;gap:8px;margin-top:10px">${chip('verified', 'Claimed', 'color:var(--primary-text)')}${chip('schedule', 'Open till 11pm', 'color:var(--success)')}${chip('check_circle', 'Halal')}${chip('door_open', 'Walk-in friendly')}${chip('shield', 'Night Safe')}</div>
  </div>
  <div class="m3-card" style="margin:14px 16px 0;display:grid;grid-template-columns:repeat(3,1fr);padding:10px 0">${[['4.6', 'Friends', '4 went'], ['4.8', 'Plansy', '32 Takes'], ['4.5', 'Google', '1.2k']].map(([v, s2, c], i) => `<div style="padding:0 14px;${i ? 'border-left:1px solid var(--hair)' : ''}"><div class="row gap4" style="${RF(22, 28, 500)}">${MS('star', true, 'pt')}${v}</div><div style="${RF(12, 16)};color:var(--text-muted)"><b style="font-weight:500;color:var(--text-2)">${s2}</b> · ${c}</div></div>`).join('')}</div>
  <div style="padding:8px 16px 0;${RF(12, 16)};color:var(--text-muted)" class="row gap4">${MS('verified', false)}Hours confirmed by the venue 3 days ago · Google rating live</div>
  <div class="row" style="justify-content:space-between;padding:16px 16px 0">${[['event_available', 'Book', 'booking'], ['group_add', 'Suggest', 'plan-home'], ['bookmark', 'Save'], ['rate_review', 'Take', 'take'], ['directions', 'Directions']].map(([ic, t, go]) => `<div class="col" style="align-items:center;gap:6px;width:64px" ${go ? `data-go="${go}"` : ''}><span style="width:56px;height:40px;border-radius:20px;display:grid;place-items:center;background:var(--primary-soft);color:var(--primary-text)">${MS(ic)}</span><span style="${RF(12, 16, 500)}">${t}</span></div>`).join('')}</div>
  <div class="m3-tabs" style="margin-top:14px"><span class="on">Overview</span><span>Menu</span><span>Takes</span><span>Events</span></div>
  <div class="row" style="margin-top:14px;gap:10px;padding:0 16px">${avStack(['Wanjiru', 'Brian', 'Kamau'], 30, { ring: 'var(--bg)' })}<span style="${RF(14, 20)};color:var(--text-2)" class="grow"><b style="font-weight:600;color:var(--text)">Wanjiru, Brian</b> and 2 friends went. "The lamb chops are unreal."</span></div>
  ${head('Details')}
  ${row('schedule', '<span class="ok" style="font-weight:600">Open now</span> · till 11pm', 'Fri – Sat 12 – 11pm · Sun 12 – 9pm')}
  ${row('chat', 'Books on WhatsApp', 'Usually replies in 15 min · no deposit')}
  ${row('warning', 'Peanuts: 18 nut-free dishes', '6 contain nuts · from the venue, 24 Nov')}
  ${head('Safety and comfort')}
  ${row('shield', 'Night Safe', 'Door security · lit parking · staff code')}
  ${row('accessible', 'Step-free entrance', 'Accessible toilet', false)}
  ${row('local_parking', 'Parking for 20 cars', 'Free · guarded until midnight', false)}
  ${row('flag', 'Report a problem', 'Closed, moved, wrong hours or price, safety')}
  <div style="padding:8px 16px 0;${RF(12, 16)};color:var(--text-muted)">Facts from the venue (claimed 12 Oct), Overture Maps and OpenStreetMap. Google rating shown live.</div>
</div>
<div style="position:absolute;left:0;right:0;bottom:0;padding:12px 16px 28px;background:var(--bg);box-shadow:0 -1px 0 var(--hair);z-index:60;display:flex;gap:8px">
  <button class="m3-btn" style="flex:1" data-go="plan-home">Pitch to Friday dinner</button>
</div>`;
});

droid('huddle-android', { name: 'Android: Full Huddle (More options)', audit: [7] }, () => `
<div class="ambient"><img src="${photoURL('lantern', 200, 300)}" alt=""></div>
${asbar()}
<div class="m3-top layer" style="z-index:61"><div class="m3-ib" data-go="tonight-android">${MS('arrow_back')}</div><div class="grow" style="${RF(22, 28)};padding-left:4px">Full Huddle</div><div class="m3-ib">${MS('view_list')}</div></div>
<div class="main layer" style="padding:108px 0 0">
  <div class="row" style="justify-content:center;gap:10px">${avStack(CREW, 24, { out: ['Brian', 'Achieng'], ring: 'var(--bg)' })}<span style="${RF(14, 20)};color:var(--text-muted)">3 of 5 voted · closes 6pm</span></div>
  <div style="margin:16px 20px 0">${ph('lantern', { w: 372, h: 470, cls: 'r-xl', style: 'height:470px;box-shadow:var(--elev-lg)', scrim: true, inner: `<div class="tl">${tag("Tilly's pick", 'tilly')}</div><div class="ov" style="bottom:18px"><div style="${RF(28, 36, 500)}">Lantern House</div><div style="${RF(14, 20)};color:var(--on-photo-2)">Rooftop grill · Westlands · KSh 1,800</div><div style="${RF(14, 20)};margin-top:8px">Halal grill fits everyone · 9 – 22 min for all</div></div>` })}</div>
  <div class="dots ink" style="margin-top:18px"><span></span><span class="on"></span><span></span><span></span></div>
  <div class="m3-vote" style="margin:18px 20px 0"><div>${MS('close')}Pass</div><div class="maybe">${MS('help')}Maybe</div><div class="in" data-go="its-on">${MS('check', true)}In</div></div>
  <div class="center" style="margin-top:12px;${RF(14, 20)};color:var(--text-muted)">Swipe right for In, left for Pass, up for Maybe. <span class="pt" style="font-weight:600">Can't make it?</span></div>
</div>`);
