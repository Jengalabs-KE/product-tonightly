/* Plansy prototype v2: the core screens as iOS 26 frames (iPhone 16 Pro, 393 x 852).
   Every screen is designed for light and dark. Content is made up.
   Built from the kit (KIT.md). Names, places and money come from FRIDAY in kit.js, so every screen tells one story.
   Privacy: on shared screens only In is shown by name; Maybe, Pass, Can't and waiting are counts.
   Each main screen has empty, loading and error states as extra ids (<id>-empty, <id>-loading, <id>-error).
   Motion and haptics (MOTION-AND-PLAY.md) are noted as "Motion:" comments next to the screen they belong to. */
const SCREENS = [];
function screen(id, meta, fn) { SCREENS.push({ id, kind: 'phone', ...meta, fn }); }

/* Local one-offs, prefixed io-. They never restyle a kit class. KIT REQUEST: see the hand-over. */
(() => {
  if (typeof document === 'undefined' || document.getElementById('io-css')) return;
  const css = `
.io-op2{color:var(--on-photo-2)}
.io-fade{position:absolute;left:0;right:0;bottom:0;height:72px;background:linear-gradient(180deg,transparent,var(--bg));z-index:1;pointer-events:none}
.io-done{width:52px;height:52px;border-radius:50%;background:var(--success);color:var(--on-success);display:grid;place-items:center;font-size:28px;flex:none}
.io-kv{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;padding:12px 16px}
.io-kv .k{font:var(--t-footnote);letter-spacing:var(--ls-footnote);color:var(--text-muted)}
.io-kv .v{font:var(--t-headline);letter-spacing:var(--ls-headline);font-variant-numeric:tabular-nums}
.io-passft{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding:12px 16px}
.io-wa{position:relative;align-self:flex-end;max-width:300px;margin-left:auto;padding:4px;border-radius:var(--radius-bubble) var(--radius-bubble) var(--radius-xs) var(--radius-bubble);background:color-mix(in srgb,var(--success) 16%,var(--card-raised))}
.io-wa .lk{border-radius:var(--radius-lg);overflow:hidden;background:color-mix(in srgb,var(--text) 6%,transparent)}
.io-wa .lk .tx{padding:8px 12px 10px}
.io-wa .msg{padding:8px 10px 2px;font:var(--t-body-lg);letter-spacing:var(--ls-body-lg)}
.io-wa .url{white-space:nowrap;color:var(--primary-text)}
.io-wa .ts{display:flex;justify-content:flex-end;align-items:center;gap:3px;padding:0 10px 4px;font:var(--t-caption);letter-spacing:var(--ls-caption);color:var(--text-muted)}
.io-wa .ts i{color:var(--primary-text);font-size:14px}
.io-ghost{position:absolute;left:12px;right:12px;top:12px;bottom:-12px;border-radius:var(--radius-xl);background:var(--card-raised);box-shadow:var(--elev)}
.io-stack{position:relative;margin:16px 24px 0;height:452px}
.io-q{font:var(--t-callout,var(--t-body));letter-spacing:var(--ls-body);color:var(--text)}
.io-letter{display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--fill-2);font:var(--t-caption-em);letter-spacing:var(--ls-caption-em);color:var(--text);flex:none}
.io-skhero{display:block;height:420px;border-radius:var(--radius-xl)}
.io-onphoto{position:absolute;top:106px;left:16px;right:16px;z-index:2;color:var(--on-photo)}
.io-full{position:absolute;inset:0}
.io-sheet-top{top:64px;padding-bottom:110px;z-index:60;overflow:hidden}
.io-buzz{top:236px;z-index:60}
.io-search-top{position:absolute;top:58px;left:16px;right:16px;z-index:20}
.io-chips-top{position:absolute;top:116px;left:0;right:0;z-index:20}
.io-explore{top:420px;padding-bottom:110px;z-index:60}
.io-behind{transform:scale(.93) translateY(8px);border-radius:44px;overflow:hidden;background:var(--surface)}
.io-sheet64{top:64px}
.io-tap{cursor:pointer}
.io-top{align-items:flex-start}
.io-wrap{display:flex;flex-wrap:wrap;gap:8px;padding:0 var(--gutter)}
.io-navgap{height:52px}
.io-gap14{height:14px}
.io-center{justify-content:center}
.io-card{box-shadow:var(--elev-lg)}
.io-hero-c{align-items:center;text-align:center;padding:0 var(--gutter)}
.io-right{display:flex;flex-direction:column;align-items:flex-end;text-align:right}
.io-ico40{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--fill);color:var(--text-2);font-size:20px;flex:none}
.io-stamp40{width:40px;height:40px;font-size:18px}
.io-stamp32{width:32px;height:32px;font-size:14px}
.io-web{padding-bottom:120px}
.io-wm{position:absolute;top:58px;left:16px;z-index:2}
.io-dock-web{bottom:86px;padding-bottom:12px}
.io-skplace{display:block;height:300px;border-radius:0}
.io-noph{height:200px;margin:0 var(--gutter)}
.io-mid{padding-top:200px}
.io-skcard{display:block;height:212px;border-radius:var(--radius-lg)}
`;
  const s = document.createElement('style'); s.id = 'io-css'; s.textContent = css; document.head.appendChild(s);
})();

/* ---------- shared bits for this file ---------- */
const F = FRIDAY;
/* the buzz label: a real count from the sources sheet, never a score. Used by Android and web too */
const buzz = (t, onPhoto = true) => onPhoto ? tag(t, { glass: true, icon: 'trend-up' }) : tag(t, { tone: 'pri', icon: 'trend-up' });
/* everyone is in (It's on, Booked): faces and first names, no counts of anyone out */
const allIn = stage => { const n = F.stages[stage].in; return `<div class="row gap-3">${avStack(n, 28, { ring: 'var(--bg)' })}<div class="grow"><div class="fn strong">Everyone's in</div><div class="fn mu ell">${n.map(x => x === F.me ? 'You' : x).join(', ')}</div></div></div>`; };
const doneDisc = () => `<span class="io-done pop">${IB('check')}</span>`;
const kv = pairs => `<div class="io-kv">${pairs.map(([k, v]) => `<div><div class="k">${k}</div><div class="v">${v}</div></div>`).join('')}</div>`;
/* a tab screen: status bar, nav, large title, body, tab bar */
const tabScreen = (tab, title, body, { right = '', subt = '' } = {}) => `${sbar()}${nav({ title, right })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle(title, subt)}
  ${body}
</div>${tabbar(tab)}${hbar()}`;
const homeSubt = () => `<div class="subt">${I('navigation-arrow')}<b>Westlands</b>${I('caret-down')}</div>`;

/* ================= Today feed (decision 42: the feed lives on Today) =================
   Rule: each card has a name, one meta line and one social or rating line. Source lines only on Trending.
   Each stand-in photo is used once on the screen. */
function todayFeed() {
  const trending = `${secHead('Trending in Nairobi', { see: 'See all', go: 'explore-up', sub: 'Talked about this week' })}
  <div class="hs">${[
    { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · Kilimani · 18+', b: '150+ mentions', go: 'buzz', sub: freshLine('Instagram, TikTok, Plansy', '', { icon: 'trend-up' }) },
    { p: 'salsa', name: 'Salsa Social', meta: 'Thu 8pm · Kilimani · KSh 500', b: '80% sold', go: 'event', sub: freshLine('Mookh, 3h ago', '', { icon: 'ticket' }) },
    { p: 'copper', name: 'The Copper Pot', meta: 'Bar · Westlands · new', b: '19 Takes', go: 'place', sub: freshLine('Nation Lifestyle, Tue', '', { icon: 'newspaper' }) },
  ].map(c => pcard({ p: c.p, name: c.name, meta: c.meta, w: 248, ratio: 1.2, onPhoto: true, go: c.go, tagHtml: buzz(c.b), sub: c.sub })).join('')}</div>`;
  const weekend = `${secHead('This weekend', { see: 'See all', go: 'explore-up' })}
  <div class="hs">${[
    { p: 'openmic', name: 'Laugh Lab Open Mic', meta: 'Fri 8pm · The Copper Pot', tagHtml: tag('Fri 5 Dec', { glass: true }), sub: '<div class="fn t-2">Free, no booking</div>' },
    { p: 'sundowner', name: 'Afro House Sundowner', meta: 'Sat 4pm · Lantern House', tagHtml: tag('Sat 6 Dec', { glass: true }), sub: `<div class="fn t-2 row gap-1">${avStack(['Wanjiru', 'Kamau'], 20, { ring: 'var(--bg)' })}Wanjiru and Kamau going</div>` },
    { p: 'thornhill', name: 'Garden brunch', meta: 'Sun 11am · Thornhill Gardens', tagHtml: tag('Sun 7 Dec', { glass: true }), sub: '<div class="fn t-2">KSh 2,500 · kids welcome</div>' },
  ].map(c => pcard({ ...c, w: 200, go: 'event' })).join('')}</div>`;
  const friends = `${secHead('From your friends', { see: 'See all', go: 'seen' })}
  <div class="pad">${kitCard(`
    <div class="row gap-3">${av('Wanjiru', 40)}<div class="grow"><div class="hl ell">Wanjiru <span class="mu">at Lantern House</span></div><div class="fn mu row gap-2">2h ago ${statusText('Booked with Plansy', { tone: 'ok', icon: 'seal-check' })}</div></div></div>
    ${ph('lantern', { w: 329, h: 200, cls: 'r-md mt-3', style: 'height:200px' })}
    <div class="row gap-2 mt-3">${starRow(4.5, 15)}<span class="fn mu">Drinks 5 · Vibe 5 · Value 4</span></div>
    <div class="sb mt-1">Best sunset in Westlands. Go before 6 for a rail seat.</div>
    <div class="row gap-2 mt-3">${chip('Yummy', { react: true, icon: 'fork-knife', count: 12, size: 'sm' })}${chip('Helpful', { react: true, icon: 'thumbs-up', count: 4, size: 'sm' })}${chip('Want to go', { react: true, icon: 'bookmark-simple', size: 'sm' })}</div>`, { go: 'seen' })}</div>
  <div class="mt-3">${grp([
    li({ avatar: 'Brian', title: '<span class="semi">Brian</span> went to Mercato Verde', sub: 'Last night · with Kamau', go: 'seen', chev: true }),
    li({ avatar: 'Achieng', title: '<span class="semi">Achieng</span> saved Bean & Bloom', sub: '"Ask for the garden table"', go: 'seen', chev: true }),
    li({ avatar: 'Kamau', title: '<span class="semi">Kamau</span> is going to Salsa Social', sub: 'Thu 8pm · Kilimani', go: 'event', chev: true }),
  ], { cls: 'av-rows' })}</div>`;
  const fresh = `${secHead('New this week', { see: 'See all', go: 'explore-up' })}
  <div class="hs">${[
    { p: 'cocktail', name: 'Nightjar Lounge', meta: 'Cocktails · CBD', tagHtml: tag('New', { glass: true }), sub: '<div class="fn t-2">Hours not confirmed</div>' },
    { p: 'bean', name: 'Bean & Bloom', meta: 'Brunch · Lavington', tagHtml: tag('New menu', { glass: true }), sub: `<div class="fn t-2">${srcRating('4.4', 'Google', '310')}</div>` },
    { p: 'mercato', name: 'Mercato Verde', meta: 'Italian · Kilimani', tagHtml: tag('New terrace', { glass: true }), sub: '<div class="fn t-2">Achieng and 3 friends saved it</div>' },
  ].map(c => pcard({ ...c, w: 172, ratio: 1 })).join('')}</div>`;
  const coll = `${secHead('Collections', { see: 'See all', go: 'collection' })}
  <div class="pad coll">${[['lantern2', 'Rooftops', 24], ['bar', 'Live music', 31], ['crew3', 'Sunday brunch', 18], ['saffronDish', 'Date night', 27]].map(([p, t, n]) => `<div data-go="collection">${ph(p, { w: 174, h: 120, cls: 'r-lg', scrim: 'full', style: 'height:112px', inner: `<div class="ov"><div class="hl">${t}</div><div class="fn io-op2">${n} places</div></div>` })}</div>`).join('')}</div>
  <div class="mt-8"></div>`;
  return trending + weekend + friends + fresh + coll;
}
/* Tonight near you: three cards, one line each under the name */
const tonightShelf = () => `${secHead('Tonight near you', { see: 'See all', go: 'explore' })}
  <div class="hs">${[
    { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Mercato Verde · 7:30pm', go: 'event', tagHtml: tag('Live', 'live'), sub: `<div class="fn t-2 row gap-1">${avStack(['Achieng'], 20, { ring: 'var(--bg)' })}Achieng going · Free</div>` },
    { p: 'kiko', name: "Kiko's Kitchen", meta: 'Street food · walk in · 8 min', sub: `<div class="fn t-2">${srcRating('4.5', 'Google', '410')}</div>` },
    { p: 'ember', name: 'Ember & Ash', meta: 'Grill · Kilimani · 15 min', sub: '<div class="fn t-2">Open till 11pm · KSh 2,200</div>' },
  ].map(c => pcard({ ...c, w: 172 })).join('')}</div>`;

/* the live plan on the home: two lines of story, the faces of who's in, one button */
const homeHero = () => {
  const s = F.stages.picks;
  return `<div class="fn io-op2">${F.crewName} · Fri ${F.time}</div>
    <div class="t1">${F.title}</div>
    <div class="sb io-op2">${F.placeName} leads 3–1</div>
    <div class="row gap-3 mt-3">${avStack(s.in, 28, { ring: 'transparent' })}<span class="sb semi">${s.in.length} in · closes ${F.picksClose} <span class="io-op2">(${F.timeLeft})</span></span></div>
    <div class="mt-4">${btn('Pick your spot', { go: 'plan-home' })}</div>`;
};

/* ================= Today (home) =================
   Motion: the hero photo drifts 4% on scroll (parallax, off under Reduce Motion); "Pick your spot" press = light haptic. */
function todayScreen(theme, { offline = false } = {}) {
  const off = offline ? `<div class="mt-3">${offlineBar()}</div>` : '';
  if (theme === 'dark') {
    // night first: the live plan is a full-bleed poster under the status bar; the UI recedes
    return `${sbar(true)}${nav({ title: homeTitle(), right: meBtn() })}
<div class="main">
  ${ph('saffron', { w: 393, h: 640, cls: '', style: 'height:640px', scrim: 'strong', cls: 'io-top', pos: 'center 35%', inner: `
    <div class="io-onphoto"><span class="lt">${homeTitle()}</span><div class="sb io-op2 row gap-1">${I('navigation-arrow')}<b class="semi">Westlands</b>${I('caret-down')}</div>
      <div class="mt-3">${searchField({ placeholder: 'Ask Plansy', glass: true, mic: true, go: 'ask' })}</div>${off}</div>
    <div class="ov" data-go="plan-home">${homeHero()}</div><div class="io-fade"></div>` })}
  ${tonightShelf()}${offline ? '' : todayFeed()}
</div>${tabbar('home')}${hbar()}`;
  }
  return tabScreen('home', homeTitle(), `
  <div class="pad mt-3">${searchField({ placeholder: 'Ask Plansy', mic: true, go: 'ask' })}</div>${off}
  <div class="pad mt-5" data-go="plan-home">${ph('saffron', { w: 361, h: 440, cls: 'r-xl', style: 'height:440px', scrim: 'strong', pos: 'center 35%', inner: `<div class="ov">${homeHero()}</div>` })}</div>
  ${tonightShelf()}${offline ? '' : todayFeed()}`, { right: meBtn(), subt: homeSubt() });
}
screen('tonight', { group: 'core', name: 'Today (home and feed)', audit: [1, 5, 10, 12] }, theme => todayScreen(theme));

/* ================= Explore, list pulled up: trending and collections ================= */
screen('explore-up', { group: 'core', name: 'Explore, list pulled up (trending, collections)', audit: [5] }, () => `
<div class="io-full">${mapArt()}</div>
${sbar()}
<div class="sheet grouped io-sheet-top">
  <div class="grab"></div>
  <div class="pad mt-2">${searchField({ placeholder: 'Places, events, areas', go: 'search' })}</div>
  <div class="mt-3">${seg(['Nearby', 'Trending', 'Collections'], 1)}</div>
  ${grp([
    ['kanzi', 'Kanzi Rooftop', 'Cocktails · 12 min · KSh 2,000', '150+ mentions', 'Instagram and Plansy, 1h ago', 'buzz'],
    ['salsa', 'Salsa Social', 'Thu 8pm · Kilimani · KSh 500', '80% sold', 'Mookh, 3h ago', 'event'],
    ['ember', 'Ember & Ash', 'Grill · 15 min · KSh 2,200', '90+ mentions', 'Press and Plansy, today', 'place'],
    ['lantern', 'Lantern House', 'Rooftop grill · 9 min · KSh 1,800', '60+ mentions', 'Instagram, 2h ago', 'place'],
  ].map(([img, t, m, b, f, go], i) => li({ rank: i + 1, img, imgLg: true, cls: 'io-top', title: t, sub: `<div class="ell">${m}</div><div class="mt-2">${buzz(b, false)}</div>`, go })), { cls: 'thumb-rows', head: 'Rising this week in Westlands' })}
  ${secHead('Collections', { see: 'See all', go: 'collection' })}
  <div class="pad coll">${[['lantern2', 'Rooftops', 24], ['bar', 'Live music', 31]].map(([p, t, n]) => `<div data-go="collection">${ph(p, { w: 174, h: 110, cls: 'r-lg', scrim: 'full', style: 'height:104px', inner: `<div class="ov"><div class="hl">${t}</div><div class="fn io-op2">${n} places</div></div>` })}</div>`).join('')}</div>
</div>${tabbar('explore')}${hbar()}`);

/* ================= Why it's buzzing (sheet over the place) =================
   The headline is the sum of the rows below it (never a made-up score). Each place has its own sources. */
const BUZZ = {
  kanzi: { place: 'Kanzi Rooftop', photo: 'cheers', before: 40, rows: [
    ['instagram-logo', 'Instagram', '41 posts by 23 accounts', 41, 'out'],
    ['music-notes', 'TikTok', '58 videos by 31 accounts', 58, 'out'],
    ['bookmark-simple', 'Plansy', '38 saves · 6 Takes', 44, 'reviews'],
    ['newspaper', 'Nation Lifestyle', '"Best new rooftops", Tue', 1, 'out'],
    ['share-network', 'Posters shared to Plansy', '6 forwarded from WhatsApp', 6, 'go'],
  ] },
  saffron: { place: 'Saffron Yard', photo: 'saffron', before: 55, rows: [
    ['instagram-logo', 'Instagram', '37 posts by 19 accounts', 37, 'out'],
    ['bookmark-simple', 'Plansy', '31 saves · 9 Takes', 40, 'reviews'],
    ['newspaper', 'Daily Nation', '"Where Westlands eats", Thu', 1, 'out'],
    ['share-network', 'Posters shared to Plansy', '12 forwarded from WhatsApp', 12, 'go'],
  ] },
};
const buzzSheet = k => {
  const d = BUZZ[k], total = d.rows.reduce((n, r) => n + r[3], 0);
  return `
<div class="io-full">${ph(d.photo, { w: 393, h: 852, cls: '', style: 'height:852px', cls: 'io-top', pos: 'center 30%' })}</div>
${sbar(true)}
<div class="sheet grouped io-buzz">
  ${sheetHead({ title: "Why it's buzzing", sub: d.place, left: 'close', back: k === 'kanzi' ? 'explore-up' : 'place' })}
  <div class="pad mt-3 row gap-3"><span class="num-lg tnum">${total}</span><span class="sb t-2">mentions in the last 7 days, up from ${d.before} the week before</span></div>
  <div class="mt-4">${grp(d.rows.map(([ic, t, sub, , kind]) => li({ plainIcon: ic, title: t, sub, ...(kind === 'out' ? { right: I('arrow-up-right', 'chev') } : kind === 'reviews' ? { chev: true, go: 'reviews' } : { chev: true }) })), { cls: 'ico-rows', head: 'Where the talk comes from', foot: 'Counted from sources we are allowed to read. Buzz shows only when enough people are talking, and it never changes a rating or a vote.' })}</div>
  ${dock(btn('Add to a plan', { go: 'new-plan' }))}
</div>${hbar()}`;
};
screen('buzz', { group: 'core', name: "Why it's buzzing (where the talk comes from)", cls: 'plain', audit: [5] }, () => buzzSheet('kanzi'));
screen('buzz-place', { group: 'core', name: "Why it's buzzing, from a place page (Saffron Yard)", cls: 'plain', audit: [5] }, () => buzzSheet('saffron'));

/* ================= Explore (map and list) =================
   Motion: pins drop in 40ms apart; the sheet snaps to three detents with a soft haptic at each. */
const exploreTop = (on = ['Open now']) => `
<div class="io-full">${mapArt()}</div>
${sbar()}
<div class="io-search-top">${searchField({ placeholder: 'Places, events, areas', size: 'lg', glass: true, go: 'search', icon: 'magnifying-glass' })}</div>
<div class="chips io-chips-top">${chip('Filters', { glass: true, icon: 'sliders-horizontal', count: on.length > 1 ? on.length : '', go: 'filters' })}${['Open now', 'Tonight', 'Food', 'Drinks', 'Halal', 'Live music', 'Under KSh 2k'].map(t => chip(t, { glass: true, on: on.includes(t) })).join('')}</div>`;
const explorePins = () => `${[[110, 262, 'saffron', 'KSh 2.4k', 1], [214, 196, 'sundowner', 'Live'], [306, 300, 'kanzi', 'KSh 2k'], [150, 360, 'bean', 'KSh 1.2k'], [282, 410, 'jazz', '7:30pm'], [60, 420, 'kiko', 'KSh 900']].map(([x, y, p, t, on]) => `<div class="pin ${on ? 'on' : ''}" style="left:${x}px;top:${y}px" data-go="place"><div class="pb"><img src="${photoURL(p, 22, 22)}" alt="">${t}</div></div>`).join('')}
<div class="me-dot" style="left:186px;top:300px"></div>`;
const exploreRow = ([p, n, claimed, meta, rating, open, social]) => `<div class="li io-top" data-go="place">${ph(p, { w: 64, h: 64, cls: 'r-md', style: 'width:64px;height:64px' })}<div class="grow"><div class="row between gap-2"><span class="hl ell">${n}${claimed ? ' ' + seal() : ''}</span><span class="fn">${srcRating(...rating)}</span></div><div class="fn mu ell">${meta}</div><div class="fn t-2 row gap-1 ell">${statusText(open, { tone: open.startsWith('Open') ? 'ok' : 'wn' })}<span class="ell">· ${social}</span></div></div></div>`;
screen('explore', { group: 'core', name: 'Explore (map and list)', audit: [5], bugs: ['L4'] }, () => `
${exploreTop()}${explorePins()}
<div class="sheet io-explore">
  <div class="grab"></div>
  <div class="row between pad mt-2"><span class="t3">38 open near you</span>${menuBtn('Distance')}</div>
  <div class="mt-1">${[
    ['saffron', 'Saffron Yard', true, 'Indian grill · KSh 2,400 · 6 min', ['4.8', 'Plansy'], 'Open till 11pm', 'fits all 5 diets'],
    ['lantern', 'Lantern House', false, 'Rooftop grill · KSh 1,800 · 9 min', ['4.5', 'Google'], 'Open till 12am', 'Wanjiru went'],
    ['kanzi', 'Kanzi Rooftop', false, 'Cocktails · KSh 2,000 · 12 min · 18+', ['4.7', 'Plansy'], 'Opens 5pm', '150+ mentions'],
  ].map(exploreRow).join('')}</div>
</div>
${tabbar('explore')}${hbar()}`);

/* ================= Place ================= */
/* The place page body (F-3): name, one meta line, one ratings line, three actions, tabs, Overview.
   Shared by the iOS page and the phone-browser page (screens-web.js). */
function placeBody({ dockGo = 'plan-home' } = {}) {
  return `
  <div class="pad mt-4">
    <div class="row between gap-3"><div class="t1">Saffron Yard ${seal()}</div><span data-go="buzz-place">${buzz('90+ mentions', false)}</span></div>
    <div class="sb mu mt-1">Indian grill · Westlands · KSh 2,400 a head</div>
    <div class="fn t-2 row gap-2 mt-2">${statusText('Open till 11pm', { tone: 'ok', dot: true })}<span>${srcRating('4.8', 'Plansy', '32')}</span><span>${srcRating('4.5', 'Google', '1.2k')}</span></div>
  </div>
  ${actionRow([['bookmark-simple', 'Save'], ['navigation-arrow', 'Directions'], ['pencil-simple-line', 'Take', 'take']], 'margin-top:20px;justify-content:space-around')}
  <div class="mt-5">${pageTabs([['Overview'], ['Menu', 42], ['Takes', 32], ['Events', 2]], 0)}</div>
  <div class="pad mt-4" data-go="seen">
    <div class="row gap-3">${avStack(['Wanjiru', 'Brian', 'Kamau', 'Achieng'], 28, { ring: 'var(--bg)' })}<span class="sb t-2 grow"><b class="strong">Wanjiru, Brian</b> and 2 friends went</span>${I('caret-right', 'mu')}</div>
    ${kitCard(`<div class="io-q">"The lamb chops are unreal. Ask for the window table."</div><div class="row gap-2 mt-2 fn mu">${av('Wanjiru', 24)}<span class="strong">Wanjiru</span>${starRow(5, 11)}<span class="grow"></span>${statusText('Booked with Plansy', { tone: 'ok', icon: 'seal-check' })}</div>`, { cls: 'mt-3' })}
  </div>
  <div class="pad sb t-2 mt-4">Charcoal grill and tandoor, sharing plates, a live band on Fridays. Good for groups of 4 to 12.</div>
  ${secHead('What Takes say', { sub: 'From 32 Takes' })}
  ${`<div class="io-wrap">${[['Lamb chops', 14], ['Live band', 9], ['Good for groups', 8], ['Great value', 6], ['Slow at first', 3]].map(([t, n]) => chip(t, { size: 'sm', count: n, out: true })).join('')}</div>`}
  ${grp([
    li({ plainIcon: 'clock', title: `${statusText('Open now', { tone: 'ok' })} <span class="mu">· till 11pm</span>`, sub: 'Mon – Thu 12 – 10pm · Fri – Sat 12 – 11pm · Sun 12 – 9pm', chev: true }),
    li({ plainIcon: 'whatsapp-logo', title: 'Books on WhatsApp', sub: 'Usually replies in 15 min · no deposit', chev: true, go: 'booking' }),
    li({ plainIcon: 'check-circle', title: 'Halal kitchen', sub: 'Walk-ins welcome before 7pm' }),
    li({ plainIcon: 'warning-circle', title: 'Nut-free: 18 dishes', sub: '6 contain nuts · from the venue, 24 Nov', chev: true, go: 'menu' }),
    li({ plainIcon: 'money', title: 'KSh 2,400 a head', sub: 'Mains KSh 1,200 – 2,800 · M-Pesa and card' }),
  ], { cls: 'ico-rows', head: 'Details', style: 'margin-top:8px' })}
  ${grp([
    li({ plainIcon: 'shield-check', title: 'Night Safe', sub: 'Door security · lit parking · safe pick-up point', chev: true }),
    li({ plainIcon: 'wheelchair', title: 'Step-free entrance', sub: 'Accessible toilet · quiet tables before 7pm' }),
    li({ plainIcon: 'baby', title: 'Kids welcome till 8pm', sub: 'High chairs · kids menu' }),
    li({ plainIcon: 'car-simple', title: 'Parking for 20 cars', sub: 'Free · guarded until midnight' }),
  ], { cls: 'ico-rows', head: 'Safety and comfort', foot: 'Night Safe is confirmed by the venue and not contradicted by safety reports in the last 90 days.' })}
  ${secHead('Location', { see: 'Open in Maps' })}
  <div class="pad"><div class="minimap">${mapArt()}<div class="pin on" style="left:50%;top:62%"><div class="pb"><img src="${photoURL('saffron', 22, 22)}" alt="">Saffron Yard</div></div></div>
    <div class="fn t-2 mt-2">Woodvale Grove, Westlands · 9 min drive</div></div>
  ${secHead('Events here', { see: 'See all', go: 'event' })}
  ${grp([li({ img: 'jazz', title: 'Live band night', sub: 'Fri 8pm · free entry', chev: true, go: 'event' }), li({ img: 'saffronFood', title: 'Biryani Sunday', sub: 'Sun 12pm · KSh 1,500 set menu', chev: true, go: 'event' })], { cls: 'img-rows' })}
  ${grp([li({ plainIcon: 'flag', title: 'Report a problem', sub: 'Closed, moved, wrong hours or price, safety', chev: true, go: 'report' })], { cls: 'ico-rows', style: 'margin-top:24px' })}
  <div class="fn mu pad mt-3 mb-8">Facts from the venue (claimed 12 Oct), Overture Maps and OpenStreetMap. Hours confirmed by the venue 3 days ago. Google rating shown live with credit. Photos by the venue.</div>`;
}
screen('place', { group: 'core', name: 'Place page', audit: [2, 5, 8], bugs: ['L7'] }, () => `
${sbar(true)}${nav({ back: 'tonight', title: 'Saffron Yard', onPhoto: true, right: gb('export', '', { onPhoto: true }) })}
<div class="main no-tabs">
  ${ph('saffron', { w: 393, h: 300, cls: '', style: 'height:300px', cls: 'io-top', scrim: true, inner: '<div class="ov"><div class="dots"><span class="on"></span><span></span><span></span><span></span><span></span></div></div>' })}
  ${placeBody()}
</div>
${dock(btn(`Pitch to ${F.title}`, { go: 'plan-home', icon: 'users-three' }) + btn('Book a table', { kind: 'plain', go: 'booking' }))}${hbar()}`);

/* ================= Plan tab ================= */
const livePlanCard = () => {
  const s = F.stages.picks;
  return `<div data-go="plan-home">${ph('saffron', { w: 361, h: 220, cls: 'r-lg', style: 'height:212px', scrim: 'strong', pos: 'center 35%', inner: `<div class="tl">${tag(`Picks close in ${F.timeLeft}`, { glass: true, icon: 'timer' })}</div><div class="ov"><div class="t2">${F.title}</div><div class="fn io-op2">Fri ${F.time} · ${F.placeName} leads 3–1</div><div class="row gap-2 mt-2">${avStack(s.in, 24, { ring: 'transparent' })}<span class="fn">${crewCounts('picks')}</span></div></div>` })}</div>`;
};
screen('plans', { group: 'core', name: 'Plan tab (plans and crews)', audit: [10] }, () => tabScreen('plan', tabLabel('plan'), `
  <div class="mt-3">${seg(['Plans', 'Crews'], 0)}</div>
  ${secHead('Happening')}
  <div class="pad">${livePlanCard()}</div>
  ${secHead('Coming up')}
  ${grp([
    li({ img: 'thornhill', title: 'Sunday brunch', sub: `${statusText('Booked', { tone: 'ok', icon: 'check-circle' })} <span class="mu">· Thornhill · Sun 11am</span>`, chev: true, go: 'booking-tracker' }),
    li({ img: 'mercato', title: "Achieng's birthday", sub: `${statusText('Venue offers 8:30pm', { tone: 'wn', icon: 'chat-circle-dots' })} <span class="mu">· Sat</span>`, chev: true, go: 'booking-tracker' }),
  ], { cls: 'img-rows' })}
  <div class="mt-8"></div>`, { right: gb('plus', 'new-plan') }));

/* ================= Simple mode (decision #36): organiser in 3 taps, friends in 1 ================= */
/* kept for screens-plan.js and screens-rest.js */
const sheetBehind = (p = 'crew') => `<div class="behind io-behind">${ph(p, { w: 393, h: 852, cls: '', style: 'position:absolute;inset:0' })}</div>${sbar(true)}`;
const stepHead = (n, title, back) => sheetHead({ title, left: n === 1 ? 'close' : 'back', back });
/* [photo, name, meta, picks, who picked]. Picks are In taps, so names show (decision #4). Web reads [p, n, m, c] */
const OPTS = [['saffron', 'Saffron Yard', 'Indian grill · KSh 2,400', 3, F.stages.picks.picks.saffron], ['lantern', 'Lantern House', 'Rooftop grill · KSh 1,800', 1, F.stages.picks.picks.lantern], ['kiko', "Kiko's Kitchen", 'Street food · KSh 900', 0, []]];

screen('new-plan', { group: 'core', name: 'New plan: what, when, and Let Tilly pick', audit: [11], simple: true }, () => `
${sheetBehind('crew')}
<div class="sheet grouped io-sheet64">${sheetHead({ title: 'New plan', left: 'close', back: 'plans' })}
  ${grp([li({ lead: avStack(['Wanjiru', 'Kamau', 'Brian'], 28, { ring: 'var(--card-raised)' }), title: F.crewName, sub: '5 people', chev: true, go: 'crews' })], { cls: 'thumb-rows', style: 'margin-top:12px' })}
  <div class="grp-h big">What</div>
  ${`<div class="io-wrap">${[['Dinner', 1], ['Drinks'], ['Lunch'], ['Brunch'], ['Night out'], ['An event']].map(([t, on]) => chip(t, { on: !!on })).join('')}</div>`}
  <div class="grp-h big">When</div>
  ${`<div class="io-wrap">${[['Tonight 8pm'], ['Fri 8pm', 1], ['Sat 1pm'], ['Sat 8pm'], ['Other time']].map(([t, on]) => chip(t, { on: !!on, icon: t === 'Other time' ? 'calendar-blank' : '' })).join('')}</div>`}
  <div class="fn mu pad mt-4 row gap-1">${I('arrow-counter-clockwise')}Filled in from your last plan with this crew.</div>
  ${dock(btn('Let Tilly pick the place', { go: 'plan-share', icon: 'sparkle' }) + btn('Pick 2 or 3 places myself', { kind: 'plain', go: 'plan-options' }), 'Tilly picks a place that fits everyone. Friends just say "I\'m in".')}
</div>${hbar()}`);

screen('plan-options', { group: 'core', name: 'New plan: pick 2 or 3 places (instead of Tilly)', audit: [7, 9], simple: true }, () => `
${sheetBehind('crew')}
<div class="sheet grouped io-sheet64">${sheetHead({ title: 'Where?', sub: 'Step 2 of 3', left: 'back', back: 'new-plan' })}
  <div class="pad mt-2">${searchField({ placeholder: 'Search, or paste a link', go: 'search' })}</div>
  <div class="grp-h big">Tilly's shortlist</div>
  <div class="pad sb t-2 mb-3">Pick 2 or 3. Your crew taps the one they want.</div>
  ${grp(OPTS.map(([p, n, m], i) => li({ img: p, title: n, sub: `${m} · ${['fits all 5 diets', 'Wanjiru loved it', 'walk-in only'][i]}`, right: check(i < 2), cls: 'io-tap' })), { cls: 'img-rows' })}
  <div class="fn mu pad mt-3">Tap a row to add or remove it. Open hours and prices are checked for Fri 8pm.</div>
  ${dock(btn('Next: share 2 places', { go: 'plan-share' }))}
</div>${hbar()}`);

/* Motion: the bubble slides up into place; Share to WhatsApp opens the share sheet with the text ready */
screen('plan-share', { group: 'core', name: 'New plan: share to the group', audit: [19], simple: true }, () => `
${sheetBehind('crew')}
<div class="sheet grouped io-sheet64">${sheetHead({ title: 'Share', sub: 'Step 3 of 3', left: 'back', back: 'plan-options' })}
  <div class="grp-h row gap-1">${IF('whatsapp-logo', 'ok')} What your group sees</div>
  <div class="pad"><div class="io-wa">
    <div class="lk">${ph('saffron', { w: 292, h: 120, cls: '', style: 'height:120px' })}<div class="tx"><div class="hl">${F.title} · pick one</div><div class="fn mu">plansy.app · no app needed</div></div></div>
    <div class="msg">Dinner Fri 8pm. Pick one:<br>A) Saffron Yard<br>B) Lantern House<br><span class="url">plansy.app/p/fri-dinner</span></div>
    <div class="ts">6:42pm ${IB('checks')}</div>
  </div></div>
  ${grp([
    selectRow('Picks close', 'Fri 6pm'),
    li({ title: 'More options', sub: 'Votes, private needs, time slots', chev: true, go: 'huddle' }),
  ], { style: 'margin-top:24px', foot: 'At 6pm the place with the most picks wins. You can lock it sooner.' })}
  ${dock(btn('Share to WhatsApp', { go: 'plan-home', icon: 'whatsapp-logo' }) + btn('Copy link', { kind: 'plain', icon: 'link' }))}
</div>${hbar()}`);

/* ================= Plan home (organiser, picks coming in) =================
   Motion: a new pick slides its face into the row and the count ticks up; your tap = light haptic. */
const pickRow = ([p, n, m, c, who], i, mine = 0) => li({ img: p, cls: 'io-tap io-top', title: `${n}${i === 0 && c ? ` ${statusText('Leading', { tone: 'ok' })}` : ''}`, sub: `<div class="ell">${m.split(' · ')[1]} · ${['6', '9', '8'][i]} min</div><div class="row gap-2 mt-1">${who.length ? `${avStack(who, 20, { ring: 'var(--card)' })}<span class="ell">${who.map(w => w === F.me ? 'you' : w).join(', ')}</span>` : '<span>No picks yet</span>'}</div>`, right: `<span class="hl tnum">${c}</span>${check(i === mine)}` });
const planHero = () => ph('saffron', { w: 393, h: 260, cls: '', style: 'height:260px', cls: 'io-top', scrim: 'strong', pos: 'center 40%', inner: `<div class="ov"><div class="fn io-op2">${F.crewName} · ${F.day} · ${F.time} · Westlands</div><div class="t1">${F.title}</div></div>` });
const planNav = () => nav({ back: 'plans', title: F.title, onPhoto: true, right: `<div class="row gap-2">${gb('chat-circle', 'plan-chat', { onPhoto: true, dot: true })}${gb('dots-three', '', { onPhoto: true })}</div>` });
screen('plan-home', { group: 'core', name: 'Plan home (picks coming in)', audit: [10, 20], simple: true }, () => {
  const s = F.stages.picks;
  return `${sbar(true)}${planNav()}
<div class="main no-tabs">
  ${planHero()}
  <div class="mt-4">${stepBar(0)}</div>
  <div class="pad mt-4">${countdown(`Picks close ${F.picksClose}`, `${F.timeLeft} · then the leading place wins`)}</div>
  ${secHead("Who's in", { sub: crewCounts('picks'), see: 'Nudge', go: 'whatsapp' })}
  <div class="row pad gap-2">${s.in.map(n => ringAv(n, 'in', 44, n === F.me ? 'You' : 'In')).join('')}${ringCount(s.waiting, 'Waiting')}</div>
  ${grp(OPTS.map((o, i) => pickRow(o, i)), { cls: 'img-rows', head: 'Your pick', style: 'margin-top:8px', foot: `Small plans aren't anonymous: the crew sees who picked what. Diets and budgets stay private. <span class="pt semi" data-go="huddle">More options</span>` })}
  ${grp([
    li({ avatar: 'Wanjiru', title: '<b class="semi">Wanjiru:</b> Saffron has a live band on Fridays', sub: '12 min ago · 6 messages', chev: true, go: 'plan-chat', titleCls: 'ell' }),
    li({ lead: tillyAv(40), title: 'Saffron Yard can seat 5 at 8pm', sub: 'Tilly checked · books on WhatsApp', titleCls: 'ell' }),
  ], { cls: 'av-rows', head: 'Latest' })}
  <div class="mt-8"></div>
</div>
${dock(btn(`Lock ${F.placeName} now`, { go: 'its-on', icon: 'lock-simple' }), 'Or wait: at 6pm the leading place wins.')}${hbar()}`;
});

/* ================= Full Huddle (More options path) =================
   Motion: the card follows the thumb and tilts up to 8 degrees; In = success haptic, the next card rises from behind. */
screen('huddle', { group: 'core', name: 'Full Huddle, from More options (swipe: In, Maybe, Pass)', audit: [7] }, () => `
<div class="ambient"><img src="${photoURL('saffron', 200, 300)}" alt=""></div>
${sbar()}${nav({ back: 'plan-home', title: 'Full Huddle', collapses: false, right: gb('list-bullets', 'vote-list') })}
<div class="main no-tabs layer">
  <div class="sb-space"></div><div class="io-navgap"></div>
  <div class="row pad gap-3 io-center">${countdown('Closes 6pm', `${F.stages.huddle.voted} of ${F.stages.huddle.of} voted`)}</div>
  <div class="io-stack">
    <div class="io-ghost"></div>
    ${ph('saffron', { w: 345, h: 452, cls: 'r-xl io-card', style: 'position:absolute;inset:0', scrim: 'strong', inner: `<div class="tl">${tag("Tilly's pick", { tone: 'maybe', icon: 'sparkle' })}</div><div class="ov"><div class="t1">${F.placeName}</div><div class="sb io-op2">Indian grill · Westlands · KSh 2,400</div><div class="sb mt-2 row gap-1">${IF('check-circle')}Fits all 5 diets · 6 min away</div><div class="fn io-op2 mt-1">${IF('star')} 4.8 Plansy · Wanjiru went</div></div>` })}
  </div>
  <div class="dots ink mt-8"><span></span><span class="on"></span><span></span><span></span></div>
  <div class="votes mt-4 gap-6">
    <div class="vb pass"><span class="c">${IB('x')}</span>Pass</div>
    <div class="vb maybe"><span class="c">${IB('question')}</span>Maybe</div>
    <div class="vb in" data-go="its-on"><span class="c">${IB('check')}</span>In</div>
  </div>
  <div class="center fn mu mt-3">Swipe right for In, up for Maybe, left to Pass.</div>
  <div class="center">${btn("Can't make it?", { kind: 'plain', full: false })}</div>
</div>${hbar()}`);

/* ================= It's on: the one Book tap =================
   Motion: the tick pops (success haptic), the pass rises 24pt. Confetti is saved for Booked and the first Stamp. */
screen('its-on', { group: 'core', name: "It's on: one tap to book", cls: 'plain', audit: [10, 12, 14], simple: true }, () => `
<div class="ambient"><img src="${photoURL('saffron', 200, 300)}" alt=""></div>
${sbar()}${nav({ back: 'plan-home', close: true, collapses: false, right: gb('export') })}
<div class="main no-tabs layer">
  <div class="sb-space"></div><div class="io-gap14"></div>
  <div class="col io-hero-c">${doneDisc()}<div class="dxl mt-2">It's on.</div><div class="sb t-2">${F.placeName} won with 3 of 4 picks. Everyone's in.</div></div>
  <div class="pad rise mt-4"><div class="wpass">
    ${ph('saffron', { w: 361, h: 120, cls: '', style: 'height:112px', pos: 'center 40%', inner: `<div class="tl">${tag('Claimed', { glass: true, icon: 'seal-check' })}</div>` })}
    <div class="pad mt-3"><div class="t3">${F.placeName}</div><div class="fn mu">${F.day} · Woodvale Grove, Westlands</div></div>
    ${kv([['Table', `For ${F.table}`], ['Time', F.time], ['Deposit', F.deposit]])}
    <div class="perf"></div>
    <div class="io-passft fn"><span><span class="mu">Next:</span> <b class="semi">book the table</b></span><span class="mu">Free to cancel until 4pm Fri</span></div>
  </div></div>
  <div class="pad mt-4">${allIn('itsOn')}</div>
  ${actionRow([['navigation-arrow', '9 min'], ['calendar-plus', 'Calendar'], ['chat-circle', 'Plan chat', 'plan-chat']], 'margin-top:16px;justify-content:space-around')}
  <div class="pad mt-4">${tillyLine(`I'll ask ${F.placeName} on WhatsApp. They usually reply in 15 min. <b>Nothing is charged.</b>`)}</div>
</div>
${dock(btn(`Book a table for ${F.table}`, { go: 'booked' }) + btn('Change details, or book myself', { kind: 'plain', go: 'booking' }))}${hbar()}`);

/* ================= Booking (form sheet) ================= */
function bookingSheetBody() {
  return `${sheetHead({ title: 'Booking', left: 'close', back: 'its-on' })}
  <div class="pad mt-3">${tillyLine('Check the details. I send this, and <b>nothing is charged</b>.')}</div>
  ${grp([li({ img: F.place, title: F.placeName, sub: `Westlands · ${statusText('Verified number', { tone: 'ok', icon: 'seal-check' })}` })], { cls: 'img-rows', style: 'margin-top:16px' })}
  ${grp([
    selectRow('Party', `${F.table} people`),
    selectRow('Time', `Fri ${F.time}`),
    li({ title: 'Deposit', value: F.deposit }),
    selectRow('Name on booking', 'Amani K.'),
    selectRow('Notes for the venue', 'Window table'),
  ], { style: 'margin-top:20px', foot: 'If 8:00pm is taken, Tilly asks for a time inside your 7:30 – 10pm window. Diets stay private: the venue only reads "1 vegetarian, 1 halal".' })}
  <div class="grp-h">What ${F.placeName} reads</div>
  <div class="pad">${kitCard(`<div class="sb">Hi ${F.placeName}, a table for 5 on Fri 5 Dec at 8:00pm, please, under Amani K. Window table if free. 1 vegetarian, 1 halal. <span class="pt semi">More</span></div>`, { pad: 'dense' })}</div>
  <div class="grp-h">How the ask is sent</div>
  <div class="pad stack-2">${choice({ title: 'Tilly sends it', sub: 'Our team confirmed the number by phone', on: true })}${choice({ title: 'Send it from my WhatsApp', sub: 'Tilly writes it, you tap send' })}</div>
  <div class="mt-8"></div><div class="mt-8"></div>`;
}
screen('booking', { group: 'core', name: 'Booking details (the change-details path)', audit: [18, 3] }, () => `
${sheetBehind('saffron')}
<div class="sheet grouped io-sheet64">${bookingSheetBody()}
  ${dock(btn('Send request', { go: 'booking-tracker' }), 'Your crew sees "booking in progress". Cancel any time before they confirm.')}
</div>${hbar()}`);

/* ================= Booked =================
   Motion: the pass flips in (400ms), success haptic, one confetti burst (twice-only rule). */
screen('booked', { group: 'core', name: 'Booked (confirmation and pass)', cls: 'plain', audit: [18, 12] }, () => `
<div class="ambient"><img src="${photoURL('saffron', 200, 300)}" alt=""></div>
${sbar()}${nav({ back: 'its-on', close: true, collapses: false, right: gb('export') })}
<div class="main no-tabs layer">
  <div class="sb-space"></div><div class="io-gap14"></div>
  <div class="col io-hero-c">${doneDisc()}<div class="dsp mt-2">You're booked.</div><div class="fn t-2">Confirmed on WhatsApp at 6:21pm, 14 min after the ask</div></div>
  <div class="pad rise mt-4"><div class="wpass">
    ${ph('saffron', { w: 361, h: 120, cls: '', style: 'height:96px', scrim: true, pos: 'center 40%', inner: `<div class="ov"><div class="row between"><span class="t3">${F.placeName}</span>${markImg(22, 'mono-white')}</div></div>` })}
    ${kv([['Date', F.day], ['Time', F.time], ['Table', `For ${F.table}`], ['Deposit', F.deposit], ['Name', 'Amani K.'], ['Seating', 'Window']])}
    <div class="perf"></div>
    <div class="io-passft"><div><div class="fn mu">Booking code</div><div class="mt-1">${codeText(F.code)}</div><div class="cp mu mt-1">Show it at the door</div></div><div class="io-right"><div class="fn mu">Free cancellation</div><div class="hl">Until 4pm Fri</div>${btn('Cancel booking', { kind: 'plain danger', size: 'sm', full: false })}</div></div>
  </div></div>
  <div class="pad mt-4">${allIn('booked')}</div>
  ${actionRow([['calendar-plus', 'Calendar'], ['navigation-arrow', 'Directions'], ['car-profile', 'Ride'], ['share-network', 'Share']], 'margin-top:16px;justify-content:space-around')}
  <div class="fn mu center pad mt-4">Tilly told your crew. Reminder at 7pm, leave-now alert at 7:15.</div>
</div>
${dock(btn('Done', { go: 'night' }))}${hbar()}`);

/* ================= Square up =================
   Motion: the big number counts down as friends pay; a paid row gets a soft success haptic. */
const squareBody = ({ error = false } = {}) => {
  const b = F.bill;
  return `<div class="col io-hero-c mt-2"><div class="sb mu">You pay ${b.payer}</div><div class="money tnum mt-1">${b.share}</div><div class="fn mu mt-1">Your share of ${b.total}, split evenly by ${b.split}</div></div>
  ${error ? `<div class="pad mt-4">${callout({ icon: 'warning-circle', tone: 'er', title: "M-Pesa didn't go through", body: 'The PIN prompt timed out. No money left your account.' })}</div>` : ''}
  <div class="mt-5">${seg(['Even', 'By item', 'Custom'], 0)}</div>
  <div class="pad mt-4"><div class="row between fn"><span class="strong">KSh 5,840 of ${b.getsBack} back to ${b.payer}</span><span class="mu">2 of 4</span></div><div class="mt-2">${barProgress(.5, '', { tone: 'ok', size: 'md' })}</div></div>
  ${grp([
    li({ avatar: b.payer, title: b.payer, sub: `Paid the bill, ${b.total}`, value2: ['Gets back', b.getsBack] }),
    ...b.paid.map(([n, when]) => li({ avatar: n, title: n, sub: statusText(`Paid · ${when}`, { tone: 'ok', icon: 'check-circle' }), value: b.share })),
    ...b.waitingPin.map(n => li({ avatar: n, title: n, sub: statusText('Waiting for PIN', { tone: 'wn', icon: 'clock' }), value: b.share })),
    li({ avatar: 'Amani', title: 'You', sub: error ? statusText('Not paid · try again', { tone: 'er' }) : 'Not paid yet', value: b.share }),
  ], { head: 'Who pays what', cls: 'av-rows' })}
  ${grp([
    li({ title: 'Bill total', value: b.total }),
    li({ title: 'Service (10%)', value: 'Included' }),
    li({ title: 'Receipt', value: statusText('Scanned', { tone: 'ok', icon: 'check-circle' }), chev: true }),
  ], { head: 'The bill' })}
  <div class="mt-8"></div>`;
};
screen('square-up', { group: 'core', name: 'Square up (M-Pesa)', audit: [12, 18] }, () => `
${sbar()}${nav({ back: 'plan-home', title: 'Square up', collapses: false })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="io-navgap"></div>
  ${squareBody()}
</div>
${dock(btn(`Pay ${F.bill.share} with M-Pesa`, { go: 'take' }), 'M-Pesa asks for your PIN. We never see it. No fee.')}${hbar()}`);

/* ================= Activity ================= */
const actRows = () => `${grp([
    li({ lead: withBadge(av('Kamau', 40), 'envelope-simple'), cls: 'io-top', title: 'Kamau invited you', titleCls: 'ell', sub: `<div class="ell">${'Salsa Social · Thu 8pm'}</div>`, go: 'invite', right: btn("I'm in", { kind: 'tinted', size: 'sm', full: false }) }),
    li({ lead: `<span class="io-ico40">${I('timer')}</span>`, cls: 'io-top', title: `Pick by ${F.picksClose}: ${F.title}`, titleCls: 'ell', sub: `<div class="ell">${`${F.placeName} leads 3–1 · ${F.timeLeft}`}</div>`, go: 'plan-home', right: btn('Pick', { kind: 'tinted', size: 'sm', full: false, go: 'plan-home' }) }),
    li({ img: 'mercato', cls: 'io-top', title: 'New time: 8:30pm', titleCls: 'ell', sub: `<div class="ell">${"Mercato Verde · reply by 9pm"}</div>`, go: 'booking-tracker', right: btn('Review', { kind: 'tinted', size: 'sm', full: false, go: 'booking-tracker' }) }),
  ], { head: 'Needs you', cls: 'av-rows' })}
  ${grp([
    li({ img: 'thornhill', cls: 'io-top', title: 'Booked: Thornhill Gardens', titleCls: 'ell', sub: `<div class="ell">${'Sunday brunch · Sun 11am · table for 6'}</div>`, go: 'booking-tracker', right: unreadDot() }),
    li({ avatar: 'Wanjiru', cls: 'io-top', title: 'Wanjiru posted a Take', titleCls: 'ell', sub: `<div class="ell">${`Lantern House · ${starRow(4.5, 11)} · 4h`}</div>`, go: 'seen', right: unreadDot() }),
    li({ img: 'kanzi', cls: 'io-top', title: 'Kanzi Rooftop is buzzing', titleCls: 'ell', sub: `<div class="ell">${'150+ mentions this week · you saved it'}</div>`, go: 'buzz' }),
    li({ lead: '<span class="stamp prim io-stamp40">' + IF('buildings') + '</span>', cls: 'io-top', title: 'You earned the Westlands Stamp', titleCls: 'ell', sub: `<div class="ell">${'6 of 24 Stamps · 6h'}</div>`, go: 'stamp-earned' }),
  ], { head: 'Today', cls: 'av-rows' })}
  ${grp([
    li({ avatar: 'Brian', cls: 'io-top', title: 'Brian and 3 others found your Take helpful', titleCls: 'ell', sub: `<div class="ell">${'Lantern House · Mon'}</div>`, go: 'profile' }),
    li({ avatar: 'Zara', cls: 'io-top', title: 'Zara started following you', titleCls: 'ell', sub: `<div class="ell">${'3 mutual friends · Mon'}</div>`, right: btn('Follow back', { kind: 'tinted', size: 'sm', full: false }) }),
    li({ lead: `<span class="io-ico40">${I('storefront')}</span>`, cls: 'io-top', title: '6 new places in Westlands', titleCls: 'ell', sub: `<div class="ell">${'The Copper Pot, Nightjar Lounge and 4 more'}</div>`, go: 'explore-up' }),
  ], { head: 'This week', cls: 'av-rows' })}
  <div class="fn mu pad mt-4 mb-8">Ideas and alerts: at most 1 a day. Quiet hours 10pm – 8am. <span class="pt semi" data-go="notif-settings">Change</span></div>`;
const actChips = () => `<div class="mt-3">${chips([chip('All', { on: true }), chip('Plans', { count: 3 }), chip('Friends'), chip('Places'), chip('Money')])}</div>`;
screen('activity', { group: 'core', name: 'Activity', audit: [24] }, () => tabScreen('activity', tabLabel('activity'), actChips() + actRows(), { right: gb('checks') }));

/* ================= Me ================= */
screen('me', { group: 'core', name: 'Me (Seen lives here)', audit: [17] }, () => tabScreen('me', tabLabel('me'), `
  ${grp([li({ lead: av('Amani', 64), title: '<span class="t3">Amani K.</span>', sub: `<div>Westlands · joined Nov 2026</div><div class="mt-2">${tag('Trusted Taster', { tone: 'pri', icon: 'seal-check', size: 'sm' })}</div>`, chev: true, go: 'profile' })], { style: 'margin-top:12px' })}
  ${grp([
    li({ plainIcon: 'seal', cls: 'io-top', title: 'Stamps', value: '6 of 24', go: 'stamp-earned', sub: `<div class="row gap-2 mt-2">${[['prim', 'pencil-simple-line'], ['prim', 'buildings'], ['ink', 'crown-simple'], ['out', 'moon-stars'], ['lock', 'sun-horizon']].map(([k, ic]) => `<span class="stamp ${k} io-stamp32">${IF(ic)}</span>`).join('')}</div><div class="row between mt-3"><span>Next: Night owl</span><span class="tnum">4 of 6 late plans</span></div><div class="mt-1">${barProgress(4 / 6)}</div>` }),
    li({ plainIcon: 'eyes', title: 'Seen', sub: "Friends' visits and Takes · 5 new", chev: true, go: 'seen' }),
    li({ plainIcon: 'pencil-simple-line', title: 'Your Takes', sub: '48 Takes · 96 found them helpful', chev: true, go: 'profile' }),
  ], { cls: 'ico-rows', style: 'margin-top:24px' })}
  ${grp([
    li({ plainIcon: 'bookmark-simple', title: 'Saved places', value: '12', chev: true, go: 'saves' }),
    li({ plainIcon: 'list-heart', title: 'Lists', sub: 'Date night 8 · Rooftops 5 · Brunch 4', chev: true, go: 'saves' }),
    li({ plainIcon: 'users-three', title: 'Crews', sub: '3 crews · 29 plans', chev: true, go: 'crews' }),
  ], { cls: 'ico-rows', head: 'Saved and crews' })}
  ${grp([
    li({ plainIcon: 'gear-six', title: 'Settings', chev: true, go: 'settings' }),
    li({ plainIcon: 'shield-check', title: 'Privacy and your data', chev: true, go: 'privacy' }),
    li({ plainIcon: 'user-plus', title: 'Invite friends', chev: true, go: 'whatsapp' }),
  ], { cls: 'ico-rows', style: 'margin-top:24px' })}
  <div class="mt-8"></div>`, { right: gb('qr-code', 'profile') }));

/* ================= Guest link (mobile web, no app): one tap is the RSVP and the vote ================= */
screen('guest', { group: 'core', name: 'Guest link: one tap (no app)', cls: 'plain', audit: [19], simple: true }, () => `
${sbar(true)}
<div class="main io-web">
  ${ph('saffron', { w: 393, h: 320, cls: '', style: 'height:300px', cls: 'io-top', scrim: 'strong', pos: 'center 40%', inner: `<div class="io-wm">${wordmark(22, 'mono-white')}</div><div class="ov"><div class="row gap-2">${av('Amani', 24)}<span class="sb io-op2">Amani's plan</span></div><div class="t1 mt-1">Dinner, Friday 8pm</div><div class="sb io-op2">Westlands · ${F.stages.picks.in.length} in so far</div></div>` })}
  <div class="pad mt-5"><div class="t2">Which works for you?</div><div class="sb t-2 mt-1">One tap: you're in, and that's your pick.</div><div class="mt-2">${countdown(`Picks close Fri ${F.picksClose}`)}</div></div>
  <div class="pad stack-3 mt-4">${OPTS.slice(0, 2).map(([p, n, m, c], i) => kitCard(`<div class="row gap-3">${ph(p, { w: 72, h: 72, cls: 'r-md', style: 'width:72px;height:72px' })}<div class="grow"><div class="row gap-2"><span class="io-letter">${'AB'[i]}</span><span class="hl ell">${n}</span></div><div class="fn mu mt-1">${m}</div><div class="fn t-2">${c} in</div></div>${btn("I'm in", { kind: 'tinted', size: 'sm', full: false })}</div>`, { pad: 'dense', go: 'guest-done' })).join('')}</div>
  <div class="center mt-2 col">${btn("I can't make it", { kind: 'plain', full: false })}${btn('None of these work for me', { kind: 'plain', full: false })}</div>
</div>
<div class="safari"><div class="url">${I('lock-simple')}plansy.app/p/fri-dinner</div></div>${hbar()}`);

screen('guest-done', { group: 'core', name: "Guest link: you're in (name optional)", cls: 'plain', audit: [19], simple: true }, () => `
${sbar()}
<div class="main io-web">
  <div class="sb-space"></div>
  <div class="pad row between mt-3">${wordmark(22)}<span class="fn mu">No app needed</span></div>
  <div class="col io-hero-c mt-8">${doneDisc()}<div class="dsp mt-3">You're in.</div><div class="bd t-2 mt-1">Your pick: ${F.placeName}. 5 in so far.</div></div>
  <div class="pad mt-8">${field({ label: 'Your name (optional)', placeholder: "So the crew knows it's you", helper: 'Only people in this plan see it.' })}</div>
  <div class="fn mu pad mt-4">Amani shares the winner in your group at 6pm. Changed your mind? Open the link again.</div>
</div>
<div class="dock on-surface io-dock-web">${btn('Get updates on WhatsApp', { icon: 'whatsapp-logo', go: 'whatsapp' })}${btn('Done', { kind: 'plain' })}</div>
<div class="safari"><div class="url">${I('lock-simple')}plansy.app/p/fri-dinner</div></div>${hbar()}`);

/* =====================================================================
   States: empty, loading and error for the main screens.
   Loading uses the kit skeleton (shimmer off in shots and under Reduce Motion).
   ===================================================================== */
const skelLine = (w, cls = 't') => `<span class="skel ${cls}" style="width:${w}"></span>`;

/* Today */
screen('tonight-loading', { group: 'core', name: 'Today, loading' }, () => tabScreen('home', homeTitle(), `
  <div class="pad mt-3">${searchField({ placeholder: 'Ask Plansy', mic: true })}</div>
  <div class="pad mt-5"><span class="skel io-skhero"></span></div>
  ${secHead('Tonight near you')}${skeleton('shelf', { n: 3, w: 172 })}`, { right: meBtn(), subt: homeSubt() }));
screen('tonight-empty', { group: 'core', name: 'Today, nothing planned' }, () => tabScreen('home', homeTitle(), `
  <div class="pad mt-3">${searchField({ placeholder: 'Ask Plansy', mic: true, go: 'ask' })}</div>
  <div class="pad mt-5">${kitCard(emptyState({ icon: 'calendar-blank', title: 'Nothing planned. Yet.', body: 'Your crew is free tonight. Start a plan and Tilly finds a place that fits everyone.', action: btn('Start a plan', { go: 'new-plan', size: 'md', full: false }) }))}</div>
  ${tonightShelf()}<div class="mt-8"></div>`, { right: meBtn(), subt: homeSubt() }));
screen('tonight-error', { group: 'core', name: "Today, offline (saved copy)" }, theme => todayScreen(theme, { offline: true }));

/* Explore */
screen('explore-loading', { group: 'core', name: 'Explore, loading' }, () => `
${exploreTop()}
<div class="sheet io-explore">
  <div class="grab"></div>
  <div class="row pad mt-2 gap-2">${spinner(16)}<span class="t3">Finding places near you</span></div>
  <div class="mt-2">${skeleton('row', { n: 3 })}</div>
</div>${tabbar('explore')}${hbar()}`);
screen('explore-empty', { group: 'core', name: 'Explore, no match for the filters' }, () => `
${exploreTop(['Open now', 'Halal', 'Live music', 'Under KSh 2k'])}
<div class="me-dot" style="left:186px;top:300px"></div>
<div class="sheet io-explore">
  <div class="grab"></div>
  ${emptyState({ icon: 'magnifying-glass', title: 'Nothing open matches', body: 'No halal place with live music under KSh 2k is open near you now.', action: btn('Clear 3 filters', { kind: 'tinted', size: 'md', full: false, go: 'explore' }) })}
</div>${tabbar('explore')}${hbar()}`);
screen('explore-error', { group: 'core', name: "Explore, can't load" }, () => `
${exploreTop()}
<div class="sheet io-explore">
  <div class="grab"></div>
  ${errorState({ icon: 'wifi-slash', title: "Couldn't load places", body: "You're offline. The map shows what was saved at 6:12pm." })}
</div>${tabbar('explore')}${hbar()}`);

/* Place */
screen('place-loading', { group: 'core', name: 'Place page, loading' }, () => `
${sbar()}${nav({ back: 'tonight', collapses: false })}
<div class="main no-tabs">
  <span class="skel io-skplace"></span>
  <div class="pad mt-4">${skelLine('62%', 'h')}${skelLine('80%')}${skelLine('45%')}</div>
  <div class="pad mt-5">${skeleton('text')}</div>
  <div class="mt-5">${skeleton('row', { n: 3 })}</div>
</div>${hbar()}`);
screen('place-empty', { group: 'core', name: 'Place page, new listing (no photos or Takes yet)' }, () => `
${sbar()}${nav({ back: 'tonight', title: 'Mama Oliech Grill', collapses: false, right: gb('export') })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="io-navgap"></div>
  ${ph(null, { cls: 'r-lg io-noph' })}
  <div class="pad mt-4"><div class="t1">Mama Oliech Grill</div><div class="sb mu mt-1">Fish and ugali · Kilimani</div><div class="fn mt-2">${statusText('Hours not confirmed', { tone: 'wn', icon: 'question' })}</div></div>
  <div class="pad mt-5">${kitCard(emptyState({ icon: 'pencil-simple-line', title: 'No Takes yet', body: 'Been here? Your Take helps your friends and the next crew.', action: btn('Write the first Take', { kind: 'tinted', size: 'md', full: false, go: 'take' }) }))}</div>
  ${grp([li({ plainIcon: 'map-pin', title: 'Kirichwa Road, Kilimani', sub: 'From OpenStreetMap', chev: true }), li({ plainIcon: 'storefront', title: 'Own this place?', sub: 'Claim it to add photos, hours and a menu', chev: true, go: 'venue-claim' })], { cls: 'ico-rows', head: 'Details' })}
</div>
${dock(btn(`Pitch to ${F.title}`, { go: 'plan-home', icon: 'users-three' }))}${hbar()}`);
screen('place-error', { group: 'core', name: "Place page, can't load" }, () => `
${sbar()}${nav({ back: 'tonight', collapses: false })}
<div class="main no-tabs"><div class="io-mid">${errorState({ title: "Couldn't load Saffron Yard", body: 'Check your connection. Your saved places still work offline.' })}</div></div>${hbar()}`);

/* Plans */
screen('plans-empty', { group: 'core', name: 'Plan tab, no plans yet' }, () => tabScreen('plan', tabLabel('plan'), `
  <div class="mt-3">${seg(['Plans', 'Crews'], 0)}</div>
  <div class="mt-8">${emptyState({ icon: 'calendar-blank', title: 'Nothing planned. Yet.', body: 'Pick a crew and a night. Tilly finds the place, your friends tap "I\'m in".', action: btn('Start a plan', { go: 'new-plan', size: 'md', full: false, icon: 'plus' }) })}</div>`, { right: gb('plus', 'new-plan') }));
screen('plans-loading', { group: 'core', name: 'Plan tab, loading' }, () => tabScreen('plan', tabLabel('plan'), `
  <div class="mt-3">${seg(['Plans', 'Crews'], 0)}</div>
  ${secHead('Happening')}<div class="pad"><span class="skel io-skcard"></span></div>
  <div class="mt-3">${skeleton('row', { n: 2 })}</div>`, { right: gb('plus', 'new-plan') }));
screen('plans-error', { group: 'core', name: "Plan tab, can't load" }, () => tabScreen('plan', tabLabel('plan'), `
  <div class="mt-3">${seg(['Plans', 'Crews'], 0)}</div>
  <div class="mt-8">${errorState({ title: "Couldn't load your plans", body: 'Plans you opened today are saved. Check your connection to see the rest.' })}</div>`, { right: gb('plus', 'new-plan') }));

/* Plan home */
screen('plan-home-empty', { group: 'core', name: 'Plan home, no picks yet' }, () => `${sbar(true)}${planNav()}
<div class="main no-tabs">
  ${planHero()}
  <div class="mt-4">${stepBar(0)}</div>
  <div class="pad mt-4">${countdown(`Picks close ${F.picksClose}`, '5h 50m')}</div>
  ${secHead("Who's in", { sub: '0 in · 4 waiting' })}
  <div class="pad">${inlineEmpty('No one has picked yet. Most crews answer within the hour.', { icon: 'hourglass' })}</div>
  ${grp(OPTS.slice(0, 2).map(([p, n, m]) => li({ img: p, title: n, sub: `${m.split(' · ')[1]} · no picks yet`, right: check(false) })), { cls: 'img-rows', head: 'Your pick' })}
</div>
${dock(btn('Share the link again', { icon: 'whatsapp-logo', go: 'plan-share' }))}${hbar()}`);
screen('plan-home-loading', { group: 'core', name: 'Plan home, loading' }, () => `${sbar(true)}${planNav()}
<div class="main no-tabs">
  ${planHero()}
  <div class="mt-4">${stepBar(0)}</div>
  <div class="pad mt-5">${skelLine('55%', 'h')}</div>
  <div class="pad mt-4 row gap-3">${Array.from({ length: 5 }, () => '<span class="skel av" style="width:44px;height:44px"></span>').join('')}</div>
  <div class="mt-5">${skeleton('row', { n: 3 })}</div>
</div>${hbar()}`);

/* Square up */
screen('square-up-error', { group: 'core', name: "Square up, payment didn't go through" }, () => `
${sbar()}${nav({ back: 'plan-home', title: 'Square up', collapses: false })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="io-navgap"></div>
  ${squareBody({ error: true })}
</div>
${dock(btn(`Try again: ${F.bill.share}`, { go: 'take' }) + btn('Pay another way', { kind: 'plain' }))}${hbar()}`);

/* Activity */
screen('activity-empty', { group: 'core', name: 'Activity, all caught up' }, () => tabScreen('activity', tabLabel('activity'), `${actChips()}
  <div class="mt-8">${emptyState({ icon: 'bell-simple', title: "You're all caught up", body: 'Invites, picks and bookings show up here. Nothing needs you right now.' })}</div>`));
screen('activity-loading', { group: 'core', name: 'Activity, loading' }, () => tabScreen('activity', tabLabel('activity'), `${actChips()}
  <div class="grp-h">Needs you</div>${skeleton('row', { n: 3 })}<div class="grp-h">Today</div>${skeleton('row', { n: 2 })}`));
screen('activity-error', { group: 'core', name: "Activity, can't load" }, () => tabScreen('activity', tabLabel('activity'), `${actChips()}
  <div class="mt-8">${errorState({ title: "Couldn't load activity", body: "We'll still send invites and booking news as notifications." })}</div>`));
