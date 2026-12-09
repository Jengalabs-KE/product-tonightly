/* Row 3.1: Today. Immersive rows that follow the time and the day (F7, T22 to T25, T27 to T30). */
const timeChips = on => chips(['Right now', 'Tonight', 'Tomorrow', 'This weekend', 'Late night'].map((l, i) =>
  chip(l, { on: i === on, icon: i === 0 ? 'bolt' : '', go: [LOC ? 'today-late' : 'location-consent-now', 'today', 'today', 'today-weekend', LOC ? 'today-late' : 'location-consent-now'][i] })));
const todayTop = (o = {}) => `
  <div class="lt" style="padding-bottom:0"><div><h1>Today</h1><x-a class="row fn t-2" data-go="area-switch" style="gap:4px;margin-top:2px">${o.when || 'Thursday evening'} · <b class="pt" style="font-weight:600">${o.area || 'Westlands'}</b>${ic('chevD', 'sm')}</x-a></div><div class="row">${gb('link', { go: 'paste-link' })}${gb('bell', { go: 'activity', dot: true })}</div></div>
  <div class="pad mt-3"><x-a class="search" data-go="tilly-entry">${ic('sparkle', 'sm')}<span>Ask Tilly: “cheap rooftop for 6 tonight”</span></x-a></div>
  <div class="mt-3">${timeChips(o.chip === undefined ? 1 : o.chip)}</div>`;

const livePlan = () => MODE === 'friend'
  ? `<x-a class="pad mt-4" data-go="join" style="display:block"><div class="art" style="height:190px">${artImg('nyama-choma')}<div class="scrim"></div><span class="tl">${tag('Amani invited you', 'glass')}</span>
  <div class="ov"><div class="t3" style="color:#FFFFFF">Friday choma night</div><div class="fn">Join and pitch by 6pm · 5 of 6 joined</div><div class="row mt-2">${avs(PEOPLE.slice(0, 4), 1)}<span class="grow"></span><span class="btn sm on-art tint">Join and pitch</span></div></div></div></x-a>`
  : `<x-a class="pad mt-4"${go('plan-join')} style="display:block"><div class="art" style="height:190px">${artImg('nyama-choma')}<div class="scrim"></div><span class="tl">${tag('Your plan', 'glass')}</span>
  <div class="ov"><div class="t3" style="color:#FFFFFF">Friday choma night</div><div class="fn">5 joined · 2 pitches · pitching closes 6pm</div><div class="row mt-2">${avs(PEOPLE.slice(0, 4), 1)}<span class="grow"></span><span class="btn sm on-art tint">Pitch a spot</span></div></div></div></x-a>`;

const socialCard = (p, n, src) => `<x-a class="pc"${go('social-sources')}><div class="art">${artImg(p.art)}<span class="tr"><span class="match">${p.m}%</span></span></div><div class="nm ell">${p.n}</div><div class="fn"><b class="tnum">${n}</b> <span class="mu">mentions this week</span></div><div class="cp mu ell">${src}</div></x-a>`;

const trendRow = (tabOn = 0) => `<div class="sec">${sh('Trending in Westlands', { see: 'explore', sub: 'Rising against each place’s own normal week' })}
  <div class="pad" style="margin-bottom:12px">${seg([['Trending', 'today'], ['New and rising', 'today-new'], ['Reliable', 'today-reliable']], tabOn)}</div>
  <div class="shelf">${(tabOn === 0 ? [P.stage, P.mlima, P.sauti] : tabOn === 1 ? [P.chapo, P.stage, P.kona] : [P.moto, P.leaf, P.mlima]).map((p, i) =>
    `<div style="position:relative">${placeCard(p, { tag: tabOn === 0 ? tag(['Up 3× this week', 'Up 2× this week', 'Up 60%'][i], 'glass', 'trend') : tabOn === 1 ? tag(['Opened 3 weeks ago', 'New on Plansy', 'New night'][i], 'glass') : tag(['Good every week', '4.6 · 80 Takes', 'Steady for a year'][i], 'glass') })}</div>`).join('')}</div></div>`;

const socialRow = () => `<div class="sec">${sh('Talked about online', { see: 'social-sources', seeLabel: 'Sources', sub: 'Example numbers · counts rounded down · venues can’t pay to appear' })}
  <div class="shelf">${socialCard(P.sauti, '120+', 'Ticket site, news, Plansy')}${socialCard(P.mlima, '80+', 'News and guides, Plansy')}${socialCard(P.stage, '40+', 'Posters, Plansy')}</div></div>`;

const whatsOn = () => `<div class="sec">${sh('What’s on nearby', { see: 'explore' })}<div class="shelf">${eventCard(E.benga)}${eventCard(E.sundown)}${eventCard(E.market)}</div></div>`;
const wantRow = (guest) => `<div class="sec">${sh('Want to go', { see: 'me', sub: guest ? 'Saved on this phone only' : '' })}<div class="shelf">${placeCard(P.leaf, { size: 'sq', tag: tag('From a link', 'glass', 'link') })}${placeCard(P.sauti, { size: 'sq' })}${guest ? '' : placeCard(P.chapo, { size: 'sq' })}<x-a class="pc sq" data-go="paste-link"><div class="art" style="display:flex;align-items:center;justify-content:center;background:var(--fill)">${ic('link', 'lg')}</div><div class="nm">Paste a link</div><div class="mt">From TikTok, Instagram, a site</div></x-a></div></div>`;
const visitedRow = () => `<div class="sec">${sh('Visited', { see: 'me' })}<div class="shelf">${[P.moto, P.kona, P.chapo].map((p, i) => `<x-a class="pc sq"${go(i === 0 ? 'take-new' : 'place')}><div class="art">${artImg(p.art)}</div><div class="nm ell">${p.n}</div><div class="mt ${i === 0 ? 'pt' : ''}">${i === 0 ? 'Leave a Take' : ['', 'Last Sat', '2 weeks ago'][i]}</div></x-a>`).join('')}</div></div>`;
const picksRow = () => `<div class="sec">${sh('Our picks for Westlands', { sub: 'Chosen by the Plansy team each month. Nobody pays to be here.' })}<div class="shelf">${placeCard(P.mlima, { size: 'tall' })}${placeCard(P.sauti, { size: 'tall' })}${placeCard(P.kona, { size: 'tall' })}</div></div>`;
const friendsRow = () => `<div class="sec">${sh('Friends lately', { see: 'takes' })}<div class="pad col" style="gap:8px">
  <x-a class="card row" data-go="takes" style="gap:12px">${av('Zawadi N')}<span class="grow sbd"><b>Zawadi</b> left a Take at <b>Sauti Lounge</b><br><span class="fn mu">“Benga band was so good” · Live music · Loud</span></span></x-a>
  <x-a class="card row"${go('place')} style="gap:12px">${av('Otieno O')}<span class="grow sbd"><b>Otieno</b> and 3 others saved <b>Mlima Rooftop</b><br><span class="fn mu">2 hours ago</span></span></x-a></div></div>`;
const collectionsRow = () => `<div class="sec">${sh('Collections')}<div class="shelf">${[['cover-jacaranda', 'Sundowners'], ['cover-late-night', 'After 11pm'], ['nyama-choma', 'Choma Sundays']].map(([a, n]) => `<x-a class="pc" data-go="explore"><div class="art" style="height:120px">${artImg(a)}<div class="scrim"></div><div class="ov hl">${n}</div></div></x-a>`).join('')}</div></div>`;

function todayBody(o = {}) {
  const guest = o.guest || MODE === 'guest'; // no account: no plan of yours, no Visited, no friends' row
  return todayTop(o) + (o.note || '') + (guest ? '' : livePlan()) + picksRow() + trendRow(o.trendTab || 0) + socialRow() + whatsOn() + wantRow(guest) + (guest ? '' : visitedRow()) + (guest ? '' : friendsRow()) + collectionsRow() + '<div style="height:24px"></div>';
}

screen('today', { t: 'Today, 6pm Thursday', row: '3.1', f: 'F7, T23, T24, T25', d: 'Rows ordered for a weekday evening: your plan, our picks, trending, talked about, what’s on, want to go, visited, friends, collections. Every card has a match score and a one-line reason.' }, () => phone(todayBody(), { tab: 'today' }));
screen('today-2', { t: 'Today, scrolled', row: '3.1', f: 'F7, T22', d: 'Trending with its three lists (Trending, New and rising, Reliable) and Talked about online with example numbers.' }, () => phone(todayBody(), { tab: 'today', scroll: 600 }));
screen('today-3', { t: 'Today, further down', row: '3.1', f: 'F7, T27', d: 'What’s on nearby, Want to go (with a place saved from a link) and Visited (with Leave a Take).' }, () => phone(todayBody(), { tab: 'today', scroll: 1180 }));
screen('today-4', { t: 'Today, the end', row: '3.1', f: 'F7, F22', d: 'Friends lately and collections drawn from the art set.' }, () => phone(todayBody(), { tab: 'today', scroll: 1700 }));
screen('today-new', { t: 'Today: New and rising', row: '3.1', f: 'T22', d: 'The second of the three trending lists.' }, () => phone(todayBody({ trendTab: 1 }), { tab: 'today', scroll: 600 }));
screen('today-reliable', { t: 'Today: Reliable', row: '3.1', f: 'T22', d: 'The third list: places that are good every week, so big venues are not lost.' }, () => phone(todayBody({ trendTab: 2 }), { tab: 'today', scroll: 600 }));

screen('today-late', { t: 'Today, 11pm: Right now', row: '3.1', f: 'T24, T30', d: 'Right now mode at 11pm, after location was allowed: only places open now and walkable, with distances; late rows first; an area advisory with a hide switch.' }, asLocated(() => phone(`
  ${todayTop({ when: 'Thursday, 11:04pm', chip: 0 })}
  <div class="pad mt-4">${callout('wn', 'info', '<b>Heads up in Westlands tonight</b><br>Road works on a main road until 2am (made-up example). Places past it are hidden. <x-a class="pt"' + go('today') + '>Show them</x-a>')}</div>
  <div class="sec">${sh('Open now, within 15 minutes', { sub: 'Right now: only places that take walk-ins at this hour' })}<div class="grp" style="margin:0 16px">${listCard(P.kona)}${listCard(P.stage)}${listCard(P.mlima)}</div></div>
  <div class="sec">${sh('Late eats')}<div class="shelf">${placeCard(P.moto)}${placeCard(P.stage)}</div></div>
  <div class="sec">${sh('Still on tonight')}<div class="shelf">${eventCard(E.dj)}${eventCard(E.benga)}</div></div>`, { tab: 'today' })));

/* Sign-in lands here: straight to Today, with a note because what was kept on the phone was merged (F4) */
screen('today-back', { t: 'Today after sign-in', row: '3.6', f: 'F4', d: 'Sign in ends on Today, not on sign-up. A “Welcome back” note says what from this phone was added to the account, once.' }, () => phone(
  todayBody({ note: `<div class="pad mt-4">${callout('pri', 'check', '<b>Welcome back.</b> We added 2 saves and 1 plan from this phone to your account. Nothing was replaced.')}</div>` }), { tab: 'today' }));

/* Consent for location: asked on first use of Near me or Right now, with a clear way to say no (Kenya DPA 2019) */
const locationSheet = (allow, notNow, back) => sheet(`<div class="pad center"><div class="icon-tile" style="background:var(--primary-fill);width:56px;height:56px;border-radius:16px;margin:4px auto 0">${ic('locate', 'lg')}</div><div class="t2 mt-3">Use your location?</div>
  <p class="sbd t-2 mt-2">Plansy uses it to show how far places are and what’s open near you right now. Until you say yes, you see areas only, like Westlands.</p></div>
  <div class="pad mt-3 col" style="gap:10px">${[['lock', 'Only while the app is open.'], ['ban', 'Never shared with friends or venues.'], ['refresh', 'Turn it off any time in Me, Privacy.']].map(([i, t]) => `<div class="row sbd" style="gap:12px">${ic(i, 'sm')}<span>${t}</span></div>`).join('')}</div>
  <div class="pad mt-4">${btn('Allow while using Plansy', { go: allow })}</div>${btn('Not now', { kind: 'plain', go: notNow })}
  <div class="pad fn mu center mt-3">Kenya Data Protection Act 2019: your consent, your choice.</div>`, { back });
screen('location-consent', { t: 'Location consent: Near me', row: '3.1', f: 'T25, Kenya DPA', d: 'First tap on Near me (or the map’s locate button): ask first, say what for, and keep a clear “Not now”. No distances show until yes.' }, () => phone(todayBody(), { tab: 'today', over: locationSheet('today', 'area-switch', 'area-switch') }));
screen('location-consent-now', { t: 'Location consent: Right now', row: '3.1', f: 'T24, Kenya DPA', d: 'First tap on Right now: the same ask. Not now keeps Today on the chosen area.' }, () => phone(todayBody({ chip: 0 }), { tab: 'today', over: locationSheet('today-late', 'today', 'today') }));

screen('today-weekend', { t: 'Today, Saturday 11am', row: '3.1', f: 'T24', d: 'Saturday late morning: brunch and day plans come first; the evening rows move down.' }, () => phone(`
  ${todayTop({ when: 'Saturday morning', chip: 3, area: 'Kilimani' })}
  <div class="sec">${sh('Brunch now', { sub: 'Open, with tables before 1pm' })}<div class="shelf">${placeCard(P.chapo, { size: 'wide' })}${placeCard(P.leaf, { size: 'wide' })}</div></div>
  <div class="sec">${sh('This weekend')}<div class="shelf">${eventCard(E.market)}${eventCard(E.sundown)}${eventCard(E.dj)}</div></div>
  <div class="sec">${sh('For tonight')}<div class="shelf">${placeCard(P.moto)}${placeCard(P.sauti)}</div></div>`, { tab: 'today' }));

screen('today-guest', { t: 'Today without an account', row: '3.1', f: 'F4, F7', mode: 'guest', d: 'No account: the same rows, minus your plan and Visited. Saves stay on this phone. One quiet invite to make an account. Every chip, row and the bell open no-account screens.' }, () => phone(`
  ${todayTop({})}
  <x-a class="banner mt-4" data-go="signup-phone">${ic('phone', 'sm')}<span class="grow"><b>No account yet.</b> Your 2 saves are on this phone. Make an account to plan with friends.</span><span class="pt fn-em">Create</span></x-a>
  ${picksRow()}${trendRow()}${socialRow()}${whatsOn()}${wantRow(true)}${collectionsRow()}`, { tab: 'today' }));

screen('today-empty', { t: 'Today, thin data', row: '3.1', f: 'F7, T22, T29', d: 'A new area with little activity: Trending says so plainly and shows nothing; our picks fill the space.' }, () => phone(`
  ${todayTop({ area: 'Karen' })}
  ${picksRow().replace('Westlands', 'Karen')}
  <div class="sec">${sh('Trending in Karen')}<div class="pad"><div class="card row" style="gap:12px">${ic('trend', 'lg')}<span class="grow sbd">Not enough going on in Karen yet to call anything trending. We show this list once 5 places are moving. <x-a class="pt" data-go="area-switch">Try Westlands</x-a></span></div></div></div>
  <div class="sec">${sh('Talked about online')}<div class="pad"><div class="card sbd t-2">No source has talked about places in Karen this week. <x-a class="pt" data-go="social-sources">How we count</x-a></div></div></div>
  <div class="sec">${sh('What’s on nearby')}<div class="shelf">${eventCard(E.sundown)}</div></div>`, { tab: 'today' }));

screen('today-loading', { t: 'Today, loading and a failed row', row: '3.1', f: 'F7', d: 'Rows load one by one with skeletons. A row that fails says so alone and keeps the list we had.' }, () => phone(`
  ${todayTop({})}
  <div class="pad mt-4"><div class="sk" style="height:190px;border-radius:16px"></div></div>
  <div class="sec"><div class="pad"><div class="sk ln" style="width:40%;height:18px"></div></div><div class="shelf mt-3">${skelCard()}${skelCard()}</div></div>
  <div class="sec">${sh('Trending in Westlands')}<div class="pad"><div class="card row" style="gap:12px">${ic('refresh')}<span class="grow sbd">This row didn’t load. Showing the list from 5:40pm.</span>${btn('Try again', { kind: 'tint', size: 'sm', go: 'today' })}</div></div><div class="shelf mt-3">${placeCard(P.stage)}${placeCard(P.mlima)}</div></div>`, { tab: 'today' }));

screen('today-offline', { t: 'Today offline, low data', row: '3.1', f: 'T50', d: 'Offline: lists from the last visit, marked with their time. Low data: photos wait for a tap; the art (under 4 KB) stays.' }, () => phone(`
  ${todayTop({})}
  <div class="banner mt-4">${ic('wifiOff', 'sm')}<span class="grow"><b>You’re offline.</b> These lists are from 8:12pm. Votes and saves wait until you’re back; nothing is sent for you.</span></div>
  ${picksRow()}<div class="sec">${sh('Trending in Westlands', { sub: 'From 8:12pm' })}<div class="shelf">${placeCard(P.stage)}${placeCard(P.mlima)}</div></div>
  <div class="sec">${sh('Talked about online')}<div class="pad">${empty('offline', '', 'Comes back when you’re online.')}</div></div>`, { tab: 'today' }));

screen('area-switch', { t: 'Area switcher', row: '3.1', f: 'T25', d: 'Pick the area every row follows. Near me needs location, asked only here.' }, () => phone(todayBody(), {
  tab: 'today', over: sheet(`<div class="pad"><div class="t2">Show me</div></div><div class="mt-3">${grp([
    li({ t: 'Near me', s: 'Asks to use your location first', lead: tile('primary-fill', 'locate'), go: 'location-consent' }),
    li({ t: 'Westlands', tick: true, go: 'today' }), li({ t: 'Kilimani', go: 'today-weekend' }), li({ t: 'Karen', go: 'today-empty' }), li({ t: 'CBD', go: 'today' }), li({ t: 'Lavington', go: 'today' })])}</div>`, { back: 'today' })
}));

screen('social-sources', { t: 'Where the numbers come from', row: '3.1', f: 'F7, T22', d: 'Each source with its own state. Sources we cannot read free yet say so, and never show a number.' }, () => phone(todayBody(), {
  tab: 'today', scroll: 600, over: sheet(`<div class="pad"><div class="t2">Sauti Lounge: 120+ this week</div><div class="fn mu mt-1">Example numbers. Counts are rounded down. Buzz never changes a rating or a vote, and venues can’t pay for it.</div></div>
  <div class="mt-4">${grp([
    li({ t: 'Ticket site', s: '“Few left” said by the seller, checked 2h ago', val: '1', lead: tile('switch-on', 'ticket') }),
    li({ t: 'News and city guides', s: '3 pieces, linked, not copied', val: '3', lead: tile('switch-on', 'globe') }),
    li({ t: 'Plansy', s: 'Saves, Takes and plans this week', val: '110+', lead: tile('switch-on', 'heart') }),
    li({ t: 'TikTok trend pages', s: 'No data yet: being set up', val: '–', lead: tile('text-muted', 'trend') }),
    li({ t: 'Instagram', s: 'Not connected yet', val: '–', lead: tile('text-muted', 'chat') }),
  ], 'Sources')}</div>${btn('Open Sauti Lounge', { kind: 'plain', go: 'place' })}`, { back: 'today-2' })
}));

screen('paste-link', { t: 'Paste a link', row: '3.1', f: 'T27', d: 'Paste a link (or share one to Plansy). We find the place and save it to Want to go.' }, () => phone(todayBody(), {
  tab: 'today', over: sheet(`<div class="pad"><div class="t2">Save from a link</div><div class="fn mu mt-1">Paste a link from TikTok, Instagram, a site or a map. Or share it to Plansy from that app.</div>
  <div class="field mt-4 focus">${ic('link', 'sm')}<span class="grow ell">https://video.example/leafgarden-karen</span></div>
  <div class="card row mt-4" style="gap:12px"><span class="art" style="width:64px;height:64px;border-radius:12px;flex:none">${artImg('garden')}</span><span class="grow"><span class="hl">Leaf Garden</span><br><span class="fn mu">Garden restaurant · Karen · we think this is it</span></span><span class="match flat">81%</span></div>
  <div class="mt-4">${btn('Save to Want to go', { go: 'today-3' })}</div>${btn('Not this place', { kind: 'plain', go: 'search' })}</div>`, { back: 'today' })
}));

screen('tilly-entry', { t: 'Ask Tilly (entry)', row: '3.1', f: 'F9 entry only', d: 'Entry point only. Tilly as a booking assistant is row 3.5, drawn in another session.' }, () => phone(todayBody(), {
  tab: 'today', over: sheet(`<div class="pad"><div class="row">${tag('Tilly', 'tilly', 'sparkle')}</div><div class="t2 mt-2">What are we doing tonight?</div><div class="field mt-4 focus"><span class="grow">cheap rooftop for 6 tonight<span class="caret"></span></span></div>
  <div class="mt-3">${chips([chip('Book a table'), chip('Ideas for Friday'), chip('Late eats')], true)}</div>
  <div class="callout tilly mt-4">${ic('info', 'sm')}<span>Entry point only. Tilly’s answers are not drawn yet: recommending and booking are row 3.5 (another session).</span></div>
  <div class="mt-4">${btn('Ask (entry point only)', { go: 'tilly-not-drawn' })}</div></div>`, { back: 'today' })
}));
