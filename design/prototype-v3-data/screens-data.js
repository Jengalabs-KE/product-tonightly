/* Plan 19, row U1: the app on the full data. Today and the trending feed, Explore by area and the map, the place page
   full and bare with "checked on" dates, the events list for the next 14 days, and the empty, stale, error, offline and
   low-data states. Every source is credited; a paused source's block has its own state. Made-up places and numbers. */

/* "Today" in this board is Thursday 11 Dec. Places refresh weekly, events daily, trends hourly. */
const SRC = {
  osm: 'OpenStreetMap', ovt: 'Overture', fsq: 'Foursquare open places', claim: 'the venue (claimed page)', site: 'the venue’s own site',
  gmp: 'Google Maps public page', ttc: 'TikTok Creative Center', ig: 'Instagram public counts', tix: 'the ticket seller’s page', takes: 'Plansy Takes',
};
const credit = (from, when) => `<span class="cp mu">From ${from}${when ? ` · checked ${when}` : ''}</span>`;
const fresh = (t, tone = 'ok') => tag(t, tone, tone === 'wn' ? 'clock' : 'check');
const staleBanner = (text, go) => `<div class="pad mt-2">${callout('wn', 'clock', `${text}${go ? ` <x-a class="fn-em" data-go="${go}">Refresh</x-a>` : ''}`)}</div>`;
const AREAS = [['Westlands', '240+'], ['Kilimani', '180+'], ['Karen', '90+'], ['CBD', '150+'], ['Kileleshwa', '70+'], ['Lavington', '60+']];
const areaChips = on => chips(AREAS.map(([a]) => chip(a, { on: a === on, line: a !== on, go: 'explore-area' })));

/* a trend row: rank, place, rounded-down counts, sources; never a poster's name, handle or photo */
const trendRow = (n, p, count, src, go = 'trending-why', o = {}) => `<x-a class="li" data-go="${go}" style="align-items:center;padding:10px 16px">
  <span class="tnum hl" style="width:22px;flex:none;text-align:center">${n}</span><span class="art" style="width:56px;height:56px;border-radius:12px;flex:none">${artImg(p.art)}</span>
  <span class="tt"><b class="hl ell">${p.n}</b><span>${p.k} · ${p.a}</span><span class="cp mu">${count} · ${src}</span></span>${o.up ? tag(o.up, 'ok', 'trend') : ''}</x-a>`;

/* ---------- Today and the trending feed ---------- */
const todayBody = (o = {}) => `
  ${largeTitle('Today', gb('search', { go: 'explore-area' }) + gb('user', { go: 'me' }))}
  <div class="pad row" style="gap:6px"><x-a class="chip glass" data-go="explore">${ic('pin', 'sm')}Westlands${ic('chevD', 'sm')}</x-a><span class="fn mu">Thu 11 Dec · 6pm</span></div>
  ${o.error ? `<div class="pad mt-3">${callout('er', 'info', 'Some rows didn’t load. What you see is from 5:40pm. <x-a class="fn-em" data-go="today">Try again</x-a>')}</div>` : ''}
  <div class="sec">${sh('Tonight near you', { see: 'explore-area', sub: 'Open now within 3 km, best match first' })}
    <div class="shelf">${placeCard(P.mlima, { size: 'tall' })}${placeCard(P.sauti, { size: 'tall' })}${placeCard(P.stage, { size: 'tall' })}</div></div>
  <div class="sec">${sh('Trending in Nairobi', { see: 'trending', sub: o.staleTrends ? 'Counts from 2pm. Trends refresh every hour.' : 'Updated 20 min ago' })}
    ${o.staleTrends ? `<div class="pad">${fresh('Counts from 4 hours ago', 'wn')}</div>` : ''}
    ${o.noTrends ? `<div class="pad"><div class="card">${empty('empty-search', 'Trends are paused', 'Trend counts are switched off for now. Places and events still show.', btn('See places instead', { kind: 'tint', go: 'explore' }))}</div></div>`
    : `<div class="grp">${trendRow(1, P.stage, '120+ posts this week', 'TikTok, Instagram', 'trending-why', { up: 'Rising' })}${trendRow(2, P.mlima, '80+ posts', 'Instagram')}</div>`}</div>
  <div class="sec">${sh('What’s on', { see: 'events', sub: 'Next 14 days in Nairobi' })}
    ${o.error ? `<div class="pad"><div class="card">${empty('offline', 'Events didn’t load', 'Check your connection, then try again.', btn('Try again', { kind: 'tint', go: 'today' }))}</div></div>`
    : `<div class="shelf">${eventCard(E.benga)}${eventCard(E.sundown)}${eventCard(E.market)}</div>`}</div>
  <div class="sec">${sh('New this week', { see: 'explore-area' })}<div class="shelf">${placeCard(P.chapo)}${placeCard(P.leaf)}</div></div>
  <div class="pad cp mu" style="padding-bottom:24px">Places from open maps, venue pages and Google Maps public pages. Trends from TikTok Creative Center and Instagram public counts. <x-a class="cp-em" data-go="sources">Sources</x-a></div>`;

screen('today', { t: 'Today on full data', row: 'U1', f: 'Today', d: 'Tonight near you, Trending in Nairobi with rounded counts and sources, What’s on (14 days), New this week. A sources line at the foot.' }, () => phone(todayBody(), { tab: 'today' }));
screen('today-stale', { t: 'Today, trends stale', row: 'U1', f: 'Today, stale', d: 'Trend counts are 4 hours old (trends refresh hourly): the row says so in amber and keeps showing the last counts.' }, () => phone(todayBody({ staleTrends: true }), { tab: 'today', scroll: 330, title: 'Today' }));
screen('today-paused', { t: 'Today, trends paused', row: 'U1', f: 'Today, source off', d: 'Both trend sources are switched off: the row says so plainly; no stale counts are shown as live.' }, () => phone(todayBody({ noTrends: true }), { tab: 'today', scroll: 330, title: 'Today' }));
screen('today-error', { t: 'Today, a row failed', row: 'U1', f: 'Today, error', d: 'One row failed to load: a banner with the time of what is shown, the failed row has its own Try again; the rest works.' }, () => phone(todayBody({ error: true }), { tab: 'today' }));
screen('today-empty', { t: 'Today, thin area', row: 'U1', f: 'Today, empty', d: 'Few places open in Karen at 7am: rows with no items are hidden, and one card points to a busier area.' }, () => phone(`
  ${largeTitle('Today', gb('user', { go: 'me' }))}
  <div class="pad row" style="gap:6px"><x-a class="chip glass" data-go="explore">${ic('pin', 'sm')}Karen${ic('chevD', 'sm')}</x-a><span class="fn mu">Thu 11 Dec · 7am</span></div>
  <div class="sec">${sh('Open now near you')}<div class="shelf">${placeCard(P.chapo)}</div></div>
  <div class="pad mt-4"><div class="card">${empty('empty-plans', 'Quiet in Karen right now', 'Most places here open after 10am. Kilimani has 12 open now.', btn('Show Kilimani', { kind: 'tint', go: 'explore-area' }))}</div></div>`, { tab: 'today' }));

screen('trending', { t: 'Trending feed', row: 'U1', f: 'Trending', d: 'Places and events by trend counts this week. Counts are rounded down; each row names its sources; no poster, handle or photo of a person.' }, () => phone(`
  ${navBar('Trending in Nairobi', { back: 'today' })}
  <div class="pad">${seg([['Places', 'trending'], ['Events', 'events']], 0)}</div>
  <div class="mt-2">${chips([chip('All Nairobi', { on: true, go: 'trending' }), chip('Westlands', { line: true, go: 'trending' }), chip('Karen', { line: true, go: 'trending-none' })])}</div>
  <div class="pad mt-2 row" style="gap:6px">${fresh('Updated 20 min ago')}<span class="cp mu">Counts this week</span></div>
  <div class="grp mt-3">${trendRow(1, P.stage, '120+ posts', 'TikTok, Instagram', 'trending-why', { up: 'Rising' })}${trendRow(2, P.mlima, '80+ posts', 'Instagram')}${trendRow(3, P.kona, '60+ posts', 'TikTok')}${trendRow(4, P.moto, '40+ posts', 'Instagram')}${trendRow(5, P.chapo, '20+ posts', 'Instagram', 'trending-why', { up: 'New' })}</div>
  <div class="pad mt-3 cp mu">We count public posts that name a place. We keep the count, never who posted. <x-a class="cp-em" data-go="sources">How we count</x-a></div>`, {}));
screen('trending-why', { t: 'Why it’s trending', row: 'U1', f: 'Trending', d: 'One place’s counts by source and day, rounded down, with the time each was checked. Opens the place page.' }, () => phone(`
  ${navBar('Why it’s trending', { back: 'trending' })}
  <div class="pad"><x-a class="card row" data-go="place" style="gap:12px"><span class="art" style="width:56px;height:56px;border-radius:12px;flex:none">${artImg('matatu-art')}</span><span class="grow"><b class="hl">Stage Nine Bar</b><br><span class="fn mu">Bar · CBD</span></span>${ic('chevR', 'sm')}</x-a></div>
  <div class="mt-4">${grp([li({ t: 'TikTok', s: 'Creative Center public trend page', val: '70+' }), li({ t: 'Instagram', s: 'Public post counts', val: '50+' }), li({ t: 'Takes on Plansy', val: '6' })], 'Posts this week', 'Checked 5:40pm. Numbers are rounded down.')}</div>
  <div class="pad mt-3"><div class="card"><div class="fn-em">This week</div><div class="row mt-2" style="align-items:flex-end;gap:8px;height:80px">${[18, 22, 30, 41, 55, 70, 80].map((h, i) => `<span class="grow" style="height:${h}px;border-radius:6px;background:var(--primary-fill)" title="day ${i + 1}"></span>`).join('')}</div><div class="row cp mu mt-1"><span class="grow">Fri</span><span>Thu</span></div></div></div>`, {}));
screen('trending-stale', { t: 'Trending, stale', row: 'U1', f: 'Trending, stale', d: 'The last trend run is over 2 hours old: an amber note with the time, and counts are not called live.' }, () => phone(`
  ${navBar('Trending in Nairobi', { back: 'today' })}
  <div class="pad">${seg([['Places', 'trending'], ['Events', 'events']], 0)}</div>
  ${staleBanner('These counts are from 2pm. Trends normally refresh every hour.', 'trending-error')}
  <div class="grp mt-3">${trendRow(1, P.stage, '120+ posts', 'TikTok, Instagram')}${trendRow(2, P.mlima, '80+ posts', 'Instagram')}${trendRow(3, P.kona, '60+ posts', 'TikTok')}</div>`, {}));
screen('trending-error', { t: 'Trending, failed to load', row: 'U1', f: 'Trending, error', d: 'The trending feed failed to load (reached by Refresh on the stale feed): plain words, Try again, no old counts shown as live. Nothing else on the screen fails.' }, () => phone(`
  ${navBar('Trending in Nairobi', { back: 'today' })}
  <div class="pad">${seg([['Places', 'trending'], ['Events', 'events']], 0)}</div>
  <div class="pad mt-4">${empty('offline', 'Trending didn’t load', 'Something went wrong on our side. Places and events still work.', btn('Try again', { kind: 'tint', go: 'trending' }))}</div>
  <div class="pad">${btn('Explore by area', { kind: 'plain', go: 'explore' })}</div>`, {}));
screen('trending-none', { t: 'Trending, nothing yet', row: 'U1', f: 'Trending, empty', d: 'No place in Karen has enough posts this week (every source is on): an empty feed said plainly, with a way back to all of Nairobi.' }, () => phone(`
  ${navBar('Trending in Nairobi', { back: 'trending' })}
  <div class="pad">${seg([['Places', 'trending'], ['Events', 'events']], 0)}</div>
  <div class="mt-2">${chips([chip('All Nairobi', { line: true, go: 'trending' }), chip('Westlands', { line: true, go: 'trending' }), chip('Karen', { on: true, go: 'trending-none' })])}</div>
  <div class="pad mt-4">${empty('empty-search', 'Nothing trending in Karen', 'A place needs 20+ public posts this week to show here. No source is paused.', btn('Show all of Nairobi', { kind: 'tint', go: 'trending' }))}</div>`, {}));
screen('trending-empty', { t: 'Trending, one source off', row: 'U1', f: 'Trending, source off', d: 'TikTok counts are switched off: rows show Instagram counts only and say so; nothing from the paused source shows.' }, () => phone(`
  ${navBar('Trending in Nairobi', { back: 'today' })}
  <div class="pad mt-2">${callout('pri', 'info', 'TikTok counts are paused for now. These use Instagram public counts only.')}</div>
  <div class="grp mt-3">${trendRow(1, P.mlima, '80+ posts', 'Instagram')}${trendRow(2, P.stage, '50+ posts', 'Instagram')}</div>
  <div class="pad mt-3">${empty('empty-search', '', 'Fewer places than usual have counts this week.', btn('Explore by area', { kind: 'tint', go: 'explore' }))}</div>`, {}));

/* ---------- Explore by area and the map ---------- */
/* a saved row with no open status: offline, we do not know if it is open now (see review finding 5) */
const offRow = (p, line, to) => `<x-a class="li"${go(to)} style="align-items:flex-start;padding:10px 16px"><span class="art" style="width:72px;height:72px;border-radius:12px;flex:none">${artImg(p.art)}</span><span class="tt"><b class="hl ell">${p.n}</b><span>${p.k} · ${p.a}</span><span class="reason" style="color:var(--text-2)">${line}</span></span></x-a>`;
const savedRows = () => `${offRow(P.mlima, 'Saved at 5:12pm · checked 8 Dec', 'place-error')}${offRow(P.kona, 'Saved at 5:12pm · hours not known', 'place-bare')}`;
screen('explore', { t: 'Explore by area', row: 'U1', f: 'Explore by area', d: 'Nairobi’s areas with rounded place counts, open now, and what each is good for. Map one tap away.' }, () => phone(`
  ${largeTitle('Explore', gb('map', { go: 'explore-map' }))}
  <div class="pad"><x-a class="search" data-go="explore-area">${ic('search', 'sm')}Places, food, areas</x-a></div>
  <div class="mt-3">${quickChips()}</div>
  <div class="sec">${sh('By area', { sub: 'Going-out places we know in each area' })}<div class="pad col" style="gap:10px">
  ${AREAS.slice(0, 4).map(([a, n], i) => `<x-a class="card row" data-go="explore-area" style="gap:12px"><span class="art" style="width:64px;height:64px;border-radius:12px;flex:none">${artImg(['rooftop', 'nyama-choma', 'garden', 'matatu-art'][i])}</span><span class="grow"><b class="hl">${a}</b><br><span class="fn mu">${n} places · ${['30+ open now', '20+ open now', '8 open now', '20+ open now'][i]}</span><div class="reason">${['Rooftops, live music, late bars', 'Choma, brunch, cafés', 'Gardens, quiet dinners', 'Cheap rounds, matatu art'][i]}</div></span>${ic('chevR', 'sm')}</x-a>`).join('')}
  </div></div><div class="pad cp mu mt-2" style="padding-bottom:24px">Counts are rounded down. Places refresh every week.</div>`, { tab: 'explore' }));
screen('explore-area', { t: 'An area: Westlands', row: 'U1', f: 'Explore by area', d: 'One area as a list: kind chips, open now, each place with its checked date. Tap a place for the full page.' }, () => phone(`
  ${navBar('Westlands', { back: 'explore', right: gb('map', { go: 'explore-map' }) })}
  <div>${areaChips('Westlands')}</div><div class="mt-2">${quickChips(['open'])}</div>
  <div class="pad mt-3 row"><span class="hl grow">30+ open now</span><span class="fn mu">Best match first</span></div>
  <div class="grp mt-2">${listCard(P.mlima)}${listCard(P.sauti)}${listCard(P.kona, { go: 'place-bare' })}</div>
  <div class="pad mt-2 cp mu">Checked this week: most places on 8 Dec. <x-a class="cp-em" data-go="sources">Sources</x-a></div>`, {}));
screen('explore-map', { t: 'Map', row: 'U1', f: 'Map', d: 'The drawn map with photo pins; the credit for the open map data sits on the map. No paid tiles or keys.' }, () => phone(`
  <div class="map">${mapSvg()}</div>${mapPins(false)}${mapChrome()}
  <div style="position:absolute;left:12px;bottom:300px;z-index:11" class="cp mu">© OpenStreetMap contributors</div>
  <div class="sheet" style="z-index:12;bottom:83px;padding-bottom:4px;border-radius:24px 24px 0 0;box-shadow:var(--elev)"><div class="grab"></div><div class="pad row"><span class="hl grow">30+ places open now</span><x-a class="fn-em pt" data-go="explore-area">List</x-a></div>${listCard(P.mlima)}</div>`, { tab: 'explore', notop: true }));
screen('explore-map-pin', { t: 'Map, pin tapped', row: 'U1', f: 'Map', d: 'The tapped pin’s card: kind, distance, open status and the checked date. Tap for the place page.' }, () => phone(`
  <div class="map">${mapSvg()}</div>${mapPins(true)}${mapChrome()}
  <div style="position:absolute;left:12px;right:12px;bottom:95px;z-index:15"><x-a class="card row" data-go="place" style="box-shadow:var(--elev);gap:12px;align-items:flex-start"><span class="art" style="width:84px;height:84px;border-radius:12px;flex:none">${artImg('rooftop')}</span><span class="grow"><span class="hl">Mlima Rooftop</span><br><span class="fn mu">Rooftop bar · 1.2 km · KES 1,800 pp</span><div class="mt-1 fn ok" style="font-weight:600">Open till 1am</div><div class="cp mu">Checked 8 Dec</div></span><span class="match flat">92%</span></x-a></div>`, { tab: 'explore', notop: true }));
screen('explore-empty', { t: 'Area, nothing matches', row: 'U1', f: 'Explore, empty', d: 'Filters leave nothing in Karen after midnight: say so, offer to drop a filter or switch area.' }, () => phone(`
  ${navBar('Karen', { back: 'explore' })}
  <div>${areaChips('Karen')}</div><div class="mt-2">${chips([chip('Open now', { on: true, icon: 'clock' }), chip('Live music', { on: true })])}</div>
  <div class="pad mt-4">${empty('empty-search', 'Nothing open with live music in Karen now', 'Westlands has 6 places with live music open now.', btn('Drop “Open now”', { kind: 'tint', go: 'explore-area' }))}</div>
  <div class="pad">${btn('Show Westlands', { kind: 'plain', go: 'explore-area' })}</div><div class="pad">${btn('See it on the map', { kind: 'plain', go: 'explore-map-empty', icon: 'map' })}</div>`, {}));
screen('explore-offline', { t: 'Explore offline', row: 'U1', f: 'Explore, offline', d: 'No connection: the list saved on the phone shows with its time and no open status; the map button opens the map-offline state; a place you have not saved opens place-error.' }, () => phone(`
  ${largeTitle('Explore', gb('map', { go: 'explore-map-offline' }))}
  <div class="pad"><div class="card">${empty('offline', 'You’re offline', 'This is the Westlands list from 5:12pm. Hours and open status may have changed.')}</div></div>
  <div class="grp mt-4">${savedRows()}</div>`, { tab: 'explore' }));
screen('explore-map-offline', { t: 'Map, offline', row: 'U1', f: 'Map, offline', d: 'Map tiles fail with no connection: no map is drawn, the saved list shows instead with its time, and Try again.' }, () => phone(`
  ${navBar('Map', { back: 'explore-offline' })}
  <div class="pad">${callout('wn', 'info', 'The map can’t load without a connection. Here is the list saved at 5:12pm. <x-a class="fn-em" data-go="explore-map">Try again</x-a>')}</div>
  <div class="grp mt-3">${savedRows()}</div>
  <div class="pad mt-2 cp mu">Hours and open status may have changed since 5:12pm.</div>`, {}));
screen('explore-map-empty', { t: 'Map, no pins', row: 'U1', f: 'Map, empty', d: 'The map is drawn but no place matches the filters here: no pins, a plain note, and a way to another area. Reached by “See it on the map” on explore-empty.' }, () => phone(`
  <div class="map">${mapSvg()}</div>${mapChrome(['Open now', 'Live music'])}
  <div style="position:absolute;left:12px;bottom:300px;z-index:11" class="cp mu">© OpenStreetMap contributors</div>
  <div class="sheet" style="z-index:12;bottom:83px;padding-bottom:4px;border-radius:24px 24px 0 0;box-shadow:var(--elev)"><div class="grab"></div><div class="pad">${empty('empty-search', 'No pins in Karen', 'Nothing open with live music in Karen now, so the map shows no pins. Move the map to another area.', btn('Show Westlands on the map', { kind: 'tint', go: 'explore-map' }))}</div></div>`, { tab: 'explore', notop: true }));
screen('explore-error', { t: 'Explore, failed to load', row: 'U1', f: 'Explore, error', d: 'The area list failed: plain words, Try again, and nothing made up in its place.' }, () => phone(`
  ${navBar('Kilimani', { back: 'explore' })}
  <div>${areaChips('Kilimani')}</div>
  <div class="pad mt-4">${empty('offline', 'Kilimani didn’t load', 'Something went wrong on our side. Your connection is fine.', btn('Try again', { kind: 'tint', go: 'explore-area' }))}</div>
  <div class="pad">${btn('Back to all areas', { kind: 'plain', go: 'explore' })}</div>`, {}));

/* ---------- the place page: full, bare, stale, photos ---------- */
const hoursList = (stale) => grp(['Mon–Wed 4pm–12am', 'Thu 4pm–1am (today)', 'Fri–Sat 2pm–2am', 'Sun 12pm–10pm'].map((h, i) => li({ t: h.split(' ')[0], val: h.split(' ').slice(1).join(' '), hl: i === 1 })), 'Hours', stale ? 'From the venue’s own site · checked 19 Nov · may have changed' : 'From the venue’s own site · checked 8 Dec');
const placeFull = () => `
  <div class="art" style="height:340px;border-radius:0">${artImg('rooftop')}<div class="scrim"></div>
    <div style="position:absolute;top:54px;left:16px;right:16px" class="row">${gb('chevL', { go: 'explore-area', art: true })}<span class="grow"></span>${gb('share', { art: true })}${gb('save', { art: true })}</div>
    <x-a class="tag glass" data-go="place-photos" style="position:absolute;right:16px;bottom:96px">${ic('layers', 'sm')}1 of 6</x-a>
    <div class="ov"><h1 class="t1" style="color:#FFFFFF">Mlima Rooftop</h1><div class="sbd">Rooftop bar · Westlands · 1.2 km</div><div class="cp" style="color:#FFFFFFCC">Photo: the venue’s own site</div></div></div>
  <div class="pad mt-3 row" style="gap:8px"><span class="fn ok" style="font-weight:600">Open till 1am</span>${fresh('Checked 8 Dec')}</div>
  <div class="pad mt-3"><div class="card row" style="gap:12px"><span class="row" style="gap:2px;color:var(--rating)">${ic('star', 'sm').repeat(4)}${ic('starO', 'sm')}</span><span class="grow"><b class="tnum">4.4</b> <span class="fn mu">· 1,200+ ratings</span><br>${credit(SRC.gmp, '8 Dec')}</span></div></div>
  <div class="pad mt-4 btns">${btn('Add to plan', { go: 'place', icon: 'plus' })}${btn('Book with Tilly', { kind: 'tint', go: 'tilly-near', icon: 'sparkle' })}</div>
  <div class="sec">${hoursList(false)}</div>
  <div class="sec">${sh('Menu and prices', { sub: 'What the venue lists online. Prices can change.' })}${grp([li({ t: 'Dawa cocktail', val: 'KES 750' }), li({ t: 'Mbuzi skewers', val: 'KES 1,100' }), li({ t: 'Tusker, 500 ml', val: 'KES 400' }), li({ t: 'Average a person', val: 'KES 1,800' })], '', 'From the venue’s own site · checked 8 Dec')}</div>
  <div class="sec">${sh('What’s on here', { see: 'events' })}<div class="shelf">${eventCard(E.sundown)}</div></div>
  <div class="sec">${grp([li({ t: 'Where this comes from', s: 'Each fact, its source and when we checked', lead: tile('primary-fill', 'info'), chev: true, go: 'place-sources' }), li({ t: 'Something wrong?', s: 'Tell us; the venue can fix it too', lead: tile('primary-fill', 'edit'), chev: true, go: 'place-sources' })])}</div><div style="height:24px"></div>`;
screen('place', { t: 'Place page, full', row: 'U1', f: 'Place page', d: 'All data: credited photo, open status, checked date, rating with its source and count, Add to plan, hours, menu and prices with source, what’s on, sources.' }, () => phone(placeFull(), { notop: true, onArt: true }));
screen('place-2', { t: 'Place page, hours and menu', row: 'U1', f: 'Place page', d: 'Scrolled: the week’s hours with today marked, menu and prices from the venue’s site, events here.' }, () => phone(placeFull(), { notop: true, scroll: 520, title: 'Mlima Rooftop' }));
screen('place-sources', { t: 'Place page, sources', row: 'U1', f: 'Place page, checked on', d: 'Every fact with its source and checked date; fields a source doesn’t give say so. Report a problem.' }, () => phone(`
  ${navBar('Where this comes from', { back: 'place' })}
  <div class="pad sbd">Mlima Rooftop. Places are checked every week.</div>
  <div class="mt-3">${grp([li({ t: 'Name, kind, address', s: `${SRC.ovt}, ${SRC.osm}`, val: '8 Dec' }), li({ t: 'Hours', s: SRC.site, val: '8 Dec' }), li({ t: 'Photos', s: `${SRC.site} (credited on each)`, val: '8 Dec' }), li({ t: 'Rating', s: SRC.gmp, val: '8 Dec' }), li({ t: 'Menu and prices', s: SRC.site, val: '8 Dec' }), li({ t: 'Events', s: SRC.tix, val: 'Today' }), li({ t: 'Phone', s: 'No source has it yet', val: '—' })], 'Facts')}</div>
  <div class="mt-4">${grp([li({ t: 'Report a problem', lead: tile('primary-fill', 'edit'), chev: true, go: 'place' }), li({ t: 'Is this your venue?', s: 'Claim the page for free and fix it', lead: tile('primary-fill', 'key'), chev: true, go: 'place' })])}</div>`, {}));
screen('place-error', { t: 'Place page, failed to load', row: 'U1', f: 'Place page, error', d: 'The place page failed to load (offline or our side): the name stays, plain words, Try again; nothing is made up in its place.' }, () => phone(`
  ${navBar('Mlima Rooftop', { back: 'explore-offline' })}
  <div class="pad mt-4">${empty('offline', 'Mlima Rooftop didn’t load', 'You may be offline, or something went wrong on our side. The page isn’t saved on this phone yet.', btn('Try again', { kind: 'tint', go: 'place' }))}</div>
  <div class="pad">${btn('Back to the list', { kind: 'plain', go: 'explore-offline' })}</div>`, {}));
screen('place-photos', { t: 'Photos, credited', row: 'U1', f: 'Place page', d: 'Photos of the place only, each credited to its source. No photos of people from social posts.' }, () => phone(`
  ${navBar('Photos', { back: 'place', close: true })}
  <div class="pad col" style="gap:12px">${[['rooftop', SRC.site], ['live-music', SRC.claim], ['garden', SRC.site]].map(([a, s]) => `<div><div class="art" style="height:220px;border-radius:16px">${artImg(a)}</div><div class="cp mu mt-1">Photo: ${s}</div></div>`).join('')}</div>`, {}));
screen('place-bare', { t: 'Place page, bare', row: 'U1', f: 'Place page, little data', d: 'No photo, no rating, no menu, no events: art stands in and says so, missing blocks are left out, and the page still helps.' }, () => phone(`
  <div class="art" style="height:260px;border-radius:0">${artImg('dj-night')}<div class="scrim"></div>
    <div style="position:absolute;top:54px;left:16px;right:16px" class="row">${gb('chevL', { go: 'explore-area', art: true })}<span class="grow"></span>${gb('save', { art: true })}</div>
    <div class="ov">${tag('Drawn art, no photo yet', 'glass')}<h1 class="t1 mt-2" style="color:#FFFFFF">Kona Late</h1><div class="sbd">Club · Westlands · 1.4 km</div></div></div>
  <div class="pad mt-3 row" style="gap:8px"><span class="fn mu">Hours not known</span>${fresh('Checked 8 Dec')}</div>
  <div class="pad mt-3">${callout('pri', 'info', 'We know little about this place yet: no photos, ratings or menu. Going? Leave a Take and help others.')}</div>
  <div class="pad mt-4 btns">${btn('Add to plan', { go: 'place-bare', icon: 'plus' })}${btn('Directions', { kind: 'tint', go: 'explore-map', icon: 'pin' })}</div>
  <div class="sec">${grp([li({ t: 'Address', s: 'A made-up street, Westlands' }), li({ t: 'Where this comes from', s: `${SRC.osm} · checked 8 Dec`, chev: true, go: 'place-sources' })], 'Facts')}</div>`, { notop: true, onArt: true }));
screen('place-stale', { t: 'Place page, stale', row: 'U1', f: 'Place page, stale', d: 'Last checked 22 days ago (places refresh weekly): an amber line on the page and on the hours; open status is not claimed.' }, () => phone(`
  <div class="art" style="height:300px;border-radius:0">${artImg('nyama-choma')}<div class="scrim"></div>
    <div style="position:absolute;top:54px;left:16px;right:16px" class="row">${gb('chevL', { go: 'explore-area', art: true })}<span class="grow"></span>${gb('save', { art: true })}</div>
    <div class="ov"><h1 class="t1" style="color:#FFFFFF">Moto Choma Garden</h1><div class="sbd">Nyama choma · Kilimani · 2.4 km</div><div class="cp" style="color:#FFFFFFCC">Photo: ${SRC.claim}</div></div></div>
  <div class="pad mt-3 row" style="gap:8px">${fresh('Checked 19 Nov', 'wn')}<span class="fn mu">Usually open till midnight</span></div>
  ${staleBanner('We haven’t checked this place for 3 weeks. Hours and prices may have changed.')}
  <div class="pad mt-4 btns">${btn('Add to plan', { go: 'place-stale', icon: 'plus' })}${btn('Book with Tilly', { kind: 'tint', go: 'tilly-near', icon: 'sparkle' })}</div>
  <div class="sec">${hoursList(true)}</div>`, { notop: true, onArt: true }));

/* ---------- events: the next 14 days in Nairobi ---------- */
const evRow = (e, day, o = {}) => `<x-a class="li" data-go="event" style="align-items:center;padding:10px 16px"><span class="art" style="width:56px;height:56px;border-radius:12px;flex:none">${artImg(e.art)}</span><span class="tt"><b class="hl ell">${e.n}</b><span>${day} · ${e.at}</span><span class="cp mu">${e.price}${o.src ? ' · ' + o.src : ''}</span></span>${o.tag || ''}</x-a>`;
const eventsHead = on => `${navBar('What’s on', { back: 'today' })}<div class="pad">${seg([['Places', 'trending'], ['Events', 'events']], 1)}</div>
  <div class="mt-2">${chips([chip('Next 14 days', { on: on === 0, go: 'events' }), chip('Tonight', { on: on === 1, go: 'events-empty' }), chip('Tickets', { on: on === 2, line: on !== 2, go: 'events-source-off' }), chip('This weekend', { go: 'events' }), chip('Free', { go: 'events' }), chip('Live music', { line: true, go: 'events' })])}</div>`;
screen('events', { t: 'Events, next 14 days', row: 'U1', f: 'Events list', d: 'By day, Nairobi time, from today to 24 Dec; no past events. Each event names where it came from; updated daily.' }, () => phone(`
  ${eventsHead(0)}<div class="pad mt-2 row" style="gap:6px">${fresh('Updated today 6am')}<span class="cp mu">Thu 11 to Wed 24 Dec</span></div>
  <div class="gh mt-3">Tonight, Thu 11 Dec</div><div class="grp">${evRow(E.benga, '9pm', { src: 'ticket seller', tag: tag('Few left', 'wn') })}</div>
  <div class="gh">Fri 12 Dec</div><div class="grp">${evRow(E.sundown, '5pm', { src: 'venue site' })}</div>
  <div class="gh">Sat 13 Dec</div><div class="grp">${evRow(E.market, '6pm', { src: 'venue site' })}${evRow(E.dj, '11pm', { src: 'ticket seller' })}</div>
  <div class="pad mt-3 cp mu" style="padding-bottom:24px">20+ more up to Wed 24 Dec</div>`, {}));
screen('events-empty', { t: 'Events, none tonight', row: 'U1', f: 'Events list, empty', d: 'Nothing listed for tonight in the filter: say so, show the next days.' }, () => phone(`
  ${eventsHead(1)}<div class="pad mt-4">${empty('empty-plans', 'Nothing listed for tonight', 'The next events are on Friday.', btn('See the next 14 days', { kind: 'tint', go: 'events' }))}</div>`, {}));
screen('events-stale', { t: 'Events, not updated today', row: 'U1', f: 'Events list, stale', d: 'The daily event run didn’t finish: amber note with the date of the last update; past events are still removed by time.' }, () => phone(`
  ${eventsHead(0)}${staleBanner('Events were last updated yesterday at 6am. Times and prices may have changed.', 'events')}
  <div class="gh mt-3">Tonight, Thu 11 Dec</div><div class="grp">${evRow(E.benga, '9pm', { src: 'ticket seller' })}</div>
  <div class="gh">Fri 12 Dec</div><div class="grp">${evRow(E.sundown, '5pm', { src: 'venue site' })}</div>`, {}));
screen('events-source-off', { t: 'Events, a source off', row: 'U1', f: 'Events list, source off', d: 'Tickets chip while the ticket seller’s pages are switched off: the list says so and shows only free events from venue sites; nothing from the paused source shows, and no ticket prices.' }, () => phone(`
  ${eventsHead(2)}<div class="pad mt-2">${callout('pri', 'info', 'Ticket seller pages are paused for now, so ticketed events are not shown. Free events from venue sites are below. <x-a class="fn-em" data-go="sources">Sources</x-a>')}</div>
  <div class="gh mt-3">Fri 12 Dec</div><div class="grp">${evRow(E.sundown, '5pm', { src: 'venue site' })}</div>
  <div class="gh">Sat 13 Dec</div><div class="grp">${evRow(E.market, '6pm', { src: 'venue site' })}</div>`, {}));
screen('events-error', { t: 'Events, failed to load', row: 'U1', f: 'Events list, error', d: 'The list failed to load: plain words and Try again.' }, () => phone(`
  ${eventsHead(0)}<div class="pad mt-4">${empty('offline', 'Events didn’t load', 'Check your connection, then try again.', btn('Try again', { kind: 'tint', go: 'events' }))}</div>`, {}));
screen('event', { t: 'Event page', row: 'U1', f: 'Events list', d: 'One event: when (Nairobi time), where, price, where it came from and when we checked.' }, () => phone(`
  <div class="art" style="height:300px;border-radius:0">${artImg('live-music')}<div class="scrim"></div><div style="position:absolute;top:54px;left:16px;right:16px" class="row">${gb('chevL', { go: 'events', art: true })}<span class="grow"></span>${gb('share', { art: true })}</div>
  <div class="ov"><h1 class="t1" style="color:#FFFFFF">Benga Thursday</h1><div class="sbd">Thu 11 Dec · 9pm · Sauti Lounge</div></div></div>
  <div class="pad mt-3 row" style="gap:8px">${tag('Few left', 'wn')}${fresh('Checked today 4pm')}</div>
  <div class="pad mt-4 btns">${btn('Add to plan', { go: 'event', icon: 'plus' })}${btn('Tickets', { kind: 'tint', icon: 'ticket', go: 'event' })}</div>
  <div class="sec">${grp([li({ t: 'Price', val: 'KES 1,000' }), li({ t: 'Venue', val: 'Sauti Lounge', chev: true, go: 'place' }), li({ t: 'Source', s: SRC.tix, val: 'Today' })])}</div>`, { notop: true, onArt: true }));

/* ---------- sources and low data ---------- */
screen('sources', { t: 'Where the data comes from', row: 'U1', f: 'Sources', d: 'Every source, what it gives and how fresh it is. A paused source says paused and its data is not shown.' }, () => phone(`
  ${navBar('Sources', { back: 'today' })}
  <div class="pad sbd">Plansy shows going-out places, events and trends from these sources. We keep venue facts and counts, never people’s names, handles or photos.</div>
  <div class="mt-3">${grp([li({ t: 'Open maps', s: `${SRC.ovt}, ${SRC.osm}, ${SRC.fsq}`, val: 'Weekly' }), li({ t: 'Venue sites and claimed pages', s: 'Hours, photos, menus, prices', val: 'Weekly' }), li({ t: 'Google Maps public pages', s: 'Hours and ratings', val: 'Weekly' }), li({ t: 'Ticket and event pages', s: 'Events for the next 14 days', val: 'Daily' }), li({ t: 'TikTok Creative Center', s: 'Trend counts', val: 'Paused', right: '' }), li({ t: 'Instagram public counts', s: 'Trend counts', val: 'Hourly' })], 'Sources')}</div>
  <div class="pad cp mu mt-2">A venue can ask us to fix or remove its data; we act within 24 hours.</div>`, {}));
screen('low-data', { t: 'Low data on', row: 'U1', f: 'Low data', d: 'With low data on, photos load only when tapped and the map waits; lists and dates still show.' }, () => phone(`
  ${largeTitle('Explore')}<div class="pad">${callout('pri', 'data', 'Low data is on. Photos load when you tap them. <x-a class="fn-em" data-go="me">Change</x-a>')}</div>
  <div class="grp mt-3">${['Mlima Rooftop', 'Sauti Lounge', 'Moto Choma Garden'].map((n, i) => li({ t: n, s: ['Rooftop bar · Open till 1am · checked 8 Dec', 'Live music bar · Opens 6pm · checked 8 Dec', 'Nyama choma · Open till midnight · checked 8 Dec'][i], lead: tile('primary-fill', 'pin'), chev: true, go: 'place' })).join('')}</div>`, { tab: 'explore' }));
