/* Plansy prototype v2: Tune Tilly (optional taste, allergies, diet), location ask, search, filters, collection,
   This weekend, Right now, menu, reviews, event page and saves. Group 'discover'. iOS 26 frames.
   Built from the shared kit (KIT.md). Local parts are prefixed dz- and listed as kit requests in the hand-over.
   Every person, venue and event is made up. Main screens also come as -empty, -loading and -error. */
(() => {
  /* ---------- allergen icon set: one 1.5 line weight on a 24 grid, drawn for Plansy (fills the kit slot) ---------- */
  const svg = d => `<svg class="alg" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const grain = (y, s) => `<path d="M12 ${y}c${-2.6 * s} 0 ${-4.2 * s}-1.6 ${-4.2 * s}-4.2 ${2.6 * s} 0 ${4.2 * s} 1.6 ${4.2 * s} 4.2z"/>`;
  Object.assign(ALLERGEN_ICONS, {
    peanut: svg('<path d="M12.93 7.72A4.5 4.5 0 1 0 7.72 12.93Q11.4 12.6 11.07 16.28A4.5 4.5 0 1 0 16.28 11.07Q12.6 11.4 12.93 7.72z"/><path d="M7 8.2h.01M9.4 6.6h.01M15 16.6h.01M17.2 15h.01"/>'),
    treenut: svg('<path d="M4.5 10.5C4.5 7 7.8 4.8 12 4.8s7.5 2.2 7.5 5.7z"/><path d="M12 4.8V2.8"/><path d="M6.2 10.5c0 4.6 2.4 8 5.8 10.7 3.4-2.7 5.8-6.1 5.8-10.7"/><path d="M8 7.8h.01M12 7.2h.01M16 7.8h.01"/>'),
    gluten: svg(`<path d="M12 21.5V8"/>${grain(12, 1)}${grain(12, -1)}${grain(15.5, 1)}${grain(15.5, -1)}${grain(19, 1)}${grain(19, -1)}<path d="M12 8c-1.4-1.2-1.4-3.8 0-5 1.4 1.2 1.4 3.8 0 5z"/>`),
    dairy: svg('<path d="M8 8 10 4.5h4L16 8v12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z"/><path d="M8 8h8M10 4.5V2.5h4v2"/><path d="M8 13c1.3.8 2.7.8 4 0s2.7-.8 4 0"/>'),
    egg: svg('<path d="M12 3C8.4 3 5.5 8.4 5.5 13.2a6.5 6.5 0 0 0 13 0C18.5 8.4 15.6 3 12 3z"/><path d="M9 14a3 3 0 0 0 2 2.8"/>'),
    shellfish: svg('<path d="M6 6.5h7.5a5.5 5.5 0 0 1 0 11H12"/><path d="M12 17.5 8.5 15.2v4.6z"/><path d="M13.5 6.5V10M17.4 8.3 15 10.7M19 12.6h-3.6"/><path d="M6 6.5 3 4.5M6 6.5 3.4 8.6"/><path d="M8.6 9h.01"/>'),
    fish: svg('<path d="M21 12c-2 3.2-5 5-8.3 5-3 0-5.4-1.6-7.2-3.5L2.5 16V8l3 2.5C7.3 8.6 9.7 7 12.7 7c3.3 0 6.3 1.8 8.3 5z"/><path d="M16.8 11h.01"/><path d="M10.5 9.6c.7 1.5.7 3.3 0 4.8"/>'),
    soy: svg('<path d="M5 19.2C3.4 15.4 6 9.8 10.4 6.6S17.8 2.9 19.3 4.5s.6 6-3.8 9.5S7 20.6 5 19.2z"/><circle cx="9" cy="14.8" r="1.6"/><circle cx="12.3" cy="11.7" r="1.6"/><circle cx="15.6" cy="8.6" r="1.6"/>'),
    sesame: svg('<ellipse cx="8" cy="8.5" rx="2.2" ry="3.4" transform="rotate(-28 8 8.5)"/><ellipse cx="16" cy="8" rx="2.2" ry="3.4" transform="rotate(24 16 8)"/><ellipse cx="12" cy="16.5" rx="2.2" ry="3.4"/>'),
    mustard: svg('<path d="M9 9.5h6l1 2V20a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-8.5z"/><path d="M10.5 9.5V6.5h3v3M12 6.5V3"/><path d="M10.5 15h3"/>'),
    mollusc: svg('<path d="M12 20.5 3.5 11.2C5 6.6 8.2 4 12 4s7 2.6 8.5 7.2z"/><path d="M12 20.5V4M12 20.5 7.4 5.6M12 20.5l4.6-14.9M12 20.5 4.6 8.6M12 20.5l7.4-11.9"/><path d="M10 20.5h4"/>'),
    other: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 8.5v7M8.5 12h7"/>'),
  });
  const AL = { peanut: 'Peanuts', treenut: 'Tree nuts', gluten: 'Gluten', dairy: 'Dairy', egg: 'Eggs', shellfish: 'Shellfish', mollusc: 'Molluscs', fish: 'Fish', soy: 'Soy', sesame: 'Sesame', mustard: 'Mustard', other: 'Other' };
  /* allergen fact tag on a dish: square kit tag with the drawn icon */
  const algTag = k => `<span class="tag sm square dz-al">${allergenIcon(k)}${AL[k]}</span>`;

  /* ---------- small local parts (KIT REQUEST in the hand-over) ---------- */
  /* save: a plain bookmark glyph with a 44pt hit area (no glass in lists) */
  const save = (on = false) => `<span class="dz-save ${on ? 'on' : ''}" aria-label="${on ? 'Saved' : 'Save'}">${on ? IF('bookmark-simple') : I('bookmark-simple')}</span>`;
  /* friends line: faces + one short sentence */
  const friendLine = (names, t) => `<span class="dz-fr">${avStack(names, 20, { ring: 'var(--card)' })}<span class="ell">${t}</span></span>`;
  const open = (t, tone = 'ok') => `<span class="${tone} semi">${t}</span>`;
  /* the one rich row: square 72 thumb, max 4 lines (name, meta, status, one extra), one tag at most */
  const richRow = ({ p, name, claimed, meta, status, extra = '', go = 'place', saved = null, right = '' }) => li({
    lead: ph(p, { w: 144, h: 144, cls: 'thumb lg' }), cls: 'dz-top', go,
    title: `<span class="dz-rt"><span class="ell">${name}${claimed ? ' ' + seal() : ''}</span>${saved === null ? '' : save(saved)}</span>`,
    sub: `<span class="dz-l ell">${meta}</span><span class="dz-l ell">${status}</span>${extra ? `<span class="dz-l">${extra}</span>` : ''}`,
    right,
  });
  /* spacer as tall as the dock so the last line scrolls clear of it (KIT REQUEST: .main.has-dock padding) */
  const dpad = (two = false) => `<div class="dz-dockpad${two ? ' two' : ''}"></div>`;
  /* one saved state per place, read by search, collection and saves */
  const SAVED = { lantern: false, kanzi: true, nightjar: true, skyline: false };
  const list = (rows, o = {}) => grp(rows, { cls: 'thumb-rows', ...o });

  /* made-up venues (Nairobi) */
  const V = {
    lantern: { p: 'lantern', name: 'Lantern House', claimed: 1, meta: 'Rooftop grill · Westlands · KSh 1,800', status: `${open('Open')} till 12am · 6 min · ${srcRating('4.6', 'Google')}`, extra: friendLine(['Wanjiru', 'Kamau', 'Zara'], '<b class="strong">Wanjiru</b> and 2 friends saved it') },
    kanzi: { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · Kilimani · KSh 2,000', status: `${open('Open')} till 2am · 12 min · ${srcRating('4.5', 'Plansy')}`, extra: tag('2 for 1 till 7pm', { tone: 'wn', size: 'sm', icon: 'tag' }) },
    skyline: { p: 'skyline', name: 'Skyline Terrace', meta: 'Grill and shisha · Westlands · KSh 1,600', status: `${open('Hours not confirmed', 'wn')} · 8 min`, extra: freshLine('Hours 41 days old', 'call first', { tone: 'wn', icon: 'warning' }) },
    nightjar: { p: 'cocktail', name: 'Nightjar Lounge', meta: 'Cocktail bar · CBD · KSh 2,200', status: `${open('Open')} till 1am · 18 min · ${srcRating('4.7', 'Plansy')}`, extra: tag('New', { tone: 'pri', size: 'sm' }) },
  };

  /* ---------- Tune Tilly: optional, opened from Me › Preferences or Tilly's "Tune me" card. No step counter. ---------- */
  const tuneNav = (back, skipTo) => `${sbar()}${nav({ back, close: back === 'me', title: 'Tune Tilly', right: `<span class="dz-skip" data-go="${skipTo}">Skip</span>` })}`;
  const tuneHead = (eyebrow, title, sub) => `<div class="sb-space"></div><div class="pad dz-tune"><div class="fn-em pt">${eyebrow}</div><div class="t1 mt-1">${title}</div><div class="sb t-2 mt-1">${sub}</div></div>`;

screen('persona', { group: 'discover', name: 'Tune Tilly: how you go out, spend and where (optional, from Me)', cls: 'plain' }, () => `
${tuneNav('me', 'allergies')}
<div class="main no-tabs">
  ${tuneHead('About you', 'How do you go out?', 'Three quick answers so Tilly suggests better. Change them any time.')}
  ${secHead('Which sounds like you?')}
  <div class="pad">${tiles([
    tile({ icon: 'calendar-check', label: 'The planner', sub: 'I get the crew out', on: true, lg: true }),
    tile({ icon: 'fork-knife', label: 'The foodie', sub: "It's about the food", lg: true }),
    tile({ icon: 'music-notes', label: 'The night owl', sub: 'Drinks, music, late', lg: true }),
    tile({ icon: 'smiley', label: 'Easy-going', sub: 'I go where the group goes', lg: true }),
  ], 2)}</div>
  ${secHead('Usual spend a head', { sub: 'KSh, food and drinks, before the tip' })}
  ${chips([chip('Under 1k'), chip('1k – 2.5k', { on: true }), chip('2.5k – 4k'), chip('4k+')], { wrap: true }).replace('chips wrap', 'chips dz-wrap')}
  ${secHead('Where you go out most', { sub: 'Pick up to three' })}
  ${chips(['Westlands', 'Kilimani', 'Lavington', 'CBD', 'Karen', 'Kileleshwa'].map((t, i) => chip(t, { on: i < 2, check: true })), { wrap: true }).replace('chips wrap', 'chips dz-wrap')}
  <div class="pad mt-3"><span class="sb pt" data-go="search">Somewhere else? Search an area</span></div>
  ${dpad()}
</div>
${dock(btn('Next: allergies', { go: 'allergies' }), `${I('lock-simple')} Only you see this. Tilly uses it to rank, never to share.`)}${hbar()}`);

  /* allergies: drawn icons, "No allergies" apart, severity per allergen */
  const ALG_ON = ['peanut', 'shellfish'];
screen('allergies', { group: 'discover', name: 'Tune Tilly: allergies (drawn icons, "No allergies" apart, how careful)', cls: 'plain' }, () => `
${tuneNav('persona', 'diet')}
<div class="main no-tabs">
  ${tuneHead('Allergies', 'Anything you can’t eat?', 'Tilly hides dishes and places that aren’t safe, and warns you when a venue hasn’t confirmed.')}
  <div class="pad mt-6">${tiles(Object.keys(AL).map(k => tile({ allergen: k, label: AL[k], on: ALG_ON.includes(k), center: true })), 3)}</div>
  <div class="pad mt-3">${choice({ title: 'No allergies', sub: 'Clears the list above' })}</div>
  ${grp([
    li({ lead: `<span class="ico plain">${allergenIcon('peanut')}</span>`, title: 'Peanuts <span class="er semi">· Severe</span>', sub: 'Hide places that can’t confirm, even traces', right: seg(['Avoid', 'Severe'], 1, { size: 'sm', inline: true }), cls: 'dz-top' }),
    li({ lead: `<span class="ico plain">${allergenIcon('shellfish')}</span>`, title: 'Shellfish', sub: 'Hide dishes with it, still show the place', right: seg(['Avoid', 'Severe'], 0, { size: 'sm', inline: true }), cls: 'dz-top' }),
  ], { head: 'How careful should Tilly be?', cls: 'ico-rows dz-sev' })}
  ${dpad()}
</div>
${dock(btn('Next: diet and faith', { go: 'diet' }), `${I('lock-simple')} Kept on your account only. Your crew sees “someone avoids nuts”, never who.`)}${hbar()}`);

  /* diet and faith: text chips, the same follow-up pattern for halal and alcohol */
  const follow = (q, items, on, foot) => '<div class="mt-3">' + grp([`<div class="li dz-follow"><div class="grow"><div class="ttl">${q}</div></div></div><div class="dz-segrow">${seg(items, on, { size: 'sm' })}</div>`], { foot }) + '</div>';
screen('diet', { group: 'discover', name: 'Tune Tilly: diet and faith (halal and alcohol follow-ups)', cls: 'plain' }, () => `
${tuneNav('allergies', 'taste')}
<div class="main no-tabs">
  ${tuneHead('Diet and faith', 'What do you always keep to?', 'Tilly only suggests places that fit.')}
  <div class="pad mt-4">${tillyLine('<b>46 halal-certified places</b> in Westlands fit this. 31 have good alcohol-free drinks.', { card: true })}</div>
  ${secHead('Faith')}
  ${chips([chip('Halal', { on: true, check: true }), chip('No pork'), chip('Kosher'), chip('Jain')], { wrap: true }).replace('chips wrap', 'chips dz-wrap')}
  ${follow('How strict on halal?', ['Certified only', 'Options are fine'], 0, 'Certified: the venue showed a certificate to Plansy.')}
  ${secHead('Food')}
  ${chips(['Vegetarian', 'Vegan', 'Pescatarian', 'Gluten-free', 'Mild spice'].map(t => chip(t)), { wrap: true }).replace('chips wrap', 'chips dz-wrap')}
  ${secHead('Drinks')}
  ${chips([chip('No alcohol', { on: true, check: true }), chip('Fresh juice bars')], { wrap: true }).replace('chips wrap', 'chips dz-wrap')}
  ${follow('Places that serve alcohol?', ['Fine for me', 'Alcohol-free only'], 0, 'Fine for me: Tilly shows them and points out the alcohol-free drinks.')}
  ${dpad()}
</div>
${dock(btn('Next: what you love', { go: 'taste' }), 'Your crew sees “someone eats halal”, not who.')}${hbar()}`);

  /* taste: photo tiles, pick 3 or more */
  /* photo tile from kit classes; the label stays white when chosen (kit .tile.on .lab turns it blue: KIT REQUEST) */
  const ptile = ([p, t, on]) => `<div class="tile photo ${on ? 'on' : ''}">${ph(p, { w: 240, h: 240, cls: '', scrim: 'strong' })}${on ? `<span class="selbadge">${IB('check')}</span>` : ''}<span class="dz-plab">${t}</span></div>`;
screen('taste', { group: 'discover', name: 'Tune Tilly: what you love (photo tiles, pick 3+)', cls: 'plain' }, () => `
${tuneNav('diet', 'tonight')}
<div class="main no-tabs">
  ${tuneHead('Taste', 'What do you love?', 'Pick three or more. Your Today feed starts here.')}
  <div class="pad mt-2">${statusText('4 picked', { tone: 'pri', icon: 'check-circle' })}</div>
  ${secHead('Food')}
  <div class="pad">${tiles([['ember', 'Nyama', 1], ['saffronFood', 'Indian'], ['crew3', 'Street food', 1], ['thornhill', 'Brunch'], ['bean', 'Coffee'], ['saffronDish', 'Fine dining']].map(ptile), 3)}</div>
  ${secHead('Going out')}
  <div class="pad">${tiles([['kanzi', 'Rooftops', 1], ['cocktail', 'Cocktails'], ['jazz', 'Live music', 1], ['salsa', 'Dancing'], ['openmic', 'Comedy'], ['copper', 'Bars']].map(ptile), 3)}</div>
  ${dpad()}
</div>
${dock(btn('Save and see tonight', { go: 'tonight' }), 'Tilly also learns from what you save and rate. Edit in Me › Preferences.')}${hbar()}`);

  /* ================= location permission in context ================= */
  const pins = [[104, 76, 'saffron', '6 min'], [262, 130, 'kiko', '4 min'], [92, 152, 'lantern', '9 min'], [318, 166, 'kanzi', '12 min']];
screen('perm-location', { group: 'discover', name: 'Location ask, on the first tap of Near me', cls: 'plain' }, () => `
${sbar()}${nav({ back: 'explore', close: true, collapses: false })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="dz-navgap"></div>
  <div class="pad"><div class="minimap tall dz-map"><div class="dz-mapin">${mapArt()}</div>
    ${pins.map(([x, y, p, t]) => `<div class="pin" style="left:${x}px;top:${y}px"><div class="pb"><img src="${photoURL(p, 44, 44)}" alt="">${t}</div></div>`).join('')}
    <div class="me-dot" style="left:178px;top:112px"></div></div>
    <div class="fn mu mt-2">${I('hand-tap')} You tapped <b class="strong">Near me</b> on Explore.</div></div>
  <div class="pad mt-6"><div class="t2">See what’s near you</div>
    <div class="sb t-2 mt-1">Plansy uses your location to show what’s open around you and how long it takes to get there.</div></div>
  <div class="mt-5">${grp([
    li({ plainIcon: 'navigation-arrow', title: 'Only while the app is open', sub: 'For distance, travel time and Right now.', cls: 'dz-top' }),
    li({ plainIcon: 'eye-slash', title: 'Friends never see it', sub: 'Unless you share your live spot on a plan night.', cls: 'dz-top' }),
    li({ plainIcon: 'clock-counter-clockwise', title: 'No history kept', sub: 'Where you are now, not a trail of where you went.', cls: 'dz-top' }),
  ], { cls: 'ico-rows' })}</div>
  ${dpad()}
</div>
${dock(btn('Allow while using the app', { go: 'right-now' }) + btn('Not now, pick an area', { kind: 'plain', go: 'search' }), 'Your phone asks next. Kenya Data Protection Act: switch it off any time in Me › Privacy.')}${hbar()}`);

  /* ================= search results ================= */
  const searchTop = (q = 'rooftop', on = true) => `
  <div class="sb-space"></div>
  <div class="pad dz-q">${searchField({ value: q, clear: true, cancel: true })}</div>
  ${chips([chip('Filters', { icon: 'sliders-horizontal', count: on ? 2 : '', go: 'filters', out: true }), chip('Open now', { on }), chip('Under KSh 2,500', { on }), chip('Halal'), chip('Bookable'), chip('Live music')], {})}`;
  const searchMeta = n => `<div class="pad row between mt-3 dz-meta"><span class="fn mu"><b class="strong tnum">${n}</b> · ${menuBtn('Best match')}</span>${seg([['List', 'list'], ['Map', 'map-trifold']], 0, { size: 'sm', inline: true })}</div>`;
  const searchPage = body => `${sbar()}<div class="main">${body}</div>${tabbar('explore')}${hbar()}`;
screen('search', { group: 'discover', name: 'Search results: 4-line rows, one tag, list or map' }, () => searchPage(`
  ${searchTop()}${searchMeta('24 places')}
  <div class="mt-3">${list([richRow({ ...V.lantern, saved: SAVED.lantern }), richRow({ ...V.kanzi, saved: SAVED.kanzi }), richRow({ ...V.nightjar, saved: SAVED.nightjar }), richRow({ ...V.skyline, saved: SAVED.skyline })])}</div>
  <div class="grp-f">Ratings show their source. Places we can’t confirm are open come last.</div>`));
screen('search-empty', { group: 'discover', name: 'Search: no results (filters too tight)' }, () => searchPage(`
  ${searchTop('rooftop halal brunch')}${searchMeta('0 places')}
  ${emptyState({ icon: 'magnifying-glass', title: 'No rooftop brunch that’s halal and open now', body: 'Two filters are on. Without “Open now” there are 6 places, opening from 9am tomorrow.', action: btn('Remove “Open now”', { kind: 'tinted', size: 'md', full: false, go: 'search' }) })}
  <div class="pad mt-2">${tillyLine('Want me to find a halal brunch with a view for Saturday instead?')}</div>`));
screen('search-loading', { group: 'discover', name: 'Search: loading' }, () => searchPage(`
  ${searchTop()}<div class="pad row between mt-3 dz-meta"><span class="fn mu">Searching Nairobi…</span>${seg([['List', 'list'], ['Map', 'map-trifold']], 0, { size: 'sm', inline: true })}</div>
  <div class="mt-3">${skeleton('row', { n: 5 }).replace('class="grp"', 'class="grp thumb-rows"').replace(/width:44px;height:44px/g, 'width:72px;height:72px')}</div>`));
screen('search-error', { group: 'discover', name: 'Search: could not load' }, () => searchPage(`
  ${searchTop()}
  <div class="mt-8">${errorState({ title: 'Search didn’t go through', body: 'Plansy couldn’t reach the server. Your filters are kept.' })}</div>
  <div class="mt-3">${offlineBar('You’re offline. Saved places still open from Me › Saved.')}</div>`));

  /* ================= filters sheet ================= */
screen('filters', { group: 'discover', name: 'Filters sheet: one header style, every section in a group' }, () => `
<div class="behind" style="transform:scale(.93) translateY(8px);border-radius:44px;overflow:hidden">${mapArt()}</div>${sbar(true)}
<div class="sheet grouped dz-fsheet">
  ${sheetHead({ title: 'Filters', sub: '24 places match', back: 'search', right: 'Reset' })}
  <div class="dz-fscroll">
    ${grp([li({ plainIcon: 'clock', title: 'Open now', sw: true }), li({ plainIcon: 'calendar-blank', title: '<span class="mu">Or open at</span>', value: '<span class="mu">Fri 8:00pm</span>', chev: true })], { cls: 'ico-rows', foot: 'Turn off “Open now” to pick a time.' })}
    ${grp([`<div class="dz-in">${chips([chip('Any'), chip('Under 1k'), chip('1k – 2.5k', { on: true }), chip('2.5k – 4k'), chip('4k+')], { wrap: true }).replace('chips wrap', 'chips dz-wrap')}</div>`], { head: 'Price a head, KSh' })}
    ${grp([`<div class="dz-in"><div class="row between mb-3"><span class="bd">Up to <b class="semi">15 min</b></span><span class="fn mu">${I('car')} by car</span></div>${slider({ value: 1 / 3, ticks: ['5 min', '15 min', '25 min', '45+ min'], on: 1 })}</div>`], { head: 'Distance' })}
    ${grp([li({ icon: 'shield-check', iconBg: 'var(--success)', title: 'Safe for my crew', sub: 'Amani’s crew: no peanuts, no shellfish', sw: true, cls: 'dz-top' }),
      li({ plainIcon: 'question', title: 'Hide places that can’t confirm', sub: 'Off: they show, marked “not confirmed”', sw: false, cls: 'dz-top' })], { head: 'Allergies', cls: 'ico-rows' })}
    ${grp([`<div class="dz-in">${chips([chip('Halal', { on: true, check: true }), chip('Vegetarian'), chip('Vegan'), chip('No alcohol'), chip('Gluten-free')], { wrap: true }).replace('chips wrap', 'chips dz-wrap')}</div>`], { head: 'Diet and faith' })}
    ${grp([`<div class="dz-in">${chips([chip('Rooftop', { on: true, check: true }), chip('Chill'), chip('Lively'), chip('Date night'), chip('Outdoor'), chip('Live music'), chip('Dancing')], { wrap: true }).replace('chips wrap', 'chips dz-wrap')}</div>`], { head: 'Vibe' })}
    ${grp([li({ plainIcon: 'users-three', title: 'Room for', sub: 'A table or space for the whole group', right: stepper(6, { min: 1, max: 30 }) })], { head: 'Group size', cls: 'ico-rows' })}
    ${grp([`<div class="dz-in">${chips([chip('Any', { on: true }), chip('WhatsApp', { icon: 'whatsapp-logo' }), chip('Online'), chip('Walk-in'), chip('No deposit')], { wrap: true }).replace('chips wrap', 'chips dz-wrap')}</div>`], { head: 'How to book' })}
    ${grp([li({ plainIcon: 'identification-card', title: 'Show 18+ places', sub: 'Bars, clubs, shisha. Marked 18+.', sw: true, cls: 'dz-top' }), li({ plainIcon: 'seal-check', title: 'Info Verified only', sub: 'Menu, allergens and hours confirmed by the venue', sw: false, cls: 'dz-top' }), li({ plainIcon: 'star', title: 'Rating', value: '4.0 and up', chev: true })], { head: 'More', cls: 'ico-rows' })}
  </div>
  ${dock(btn('Show 24 places', { go: 'search' }))}
</div>${hbar()}`);

  /* ================= collection feed page ================= */
  const ccard = (v, why, tg = '', photo = '') => `<div class="dz-cc">${pcard({ p: photo || v.p, name: `${v.name}${v.claimed ? ' ' + seal() : ''}`, meta: v.cmeta, w: 361, ratio: 0.56, tagHtml: tg, sub: `<div class="fn t-2 ell">${why}</div>` })}<div class="dz-ccsave">${gb('bookmark-simple', '', { onPhoto: true, size: 'sm', fill: !!SAVED[v.key] })}</div></div>`;
  const C = {
    lantern: { ...V.lantern, key: 'lantern', cmeta: `Rooftop grill · Westlands · KSh 1,800 · ${srcRating('4.6', 'Google')}` },
    kanzi: { ...V.kanzi, key: 'kanzi', cmeta: `Cocktails · Kilimani · KSh 2,000 · ${srcRating('4.5', 'Plansy')}` },
    skyline: { ...V.skyline, key: 'skyline', cmeta: `Grill and shisha · Westlands · KSh 1,600 · ${srcRating('4.1', 'Google')}` },
  };
  const collHero = () => ph('kanzi', { w: 786, h: 600, cls: '', style: 'height:300px', scrim: 'strong', top: true, inner: `<div class="ov">
    <div class="t1">Rooftops in Nairobi</div>
    <div class="fn dz-onp mt-1">24 places · picked by the Plansy team · updated Mon 1 Dec</div>
    <div class="row gap-2 mt-3">${avStack(['Wanjiru', 'Zara', 'Dev'], 24, { ring: 'var(--photo-chip)' })}<span class="fn dz-onp">1.2k saves · Wanjiru follows this</span></div></div>` });
  const collPage = body => `${sbar(true)}${nav({ back: 'tonight', title: 'Rooftops in Nairobi', onPhoto: true, right: `<div class="row gap-2">${gb('export', '', { onPhoto: true })}${gb('bookmark-simple', '', { onPhoto: true })}</div>` })}
<div class="main">${collHero()}
  <div class="row gap-2 mt-4 dz-sortrow"><span class="pad dz-sort">${menuBtn('Top rated')}</span>${chips([chip('Open now'), chip('Under KSh 2k'), chip('Halal')], {})}</div>
  ${body}
</div>${tabbar('home')}${hbar()}`;
screen('collection', { group: 'discover', name: 'Collection: Rooftops in Nairobi (full-width photo cards)' }, () => collPage(`
  <div class="pad stack-4 mt-4 dz-cards">
    ${ccard(C.lantern, '“Best sunset seat. Go before 6.” <span class="mu">Plansy team</span>', tag('Sunset 6:41pm', { glass: true, icon: 'sun-horizon' }))}
    ${ccard(C.kanzi, '“Cocktails with the whole city below.” <span class="mu">Plansy team</span>', tag('DJ from 9pm', { glass: true, live: true }), 'cocktail')}
    ${ccard(C.skyline, '“Shisha, grill and the Westlands lights.” <span class="mu">Plansy team</span>')}
  </div>
  <div class="mt-4">${grp([li({ plainIcon: 'list-bullets', title: 'See all 24 rooftops', sub: '21 more, sorted by top rated', chev: true, go: 'search' })], { cls: 'ico-rows' })}</div>`));
screen('collection-empty', { group: 'discover', name: 'Collection: filters leave nothing' }, () => collPage(`
  ${emptyState({ icon: 'sun-horizon', title: 'No halal rooftops open now', body: 'Skyline Terrace opens at 8pm and is halal certified. Turn off “Open now” to see it.', action: btn('Show all 24 rooftops', { kind: 'tinted', size: 'md', full: false, go: 'collection' }) })}`).replace(chip('Open now'), chip('Open now', { on: true })).replace(chip('Halal'), chip('Halal', { on: true })));
screen('collection-loading', { group: 'discover', name: 'Collection: loading' }, () => collPage(`<div class="pad stack-4 mt-4">${skeleton('card', { w: 361 }).replace('height:451px', 'height:202px')}${skeleton('card', { w: 361 }).replace('height:451px', 'height:202px')}</div>`));
screen('collection-error', { group: 'discover', name: 'Collection: could not load' }, () => collPage(`<div class="mt-4">${errorState({ title: 'This list didn’t load', body: 'The cover came from your last visit. The places need a connection.' })}</div>`));

  /* ================= This weekend ================= */
  const EV = {
    openmic: { p: 'openmic', name: 'Laugh Lab Open Mic', meta: '8:00pm · The Copper Pot, Westlands', status: `${open('Free')} · no tickets · 18+`, extra: friendLine(['Kamau'], '<b class="strong">Kamau</b> is going') },
    jazz: { p: 'jazz', name: 'Jazz on the Terrace', meta: '7:30pm · Mercato Verde, Kilimani', status: `${open('Free')} · book a table by WhatsApp`, extra: tag('Weekly', { icon: 'repeat', size: 'sm', fill: false }) },
    sundowner: { p: 'sundowner', name: 'Afro House Sundowner', meta: '4pm – 11pm · Lantern House, Westlands', status: '<span class="strong semi">From KSh 1,500</span> · tickets on Mookh', extra: friendLine(['Kamau', 'Zara', 'Wanjiru', 'Dev'], '<b class="strong">Kamau, Zara</b> +2 going') },
    salsa: { p: 'salsa', name: 'Salsa Social', meta: '7pm – midnight · Alchemist, Westlands', status: '<span class="strong semi">KSh 500</span> · pay at the door', extra: tag('Class at 7pm', { size: 'sm', icon: 'graduation-cap', fill: false }) },
    brunch: { p: 'thornhill', name: 'Garden Jazz Brunch', meta: '11am – 3pm · Thornhill Gardens, Karen', status: '<span class="strong semi">KSh 2,800</span> · book online', extra: friendLine(['Achieng'], '<b class="strong">Achieng</b> saved this') },
  };
  const erow = (e, saved = false) => richRow({ ...e, go: 'event', saved });
  const wkPage = (body, on = 0) => `${sbar()}${nav({ back: 'tonight', title: 'This weekend' })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('This weekend', `<div class="subt">Fri 5 – Sun 7 Dec · <b>Nairobi</b></div>`)}
  <div class="mt-3">${chips(['All', 'Fri 5', 'Sat 6', 'Sun 7', 'Free', 'Under KSh 1k', 'Friends going'].map((t, i) => chip(t, { on: i === on })), {})}</div>
  ${body}
</div>${tabbar('home')}${hbar()}`;
screen('weekend', { group: 'discover', name: 'This weekend: events by day, 4-line rows' }, () => wkPage(`
  ${grp([erow(EV.openmic), erow(EV.jazz)], { head: 'Friday 5 Dec · 2 events', bigHead: true, cls: 'thumb-rows' })}
  ${grp([erow(EV.sundowner, true), erow(EV.salsa)], { head: 'Saturday 6 Dec · 5 events', bigHead: true, cls: 'thumb-rows', foot: '<span class="pt" data-go="weekend">See 3 more on Saturday</span>' })}
  ${grp([erow(EV.brunch)], { head: 'Sunday 7 Dec · 1 event', bigHead: true, cls: 'thumb-rows' })}
  <div class="grp-f mt-6 dz-end">Plansy doesn’t sell tickets. Each event links to its seller and says when we last checked.</div>`));
screen('weekend-empty', { group: 'discover', name: 'This weekend: nothing with friends going yet' }, () => wkPage(`
  <div class="mt-6">${emptyState({ icon: 'users-three', title: 'No friends going yet', body: '“Friends going” is on, and nobody has picked an event this weekend. Start a plan and your crew picks one.', action: btn('Plan Saturday with the crew', { kind: 'tinted', size: 'md', full: false, go: 'new-plan' }) })}</div>`, 6));
screen('weekend-loading', { group: 'discover', name: 'This weekend: loading' }, () => wkPage(`<div class="grp-h big">Friday 5 Dec</div>${skeleton('row', { n: 2 }).replace(/width:44px;height:44px/g, 'width:72px;height:72px')}<div class="grp-h big">Saturday 6 Dec</div>${skeleton('row', { n: 3 }).replace(/width:44px;height:44px/g, 'width:72px;height:72px')}`));
screen('weekend-error', { group: 'discover', name: 'This weekend: could not load' }, () => wkPage(`<div class="mt-8">${errorState({ title: 'Events didn’t load', body: 'Event listings need a connection. Plans you made still work offline.' })}</div>`));

  /* ================= Right Now: the row pattern the other lists copy ================= */
  const nrow = ({ p, name, claimed, meta, st, sig, mins, mode, right = '' }) => li({
    lead: ph(p, { w: 144, h: 144, cls: 'thumb lg' }), cls: 'dz-top', go: 'place',
    title: `<span class="dz-rt"><span class="ell">${name}${claimed ? ' ' + seal() : ''}</span></span>`,
    sub: `<span class="dz-l ell">${meta}</span><span class="dz-l ell">${st}</span><span class="dz-l">${sig}</span>`,
    value2: right ? null : [mins, mode], right,
  });
  const rnPage = body => `${sbar()}${nav({ back: 'explore', title: 'Right now', right: gb('map-trifold', 'search') })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Right now', `<div class="subt">${I('navigation-arrow')}<b>Westlands</b> · 6:42pm · 38 open</div>`)}
  <div class="mt-3">${chips([chip('Walk-in friendly', { on: true }), chip('Under 15 min'), chip('Food'), chip('Drinks'), chip('Quiet'), chip('Halal')], {})}</div>
  ${body}
</div>${tabbar('explore')}${hbar()}`;
screen('right-now', { group: 'discover', name: 'Right now: open, walk-in, travel, space; unknown hours last' }, () => rnPage(`
  ${grp([
    nrow({ p: 'kiko', name: "Kiko's Kitchen", meta: 'Street food · KSh 900', st: `${open('Open')} till 11pm · ${srcRating('4.4', 'Google')}`, sig: statusText('Space now · venue, 20 min ago', { tone: 'ok', dot: true }), mins: '4 min', mode: 'walk' }),
    nrow({ p: 'lantern', name: 'Lantern House', claimed: 1, meta: 'Rooftop grill · KSh 1,800', st: `${open('Open')} till 12am · ${srcRating('4.8', 'Plansy')}`, sig: statusText('Wait about 10 min · 3 check-ins', { tone: 'wn', dot: true }), mins: '6 min', mode: 'drive' }),
    nrow({ p: 'bean', name: 'Bean & Bloom', meta: 'Café · KSh 1,200', st: `${open('Closes 7:30pm', 'wn')} · ${srcRating('4.6', 'Google')}`, sig: statusText('Quiet · usual at 7pm', { dot: true }), mins: '9 min', mode: 'drive' }),
  ], { head: 'Open now, walk right in · nearest first', cls: 'thumb-rows' })}
  ${grp([
    nrow({ p: 'skyline', name: 'Skyline Terrace', meta: 'Grill and shisha · KSh 1,600', st: `${open('May be open', 'wn')} · 8 min · hours 41 days old`, sig: statusText('18+', { icon: 'identification-card' }), right: `<span class="dz-call">${gb('phone', '', { size: 'sm' })}</span>` }),
  ], { head: 'Hours not confirmed · call before you go', cls: 'thumb-rows', foot: 'We ask venues to confirm hours every week. Unconfirmed places always come last.' })}`));
screen('right-now-empty', { group: 'discover', name: 'Right now: nothing open nearby' }, () => rnPage(`
  <div class="mt-6">${emptyState({ icon: 'moon-stars', title: 'No walk-in space within 15 min', body: 'The places near you are full right now. 4 take walk-ins within 25 min by car.', action: btn('Show 25 min by car', { kind: 'tinted', size: 'md', full: false, go: 'right-now' }) })}</div>`));
screen('right-now-loading', { group: 'discover', name: 'Right now: finding what’s open' }, () => rnPage(`<div class="grp-h">Checking what’s open near you…</div>${skeleton('row', { n: 4 }).replace(/width:44px;height:44px/g, 'width:72px;height:72px')}`));
screen('right-now-error', { group: 'discover', name: 'Right now: location off' }, () => rnPage(`
  <div class="mt-6">${emptyState({ icon: 'navigation-arrow', title: 'Location is off for Plansy', body: 'Right now needs where you are to show travel times. Or pick an area by hand.', action: btn('Turn on in Settings', { kind: 'tinted', size: 'md', full: false, go: 'perm-location' }) })}</div>
  <div class="pad center"><span class="sb pt" data-go="search">Pick an area</span></div>`));

  /* ================= menu ================= */
  /* name, description, price on line 3 (always left-aligned), allergen facts, safety line; photo on the right when there is one */
  const dish = ({ img, name, desc, price, al = [], confirmed = true, st, note = '' }) => li({
    cls: 'dz-top dz-dish',
    title: `<span class="semi">${name}</span>`,
    sub: `<span class="dz-l">${desc}</span><span class="dz-l strong tnum semi">${price}</span>${confirmed ? `<span class="dz-als">${al.length ? al.map(algTag).join('') : tag('No major allergens · venue confirmed', { tone: 'ok', size: 'sm', icon: 'seal-check' })}</span>` : ''}<span class="dz-l">${st}${note ? ` <span class="mu">· ${note}</span>` : ''}</span>`,
    right: img ? ph(img, { w: 144, h: 144, cls: 'thumb lg' }) : '',
  });
  const safe = statusText('Safe for you', { tone: 'ok', icon: 'check-circle' });
  const menuPage = (body, q = '') => `${sbar()}${nav({ back: 'place', title: 'Menu', right: gb('export') })}
<div class="main no-tabs">
  <div class="sb-space"></div>
  ${largeTitle('Menu', `<div class="subt"><b>Saffron Yard</b>&nbsp;${seal()} · 42 dishes · KSh 350 – 3,200</div>`)}
  <div class="pad mt-2">${statusText('Halal certified kitchen', { tone: 'ok', icon: 'certificate' })}</div>
  <div class="pad mt-3">${searchField({ placeholder: 'Search 42 dishes', value: q, clear: !!q })}</div>
  <div class="mt-3">${chips([chip('Safe for my allergies', { on: true, icon: 'shield-check' }), chip('Safe for my crew', { icon: 'users-three' }), chip('Vegetarian'), chip('Spicy'), chip('Under KSh 1k')], {})}</div>
  <div class="mt-2">${chips([chip('Grill', { on: true }), chip('Curries'), chip('Breads'), chip('Sides'), chip('Drinks')], {})}</div>
  ${body}
</div>${hbar()}`;
screen('menu', { group: 'discover', name: 'Menu: allergens per dish; unconfirmed dishes show no allergen chips' }, () => menuPage(`
  <div class="pad mt-4">${callout({ icon: 'seal-check', tone: 'ok', title: 'Allergens checked by the venue', body: '24 Nov · 36 of 42 dishes confirmed. The other 6 say “not confirmed”.' })}</div>
  <div class="pad mt-3 fn mu">${I('eye-slash')} 7 dishes with peanuts or shellfish hidden. <span class="pt semi" data-go="menu">Show them</span></div>
  ${grp([
    dish({ img: 'saffronFood', name: 'Tandoori lamb chops', desc: 'Four chops, mint chutney, onion salad', price: 'KSh 1,850', al: ['dairy'], st: safe, note: 'most ordered' }),
    dish({ img: 'saffronDish', name: 'Paneer tikka', desc: 'Charred paneer, peppers, green chutney. Vegetarian.', price: 'KSh 1,100', al: ['dairy'], st: safe }),
    dish({ name: 'Chicken malai kebab', desc: 'Cream and cardamom marinade', price: 'KSh 1,350', confirmed: false, st: `${statusText('Allergens not confirmed', { tone: 'wn', icon: 'warning' })} <span class="pt fn semi">Ask the venue</span>` }),
  ], { head: 'From the grill · 12 dishes', bigHead: true, foot: '<span class="pt semi" data-go="menu">See all 12 grill dishes</span>' })}
  ${grp([
    dish({ name: 'Garlic naan', desc: 'From the clay oven, butter on top', price: 'KSh 350', al: ['gluten', 'dairy', 'sesame'], st: safe }),
  ], { head: 'Breads · 5 dishes', bigHead: true, foot: '<span class="pt semi" data-go="menu">See all 5 breads</span>' })}
  ${grp([
    dish({ name: 'Kachumbari', desc: 'Tomato, onion, coriander, lime', price: 'KSh 400', st: safe }),
  ], { head: 'Sides · 8 dishes', bigHead: true, foot: 'Menu and prices from the venue, 24 Nov. Prices may change. <span class="pt">Report a wrong item</span>' })}`));
screen('menu-empty', { group: 'discover', name: 'Menu: no dish matches' }, () => menuPage(`
  <div class="mt-4">${emptyState({ icon: 'bowl-food', title: 'No safe dish matches “prawn”', body: 'Prawn dishes are hidden because you avoid shellfish. Kachumbari and the paneer are safe picks.', action: btn('Clear search', { kind: 'tinted', size: 'md', full: false, go: 'menu' }) })}</div>`, 'prawn'));
screen('menu-loading', { group: 'discover', name: 'Menu: loading' }, () => menuPage(`<div class="grp-h big">From the grill</div>${skeleton('row', { n: 4 })}`));
screen('menu-error', { group: 'discover', name: 'Menu: no menu yet' }, () => menuPage(`
  <div class="mt-4">${emptyState({ icon: 'receipt', title: 'Menu not loaded', body: 'You’re offline. Allergen info is never shown from an old copy, so check with the venue.', action: btn('Try again', { kind: 'tinted', size: 'md', full: false, go: 'menu' }) }).replace('class="empty"', 'class="empty err"')}</div>`));

  /* ================= reviews ================= */
  const review = ({ who, meta, n, crit, text, imgs = [], y, h, reply }) => kitCard(`
    <div class="row gap-3">${av(who, 40)}<div class="grow"><div class="hl">${who}</div><div class="fn mu">${meta}</div></div>${btn('', { kind: 'plain', size: 'sm', icon: 'dots-three', full: false })}</div>
    <div class="row gap-2 mt-3">${starRow(n, 15)}<span class="fn mu">${crit}</span></div>
    <div class="mt-1">${statusText('Verified visit', { tone: 'ok', icon: 'seal-check' })}</div>
    <div class="co mt-2">${text}</div>
    ${imgs.length ? `<div class="row gap-2 mt-3">${imgs.map(p => ph(p, { w: 168, h: 168, cls: 'r-md', style: 'width:84px;height:84px' })).join('')}</div>` : ''}
    <div class="row gap-2 mt-3">${chip('Yummy', { react: true, icon: 'fork-knife', count: y, size: 'sm' })}${chip('Helpful', { react: true, on: h > 5, icon: 'thumbs-up', count: h, size: 'sm' })}</div>
    ${reply ? `<div class="mt-3">${callout({ icon: 'storefront', title: `Reply from Saffron Yard`, body: `${reply} <span class="mu">· 1 day later</span>` })}</div>` : ''}`);
  const revPage = (body, net = 9) => `${sbar()}${nav({ back: 'place', title: 'Reviews', right: btn('Write a Take', { kind: 'tinted', size: 'sm', icon: 'note-pencil', full: false, go: 'take' }) })}
<div class="main no-tabs">
  <div class="sb-space"></div>
  ${largeTitle('Reviews', `<div class="subt"><b>Saffron Yard</b>&nbsp;${seal()} · Indian grill · Westlands</div>`)}
  <div class="mt-4">${ratingCells([[net ? '4.6' : '–', 'Friends', net ? '4' : ''], ['4.4', 'Plansy', '212'], ['4.5', 'Google', '1.2k']])}</div>
  <div class="grp-f">Each source shown as given, never mixed. Google via our data partner, 12 Nov.</div>
  <div class="pad dz-crit mt-4">${[['Food', 4.6], ['Service', 4.1], ['Value', 3.9], ['Vibe', 4.5]].map(([t, v]) => `<div><span class="fn t-2">${t}</span>${barProgress(v / 5)}<span class="fn semi tnum">${v}</span></div>`).join('')}</div>
  <div class="mt-5">${seg([`Your network · ${net}`, 'Everyone · 212'], 0)}</div>
  <div class="row gap-2 mt-3 dz-sortrow"><span class="pad dz-sort">${menuBtn('Most helpful')}</span>${chips([chip('Verified visits'), chip('With photos')], {})}</div>
  ${body}
</div>${hbar()}`;
screen('reviews', { group: 'discover', name: 'Reviews: one scope control, sources apart, verified visits, owner reply' }, () => revPage(`
  <div class="pad stack-3 mt-4">
    ${review({ who: 'Wanjiru', meta: '28 Nov · Friday dinner, 5 people', n: 5, crit: 'Food 5 · Service 4 · Value 4', text: 'The lamb chops are unreal. Ask for the window table, and tell them if anyone has a nut allergy. They were careful with us.', imgs: ['saffronFood', 'saffronDish', 'saffronRoom'], y: 12, h: 4, reply: 'Thank you, Wanjiru. The window table is yours next time. Ask for Joseph.' })}
    ${review({ who: 'Brian', meta: '14 Nov · with Kamau', n: 4, crit: 'Food 5 · Service 3 · Value 4', text: 'Great food, slow on a Friday. Book ahead.', y: 6, h: 9 })}
  </div>
  <div class="grp-f mt-3">Verified visit: booked or paid through Plansy, or checked in at the place.</div>`));
screen('reviews-empty', { group: 'discover', name: 'Reviews: no one in your network yet' }, () => revPage(`
  <div class="mt-4">${emptyState({ icon: 'chat-circle-text', title: 'None of your friends have been', body: 'Be the first in your network. 212 people reviewed it on Plansy.', action: btn('Write the first Take', { kind: 'tinted', size: 'md', full: false, go: 'take' }) })}</div>`, 0));
screen('reviews-loading', { group: 'discover', name: 'Reviews: loading' }, () => revPage(`<div class="pad stack-3 mt-4">${kitCard(skeleton('text'))}${kitCard(skeleton('text'))}</div>`));
screen('reviews-error', { group: 'discover', name: 'Reviews: could not load' }, () => revPage(`<div class="mt-4">${errorState({ title: 'Reviews didn’t load', body: 'Ratings above are from your last visit, 2h ago.' })}</div>`));

  /* ================= event page ================= */
  const evHero = () => ph('sundowner', { w: 786, h: 720, cls: '', style: 'height:340px', top: true, scrim: 'strong', inner: `<div class="dz-topscrim"></div><div class="ov"><div class="fn-em dz-onp">Sat 6 Dec · 4pm – 11pm</div><div class="t1 mt-1">Afro House Sundowner</div></div>` });
  const evNav = () => `${sbar(true)}${nav({ back: 'weekend', title: '', onPhoto: true, right: `<div class="row gap-2">${gb('export', '', { onPhoto: true })}${gb('bookmark-simple', '', { onPhoto: true })}</div>` })}`;
screen('event', { group: 'discover', name: 'Event: poster, one tag, friends going, tickets with source, 18+' }, () => `
${evNav()}
<div class="main no-tabs">
  ${evHero()}
  <div class="pad mt-4">
    <div class="sb" data-go="place"><span class="semi">Lantern House</span> ${seal()} <span class="mu">· Westlands · 9 min · Live DJ</span></div>
    <div class="mt-2">${tag('Selling fast · 80% sold', { tone: 'wn', icon: 'lightning' })}</div>
    <div class="row gap-3 mt-4">${avStack(['Kamau', 'Zara', 'Wanjiru', 'Dev', 'Nia'], 28, { ring: 'var(--bg)' })}<span class="sb t-2 grow ell"><b class="strong semi">Kamau, Zara</b> +3 going</span></div>
  </div>
  <div class="mt-5">${grp([
    li({ plainIcon: 'ticket', title: 'From KSh 1,500', sub: 'Early bird KSh 1,500 · door KSh 2,000', chev: true }),
    li({ plainIcon: 'calendar-blank', title: 'Sat 6 Dec, 4pm – 11pm', sub: 'Doors 3:30pm · sunset 6:41pm', chev: true }),
    li({ plainIcon: 'map-pin', title: 'Lantern House, Westlands', sub: '9 min drive · parking on site', chev: true, go: 'place' }),
    li({ plainIcon: 'identification-card', title: '18+ · ID at the door', sub: 'Halal grill menu, alcohol served' }),
  ], { cls: 'ico-rows', foot: `Tickets on Mookh, price checked 2h ago. Details from @lanternhouse on Instagram. Plansy doesn’t sell these tickets. <span class="pt">Report a problem</span>` })}</div>
  ${dpad(true)}
</div>
${dock(btn('Plan this with friends', { go: 'new-plan', icon: 'users-three' }) + btn('Get tickets on Mookh', { kind: 'plain', icon: 'arrow-square-out' }))}${hbar()}`);
screen('event-empty', { group: 'discover', name: 'Event: sold out (waitlist)' }, () => `
${evNav()}
<div class="main no-tabs">${evHero()}
  <div class="mt-2">${emptyState({ icon: 'ticket', title: 'Sold out on Mookh', body: 'Checked 10 min ago. Mookh sometimes releases returns on the day. Lantern House is still open for dinner.', action: '' })}</div>
  ${grp([li({ plainIcon: 'bell-simple', title: 'Tell me if tickets come back', sw: true }), li({ plainIcon: 'calendar-plus', title: 'Next Sundowner', sub: 'Sat 20 Dec · tickets from Mon', chev: true, go: 'weekend' })], { cls: 'ico-rows' })}
  ${dpad()}
</div>
${dock(btn('Plan dinner at Lantern House instead', { go: 'new-plan' }))}${hbar()}`);
screen('event-loading', { group: 'discover', name: 'Event: loading' }, () => `
${sbar()}${nav({ back: 'weekend', collapses: false })}
<div class="main no-tabs"><span class="skel ph dz-skhero"></span><div class="pad mt-4">${skeleton('text')}</div><div class="mt-4">${skeleton('row', { n: 3 })}</div></div>${hbar()}`);
screen('event-error', { group: 'discover', name: 'Event: cancelled by the organiser' }, () => `
${evNav()}
<div class="main no-tabs">${evHero()}
  <div class="pad mt-4">${callout({ icon: 'calendar-x', tone: 'er', title: 'Cancelled by the organiser', body: 'Posted by @lanternhouse, 2 Dec, 9:14am. Refunds are handled by Mookh.' })}</div>
  <div class="mt-5">${grp([li({ plainIcon: 'calendar-blank', title: 'Other events this weekend', sub: '7 in Nairobi · 2 with friends going', chev: true, go: 'weekend' })], { cls: 'ico-rows' })}</div>
  ${dpad()}
</div>
${dock(btn('See this weekend', { go: 'weekend' }))}${hbar()}`);

  /* ================= saves and collections ================= */
  const coll = ([p, t, s, people]) => `<div data-go="search">${ph(p, { w: 348, h: 236, cls: 'r-lg', scrim: 'full', style: 'height:118px', inner: `${people ? `<div class="tr">${avStack(people, 24, { ring: 'var(--photo-chip)' })}</div>` : ''}<div class="ov"><div class="hl">${t}</div><div class="fn dz-onp">${s}</div></div>` })}</div>`;
  const svPage = (body, subt = '42 places · 6 events · 4 lists') => `${sbar()}${nav({ back: 'me', title: 'Saved', right: gb('plus') })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Saved', `<div class="subt">${subt}</div>`)}
  ${body}
</div>${tabbar('me')}${hbar()}`;
screen('saves', { group: 'discover', name: 'Saved: your lists as tiles, Want to go as compact rows' }, () => svPage(`
  <div class="coll pad mt-4">${[
    ['saffron', 'Favourites', '18 places'], ['kanzi', 'Want to go', '12 places · 2 events'],
    ['saffronRoom', 'Date night ideas', '7 places · with Wanjiru', ['Wanjiru']], ['lantern', "Achieng's birthday", '5 places · crew of 8', ['Achieng', 'Kamau', 'Brian']],
  ].map(coll).join('')}</div>
  ${secHead('Want to go', { see: 'Map', go: 'search' })}
  ${list([
    richRow({ ...V.kanzi, saved: SAVED.kanzi, extra: `<span class="fn t-2">${I('bookmark-simple')} Saved 3 days ago · Zara loved it</span>` }),
    richRow({ ...EV.sundowner, go: 'event', saved: true, extra: `<span class="fn t-2">${I('bookmark-simple')} Saved yesterday · 80% sold</span>` }),
    richRow({ ...V.nightjar, saved: SAVED.nightjar, extra: `<span class="fn t-2">${I('bookmark-simple')} Saved from Brian’s Take</span>` }),
  ])}`));
screen('saves-empty', { group: 'discover', name: 'Saved: nothing saved yet' }, () => svPage(`
  <div class="mt-6">${emptyState({ icon: 'bookmark-simple', title: 'Nothing saved. Yet.', body: 'Tap the bookmark on any place or event. Tilly uses your saves to suggest the next night out.', action: btn('Explore Nairobi', { kind: 'tinted', size: 'md', full: false, go: 'explore' }) })}</div>`, 'No saves yet'));
screen('saves-loading', { group: 'discover', name: 'Saved: loading' }, () => svPage(`<div class="coll pad mt-4">${[0, 1, 2, 3].map(() => '<span class="skel ph dz-sktile"></span>').join('')}</div><div class="grp-h big">Want to go</div>${skeleton('row', { n: 2 })}`));
screen('saves-error', { group: 'discover', name: 'Saved: offline' }, () => svPage(`
  <div class="mt-4">${offlineBar('You’re offline. Showing what was saved at 6:12pm.')}</div>
  <div class="coll pad mt-4">${[['saffron', 'Favourites', '18 places'], ['kanzi', 'Want to go', '12 places · 2 events']].map(coll).join('')}</div>
  <div class="grp-f mt-3">Shared lists need a connection to update.</div>`));
})();
