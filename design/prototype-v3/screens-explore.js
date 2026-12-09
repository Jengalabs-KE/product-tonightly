/* Row 3.2: Explore. Trending places and events, picks from tastes, a drawn map, search as you type,
   the full place page with Add to plan and the Book with Tilly entry point (F10, F2, T23, T25, T26, T28, T31, T44). */
const quickChips = (on = []) => chips([
  chip('Filters', { icon: 'filter', go: 'explore-filtered' }),
  chip('Open now', { on: on.includes('open'), icon: 'clock', go: 'explore-filtered' }),
  chip('This area', { on: on.includes('km'), go: 'explore-filtered' }),
  chip('KES–KES KES', { down: true, go: 'explore-filtered' }),
  chip('4+', { icon: 'star', go: 'explore-filtered' })]);
const vibeChips = (on = []) => chips(['Live music', 'Rooftop', 'Chill', 'Dates', 'Big groups', 'Choma'].map(v => chip(v, { on: on.includes(v), line: !on.includes(v), sm: true, go: 'explore-filtered' })));

/* the drawn map: no paid tiles; areas, roads, parks and water drawn from theme tokens */
const mapSvg = () => `<svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <rect width="390" height="844" fill="var(--map-land)"/>
  <path d="M250 0h140v210q-60 20-120-10z" fill="var(--map-park)"/><text x="310" y="90" font-size="12" fill="var(--text-muted)" font-family="var(--font-body)">Forest</text>
  <path d="M0 690q120-40 220 0t170 10v144H0z" fill="var(--map-park)"/><text x="40" y="800" font-size="12" fill="var(--text-muted)" font-family="var(--font-body)">Park</text>
  <path d="M-10 560q90-30 160 10t250 0" stroke="var(--map-water)" stroke-width="10" fill="none"/>
  <g stroke="var(--map-road)" fill="none" stroke-linecap="round"><path d="M-10 300Q150 260 400 330" stroke-width="14"/><path d="M120 -10Q160 300 140 860" stroke-width="12"/><path d="M-10 470Q200 420 400 480" stroke-width="10"/><path d="M260 -10Q250 300 330 860" stroke-width="9"/><path d="M-10 160Q120 200 260 140" stroke-width="7"/><path d="M40 860Q60 600 -10 520" stroke-width="7"/><path d="M200 300L230 560" stroke-width="6"/></g>
  <g font-family="var(--font-body)" font-size="13" font-weight="600" fill="var(--text-2)" letter-spacing=".5"><text x="22" y="250">WESTLANDS</text><text x="170" y="420">CBD</text><text x="20" y="420">KILIMANI</text><text x="250" y="600">UPPER HILL</text><text x="60" y="650">LAVINGTON</text><text x="250" y="760">KAREN →</text></g></svg>`;
const pinAt = (p, x, y, o = {}) => `<x-a class="pin ${o.sel ? 'sel' : ''} ${o.ev ? 'ev' : ''}" style="left:${x}px;top:${y}px"${go(o.go || 'explore-map-pin')}><span class="pb">${artImg(p.art)}</span>${o.label !== false ? `<span class="pl">${o.lbl || p.n}</span>` : ''}</x-a>`;
const mapPins = sel => pinAt(P.mlima, 92, 230, { sel, go: sel ? 'place' : 'explore-map-pin', lbl: sel ? 'Mlima Rooftop · 92%' : '' }) + pinAt(P.sauti, 200, 300) + pinAt(P.kona, 70, 340, { label: false }) +
  pinAt(P.moto, 90, 470, { lbl: 'Moto Choma' }) + pinAt(P.stage, 250, 420, { label: false }) + pinAt(P.chapo, 40, 520, { label: false }) + pinAt({ art: 'live-music', n: 'Benga Thu' }, 300, 250, { ev: true }) +
  `<span class="dotpin" style="left:170px;top:520px"></span><span class="dotpin" style="left:330px;top:350px"></span><span class="dotpin" style="left:230px;top:200px"></span>`;
const mapChrome = () => `<div style="position:absolute;top:54px;left:0;right:0;z-index:10"><div class="pad row">${gb('chevL', { go: 'explore' })}<x-a class="search glass grow" data-go="search">${ic('search', 'sm')}Search places, food, areas</x-a></div>
  <div class="mt-3 chips">${chip('Open now', { glass: true, on: true, icon: 'clock' })}${chip('Tonight', { glass: true })}${chip('Live music', { glass: true })}${chip('Rooftop', { glass: true })}</div></div>
  <div style="position:absolute;right:16px;top:190px;z-index:10" class="col">${gb('layers')}${gb('locate', { go: 'location-consent' })}</div>`;

screen('explore', { t: 'Explore', row: '3.2', f: 'F10, T23, T26', d: 'Browse by what you want: search, one-tap chips, vibe tags from Takes, the map as a main way in, trending places and events, picks from your tastes.' }, () => phone(`
  ${largeTitle('Explore', gb('map', { go: 'explore-map' }))}
  <div class="pad"><x-a class="search" data-go="search">${ic('search', 'sm')}Places, food, events, areas</x-a></div>
  <div class="mt-3">${quickChips()}</div><div class="mt-2">${vibeChips()}</div>
  <x-a class="pad mt-4" data-go="explore-map" style="display:block"><div class="art" style="height:150px;background:var(--map-land)"><div style="position:absolute;inset:0;transform:scale(.5) translate(-50%,-40%);transform-origin:0 0;width:780px;height:1688px">${mapSvg()}</div>
    <div style="position:absolute;inset:0">${pinAt(P.mlima, 80, 80, { label: false })}${pinAt(P.sauti, 170, 100, { label: false })}${pinAt(P.moto, 250, 70, { label: false })}</div>
    <span class="tr">${btn('Open map', { kind: 'fill', size: 'sm', icon: 'map' })}</span><span class="tl">${tag('34 open in Westlands', 'glass')}</span></div></x-a>
  <div class="sec">${sh('Trending places and events', { see: 'today-2' })}<div class="shelf">${placeCard(P.stage, { tag: tag('Up 3× this week', 'glass', 'trend') })}${eventCard(E.benga)}${placeCard(P.mlima, { tag: tag('Up 2× this week', 'glass', 'trend') })}</div></div>
  <div class="sec">${sh('Picks for your taste', { sub: 'You said: grills, rooftops, under KES 2,000' })}<div class="shelf">${placeCard(P.moto, { size: 'wide' })}${placeCard(P.mlima, { size: 'wide' })}</div></div>
  <div class="sec">${sh('This weekend', { see: 'today-weekend' })}<div class="shelf">${eventCard(E.market)}${eventCard(E.dj)}${eventCard(E.sundown)}</div></div>
  <div style="height:16px"></div>`, { tab: 'explore' }));

screen('explore-filtered', { t: 'Explore, filtered', row: '3.2', f: 'T26', d: 'One-tap chips applied (Open now, Live music). The count and a clear Reset.' }, () => phone(`
  ${navBar('Open now · Live music', { back: 'explore', right: btn('Reset', { kind: 'plain', size: 'sm', go: 'explore' }) })}
  <div class="mt-1">${quickChips(['open'])}</div><div class="mt-2">${vibeChips(['Live music'])}</div>
  <div class="pad mt-4 row"><span class="fn mu grow">8 places · best match first</span><x-a class="row fn-em" data-go="explore-map" style="gap:4px">${ic('map', 'sm')}Map</x-a></div>
  <div class="grp mt-2">${listCard(P.sauti)}${listCard(P.kona)}${listCard(P.stage)}${listCard(P.mlima)}</div>`, { tab: 'explore' }));

screen('explore-map', { t: 'Map', row: '3.2', f: 'F10', d: 'A full-screen drawn map: photo pins with names, events as rounded squares, quiet dots for the rest. Free to draw (no paid tiles). Tap a pin, the place opens.' }, () => phone(`
  <div class="map">${mapSvg()}</div>${mapPins(false)}${mapChrome()}
  <div class="sheet" style="z-index:12;bottom:83px;padding-bottom:4px;border-radius:24px 24px 0 0;box-shadow:var(--elev)"><div class="grab"></div><div class="pad row"><span class="hl grow">34 places open now</span><x-a class="fn-em pt" data-go="explore-filtered">List</x-a></div>${listCard(P.mlima)}</div>`, { tab: 'explore', notop: true }));

screen('explore-map-pin', { t: 'Map, pin tapped', row: '3.2', f: 'F10, T23, T44', d: 'The tapped pin grows and the place card rises: score, reason, booking status. Tap the card for the full page.' }, () => phone(`
  <div class="map">${mapSvg()}</div>${mapPins(true)}${mapChrome()}
  <div style="position:absolute;left:12px;right:12px;bottom:95px;z-index:15"><x-a class="card row" data-go="place" style="box-shadow:var(--elev);gap:12px;align-items:flex-start"><span class="art" style="width:84px;height:84px;border-radius:12px;flex:none">${artImg('rooftop')}</span><span class="grow"><span class="hl">Mlima Rooftop</span><br><span class="fn mu">Rooftop bar · Westlands · KES 1,800 pp</span><div class="reason">${P.mlima.why}</div><div class="mt-2">${tag('Live slot: 8pm for 6', 'ok')}</div></span><span class="match flat">92%</span></x-a></div>`, { tab: 'explore', notop: true }));

screen('explore-offline', { t: 'Map offline', row: '3.2', f: 'T50', d: 'The map needs a connection; the list from your last visit shows instead, with its time.' }, () => phone(`
  ${largeTitle('Explore', gb('map'))}
  <div class="pad"><div class="card">${empty('offline', 'Map needs a connection', 'Here is the list from 8:12pm. It updates when you’re back online.')}</div></div>
  <div class="grp mt-4">${listCard(P.mlima)}${listCard(P.sauti)}${listCard(P.moto)}</div>`, { tab: 'explore' }));

screen('search', { t: 'Search as you type', row: '3.2', f: 'F10, F2, T26', d: 'Results change with every letter: places, dishes, areas and events. What we understood shows as chips you can remove. Going-out places only.' }, () => phone(`
  <div class="pad row mt-1"><div class="search grow">${ic('search', 'sm')}<b>nyama ch</b><span class="caret"></span></div>${btn('Cancel', { kind: 'plain', size: 'sm', go: 'explore' })}</div>
  <div class="pad mt-3 row wrap" style="gap:6px"><span class="fn mu">Looking for</span>${chip('Nyama choma', { sm: true, on: true })}${chip('Near Westlands', { sm: true })}</div>
  <div class="sec">${grp([listCard(P.moto), listCard(P.stage)].map(x => x), 'Places')}</div>
  <div class="mt-6">${grp([li({ t: 'Nyama choma and ugali', s: 'Dish · at 14 places', lead: tile('warning', 'grill'), go: 'explore-filtered' }), li({ t: 'Choma Sundays', s: 'Collection · 9 places', lead: tile('accent', 'save'), go: 'explore-filtered' }), li({ t: 'Choma and Benga, Sat 2pm', s: 'Event · Moto Choma Garden', lead: tile('primary-fill', 'cal'), go: 'event' })], 'Also')}</div>
  <div class="gf">Showing going-out places only. <x-a class="pt" data-go="search-empty">Show everyday places too</x-a></div>`, { white: false }));

screen('search-empty', { t: 'Search, nothing found', row: '3.2', f: 'F2', d: 'No going-out place matches. Everyday places stay behind a switch; words we did not match are shown.' }, () => phone(`
  <div class="pad row mt-1"><div class="search grow">${ic('search', 'sm')}<b>dentist kilimani</b></div>${btn('Cancel', { kind: 'plain', size: 'sm', go: 'explore' })}</div>
  ${empty('empty-search', 'No going-out places match', 'Plansy shows places for a night or a day out. We didn’t match “dentist”.', btn('Search “Kilimani” instead', { kind: 'tint', go: 'explore-filtered' }))}
  <div class="mt-2">${grp([li({ t: 'Show everyday places', s: 'Offices, shops and services', sw: false })])}</div>`));

/* The place page. p is the place (Mlima Rooftop by default); o holds what differs: popular dishes, Takes, hours, booking line. */
const MLIMA_TAKE = `<div class="card"><div class="row">${av('Njeri W')}<span class="grow"><span class="fn-em">Njeri</span> <span class="fn mu">· 3 days ago</span></span><span class="row" style="gap:2px;color:var(--rating)">${ic('star', 'sm').repeat(4)}</span></div><p class="sbd mt-2" style="margin-bottom:0">Best sunset view in Westlands. The Dawa is strong. Gets loud after 10.</p><div class="row mt-2">${tag('Dawa cocktail', '', 'dish')}<span class="grow"></span><span class="fn mu row" style="gap:4px">${ic('heart', 'sm')}12</span></div></div>`;
const placeBody = (p = P.mlima, o = {}) => `
  <div class="art" style="height:360px;border-radius:0">${artImg(p.art)}<div class="scrim"></div>
    <div style="position:absolute;top:54px;left:16px;right:16px" class="row">${gb('chevL', { go: 'explore', art: true })}<span class="grow"></span>${gb('share', { art: true })}${gb('save', { art: true })}</div>
    <div class="ov"><div class="row">${tag('Stand-in art', 'glass')}</div><h1 class="t1 mt-2" style="color:#FFFFFF">${p.n}</h1><div class="sbd">${p.k} · ${p.a} · ${p.price}${dist(p)}</div></div></div>
  <div class="pad mt-3 row"><span class="fn ok" style="font-weight:600">${p.open}</span><span class="fn mu">· Checked 6 Dec</span></div>
  <x-a class="pad mt-3" data-go="why-this" style="display:block"><div class="card row" style="gap:12px"><span class="match flat" style="height:40px;min-width:52px;font-size:17px">${p.m}%</span><span class="grow"><span class="fn-em">Why it’s a match for you</span><div class="reason">${p.why}</div></span>${ic('chevR', 'sm')}</div></x-a>
  <div class="pad mt-3 row">${tag(p.book[0], p.book[1])}<span class="fn t-2">${o.bookTxt || 'Tables for 6 at 8pm and 9:30pm, from the venue’s booking page, checked 4 min ago'}</span></div>
  <div class="pad mt-4 btns">${btn('Add to plan', { go: GUEST ? 'account-ask' : 'add-to-plan', icon: 'plus' })}${btn('Book with Tilly', { kind: 'tint', go: GUEST ? 'account-ask' : 'book-tilly', icon: 'sparkle' })}</div>
  <div class="mt-4">${chips((o.vibes || ['Views', 'Cocktails', 'Chill', 'Good for groups', 'Loud after 10']).map(v => chip(v, { sm: true, line: true, go: 'explore-filtered' })))}</div>
  <div class="cp mu pad mt-1">Vibe tags from 23 Takes</div>
  <div class="sec">${sh('Popular here', { sub: 'Dishes and drinks tagged in Takes' })}<div class="shelf">${(o.popular || [['Dawa cocktail', '14 Takes', 'cup'], ['Mbuzi skewers', '9 Takes', 'grill'], ['Mango mojito', '6 Takes', 'glass']]).map(([n, c, i]) => `<div class="card" style="width:150px">${ic(i, 'lg')}<div class="hl mt-2">${n}</div><div class="fn mu">${c}</div></div>`).join('')}</div></div>
  <div class="sec">${grp([li({ t: 'Tell me if a table frees up', s: 'Alerts only. We never book without your tap.', lead: tile('primary-fill', 'bell'), chev: true, go: 'place-alert' })])}</div>
  <div class="sec">${sh('Takes', { see: 'takes', seeLabel: o.allTakes || 'All 23' })}<div class="pad col" style="gap:8px">${o.takes || MLIMA_TAKE}</div></div>
  <div class="sec">${sh('Talked about online', { see: 'social-sources', seeLabel: 'Sources' })}<div class="pad"><x-a class="card row" data-go="social-sources" style="gap:12px">${ic('trend', 'lg')}<span class="grow sbd"><b class="tnum">80+</b> mentions this week<br><span class="fn mu">Example numbers · news and guides, Plansy</span></span>${ic('chevR', 'sm')}</x-a></div></div>
  <div class="sec">${grp([li({ t: 'Hours', val: o.hours || '4pm–1am', chev: true }), li({ t: 'Address', s: o.address || '9th floor, a made-up tower, Westlands', chev: true }), li({ t: 'Phone', val: '07xx xxx xxx' }), li({ t: 'Facts checked', val: '6 Dec', s: 'From the venue’s own page and a map listing' })], 'Facts')}</div>
  ${o.noEvents ? '' : `<div class="sec">${sh('On here')}<div class="shelf">${eventCard(E.sundown)}</div></div>`}<div style="height:24px"></div>`;

screen('place-guest', { t: 'Place page, no account', row: '3.2', f: 'F4, F10', d: 'The same page without an account: Save works on the phone; Add to plan and Book with Tilly ask for an account first, with Keep on this phone.' }, asGuest(() => phone(placeBody(), { notop: true, onArt: true })));
screen('place', { t: 'Place page', row: '3.2', f: 'F10, T23, T25, T26, T31, T44', d: 'Full place page: art or photo, open and checked date, why it’s a match, booking status, Add to plan (the one filled button), Book with Tilly, vibe tags, Popular here, alerts, Takes, buzz, facts.' }, () => phone(placeBody(), { notop: true, onArt: true }));
screen('place-2', { t: 'Place page, scrolled', row: '3.2', f: 'T26, T28, T31, F22', d: 'Vibe tags, Popular here, the table alert, Takes and buzz.' }, () => phone(placeBody(), { notop: true, scroll: 560, title: 'Mlima Rooftop' }));
screen('place-3', { t: 'Place page, facts', row: '3.2', f: 'T25', d: 'Facts with the date they were checked and where they came from; events at the place.' }, () => phone(placeBody(), { notop: true, scroll: 1100, title: 'Mlima Rooftop' }));

screen('why-this', { t: 'Why this', row: '3.2', f: 'T23', d: 'What made the score, the personalisation switch and Not for me, one tap from every card.' }, () => phone(placeBody(), {
  notop: true, over: sheet(`<div class="pad"><div class="t2">Why Mlima Rooftop: 92%</div><div class="mt-3 col" style="gap:10px">
  ${[['users', '4 friends saved it'], ['pin', 'In Westlands, the area you chose'], ['clock', 'Open till 1am tonight'], ['heart', 'You like rooftops (your taste pick)']].map(([i, t]) => `<div class="row sbd">${ic(i, 'sm')}${t}</div>`).join('')}</div>
  <div class="fn mu mt-3">Venues can’t pay for a score, a reason or a place in a row.</div></div>
  <div class="mt-4">${grp([li({ t: 'Use my taste and friends', sw: true }), li({ t: 'Not for me', s: 'Hide it; undo from Me', go: 'explore' })])}</div>`, { back: 'place' })
}));

screen('place-alert', { t: 'Tell me if a table frees up', row: '3.2', f: 'T28', d: 'An alert only: we tell you when a table or ticket frees up; nothing is booked or held for you.' }, () => phone(placeBody(), {
  notop: true, over: sheet(`<div class="pad"><div class="t2">Tell me if a table frees up</div><div class="mt-4">${grp([li({ t: 'Day', val: 'Fri 12 Dec', chev: true }), li({ t: 'Time', val: '7pm to 9pm', chev: true }), li({ t: 'People', val: '6', chev: true })])}</div>
  <div class="fn mu mt-3">We check the venue’s booking page. If a table shows up, you get one alert. We don’t book or hold it for you.</div><div class="mt-4">${btn('Turn on alert', { go: 'place' })}</div>${btn('Not now', { kind: 'plain', go: 'place' })}</div>`, { back: 'place' })
}));

screen('add-to-plan', { t: 'Add to plan', row: '3.2', f: 'F10, F12', d: 'From a place: pitch it to a plan that is open, or start a new plan with it.' }, () => phone(placeBody(), {
  notop: true, over: sheet(`<div class="pad"><div class="t2">Add Mlima Rooftop to…</div></div><div class="mt-3">${grp([
    li({ t: 'Friday choma night', s: 'Already pitched by Zawadi · you have 1 of 2 pitches left', lead: `<span class="art" style="width:44px;height:44px;border-radius:10px;flex:none">${artImg('nyama-choma')}</span>`, chev: true, go: 'plan-join' }),
    li({ t: 'Saturday brunch', s: 'Decided: Chai na Chapo', lead: `<span class="art" style="width:44px;height:44px;border-radius:10px;flex:none">${artImg('brunch')}</span>`, val: 'Closed' }),
  ])}</div><div class="pad mt-4">${btn('New plan with this place', { kind: 'tint', icon: 'plus', go: 'new-plan' })}</div>`, { back: 'place' })
}));

screen('book-tilly', { t: 'Book with Tilly (entry)', row: '3.2', f: 'F9 entry only', d: 'Entry point only. The booking flow, its status screen and Tilly’s messages are row 3.5, another session.' }, () => phone(placeBody(), {
  notop: true, over: sheet(`<div class="pad"><div class="row">${tag('Tilly', 'tilly', 'sparkle')}</div><div class="t2 mt-2">Book Mlima Rooftop</div>
  <div class="mt-4">${grp([li({ t: 'People', val: '6', chev: true }), li({ t: 'When', val: 'Fri, 8pm', chev: true })])}</div>
  <div class="callout tilly mt-4">${ic('info', 'sm')}<span>Entry point only. The booking status is not drawn yet: what Tilly sends and the venue’s answer are row 3.5, and who confirms the winner is row 3.4. Nothing is booked from here.</span></div>
  <div class="mt-4">${btn('Continue', { go: 'place' })}</div></div>`, { back: 'place' })
}));

screen('event', { t: 'Event page', row: '3.2', f: 'F10, T25, T44', d: 'An event: when, where, price, what the ticket seller said and when we checked, Add to plan.' }, () => phone(`
  <div class="art" style="height:320px;border-radius:0">${artImg('live-music')}<div class="scrim"></div><div style="position:absolute;top:54px;left:16px;right:16px" class="row">${gb('chevL', { go: 'explore', art: true })}<span class="grow"></span>${gb('share', { art: true })}</div>
  <div class="ov"><h1 class="t1" style="color:#FFFFFF">Benga Thursday</h1><div class="sbd">Thu 11 Dec · 9pm · Sauti Lounge</div></div></div>
  <div class="pad mt-3 row">${tag('Few left', 'wn')}<span class="fn t-2">The ticket seller said so 2h ago</span></div>
  <x-a class="pad mt-3" data-go="why-this" style="display:block"><div class="card row" style="gap:12px"><span class="match flat" style="height:40px;min-width:52px;font-size:17px">86%</span><span class="grow reason"><b>You like live music</b> · 2 friends are going</span>${ic('chevR', 'sm')}</div></x-a>
  <div class="pad mt-4 btns">${btn('Add to plan', { go: 'add-to-plan', icon: 'plus' })}${btn('Tickets', { kind: 'tint', icon: 'ticket', go: 'event' })}</div>
  <div class="sec">${grp([li({ t: 'Price', val: 'KES 1,000' }), li({ t: 'Venue', val: 'Sauti Lounge', chev: true, go: 'place' }), li({ t: 'Checked', val: 'Today 4pm', s: 'From the ticket seller’s page' })])}</div>`, { notop: true, onArt: true }));
