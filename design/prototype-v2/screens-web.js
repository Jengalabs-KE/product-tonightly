/* Plansy prototype v2: web at 1440 (desktop) and 390 (phone browser). Same structure as the app:
   the Today feed, the place page, and the guest link that needs no app. Content is made up.
   desk(id, meta, fn) and webNav(on) keep their signatures: other files call them. */
function desk(id, meta, fn) { SCREENS.push({ id, kind: 'desk', group: 'web', ...meta, fn }); }
const webNav = (on = 'home') => `<div class="dnav">${wordmark(28)}<div class="row gap-6 mt-0">${ACTIVE_TABS.tabs.filter(t => !t.avatar).map(t => `<span class="nl ${on === t.key ? 'on' : ''}">${t.label}</span>`).join('')}</div><span class="grow"></span><div style="width:360px;flex:none">${searchField({ placeholder: 'Ask Plansy', go: 'ask' })}</div>${av('Amani', 36)}</div>`;

/* ---------- shared web content ---------- */
const webFoot = () => `<div class="g2-foot fn mu"><span class="semi t-2">Plansy</span><span>About</span><span>Privacy</span><span>Terms</span><span>Get the app</span><span class="grow"></span><span class="row gap-1">${I('navigation-arrow')}Nairobi · English</span></div>`;
const webTakes = (n = 3) => [['Wanjiru', 'The lamb chops are unreal. Ask for the window table.'], ['Brian', 'Loud on Fridays, but the staff keep it moving. Book ahead.'], ['Kamau', 'Good for a group of six. Share the platter.']].slice(0, n).map(([n, t]) => kitCard(`<div class="row gap-2">${av(n, 28)}<b class="strong sb">${n}</b><span class="fn mu">${starRow(5, 12)}</span></div><div class="co mt-2">"${t}"</div>`)).join('');
const webPlanCopy = (big = true) => `
  <div class="${big ? 'sb' : 'fn'} g2-sub2">${FRIDAY.crewName} · ${FRIDAY.dayShort} ${FRIDAY.time}</div>
  <div class="${big ? 'lt' : 't1'}">${FRIDAY.title}</div>
  <div class="${big ? 'bd' : 'sb'} g2-sub2">${FRIDAY.placeName} leads 3 to 1</div>
  <div class="row gap-3 mt-3">${avStack(FRIDAY.stages.picks.in, big ? 32 : 26, { ring: 'transparent' })}<span class="${big ? 'bd' : 'sb'} semi">${crewCounts('picks')} · closes ${FRIDAY.picksClose}${big ? ` (${FRIDAY.timeLeft})` : ''}</span></div>`;
const TRENDING = [
  { p: 'sundowner', name: 'Afro House Sundowner', meta: 'Lantern House · tonight 6pm', tagHtml: tag('Live', 'live'), sub: freshLine('Mookh, 41 tickets today', '', { icon: 'trend-up' }) },
  { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · Kilimani', sub: freshLine('Instagram, 60+ posts this week', '', { icon: 'trend-up' }) },
  { p: 'kiko', name: "Kiko's Kitchen", meta: 'Street food · Westlands', sub: freshLine('Plansy, 23 plans this week', '', { icon: 'trend-up' }) },
  { p: 'copper', name: 'The Copper Pot', meta: 'Bar · Lavington · new', sub: freshLine('Google, 120 new reviews', '', { icon: 'trend-up' }) },
];
const WEEKEND = [
  { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Fri 5 Dec · 7:30pm · Mercato Verde', sub: '<div class="fn t-2">Free entry · Achieng going</div>' },
  { p: 'salsa', name: 'Salsa Social', meta: 'Fri 5 Dec · 8pm · Kilimani', sub: '<div class="fn t-2">KSh 800 · Kamau going</div>' },
  { p: 'openmic', name: 'Open Mic Westlands', meta: 'Sat 6 Dec · 7pm · The Copper Pot', sub: '<div class="fn t-2">KSh 500</div>' },
  { p: 'thornhill', name: 'Garden brunch', meta: 'Sun 7 Dec · 11am · Thornhill', sub: `<div class="fn t-2">${srcRating('4.6', 'Plansy')}</div>` },
];
const COLLS = [['skyline', 'Rooftops', 24], ['ember', 'Late-night food', 19], ['bar', 'Cocktail bars', 31], ['saffronRoom', 'Date night', 27]];
const collTile = ([p, t, n], h = 140) => `<div data-go="collection">${ph(p, { w: 280, h, cls: 'r-lg', scrim: 'full', style: `height:${h}px`, inner: `<div class="ov"><div class="hl">${t}</div><div class="fn g2-sub2">${n} places</div></div>` })}</div>`;
const webGrid = (cards, ratio = 1) => `<div class="g2-grid g2-cols-4 mt-3">${cards.map(c => `<div>${pcard({ ...c, w: 260, ratio })}</div>`).join('')}</div>`;

/* ---------- web home at 1440: the hero plan, friends, then the Today feed ----------
   motion: cards lift 2px on hover (200ms standard); the feed never moves under the pointer. */
desk('web-home', { name: 'Web home at 1440', url: 'plansy.app', audit: [1, 20] }, () => `${webNav('home')}
<div class="dwrap g2-flush" style="padding-top:28px;padding-bottom:48px">
  <div><div class="lt">${homeTitle()}</div><div class="sb t-2 row gap-1">${I('navigation-arrow')}<b class="strong">Westlands</b>${I('caret-down')}<span class="mu">· Friday 5 Dec</span></div></div>
  <div class="g2-home-grid mt-5">
    <div data-go="plan-home">${ph('saffron', { w: 760, h: 380, cls: 'r-xl', style: 'height:380px', scrim: 'side', both: true, pos: 'center 30%', inner: `<div class="ov g2-hero-copy" style="left:32px;bottom:28px">${webPlanCopy()}<div class="mt-5">${btn('Pick your spot', { full: false, go: 'plan-home' })}</div></div>` })}</div>
    <div class="g2-fill">
      ${grp([`<div class="t3 g2-card-h">Friends went</div>`, ...[['Wanjiru', 'Lantern House', '"Best sunset in Westlands."', 'lantern'], ['Brian', "Kiko's Kitchen", 'Last night', 'kiko'], ['Achieng', 'Mercato Verde', '"Ask for the garden table."', 'mercato'], ['Zara', 'Bean & Bloom', '"Vegan brunch done right."', 'bean'], ['Kamau', 'Skyline Terrace', 'Sunday', 'skyline']].map(([n, p, q, img]) => li({ avatar: n, title: `<span class="semi">${n}</span> · ${p}`, sub: q, right: thumb(img), go: 'seen' }))], { cls: 'av-rows' })}</div>
  </div>
  <div class="sec">${secHead('Trending in Nairobi', { sub: 'What people are talking about this week', see: 'See all', go: 'explore' })}${webGrid(TRENDING, .75)}</div>
  <div class="sec">${secHead('This weekend', { see: 'See all', go: 'weekend' })}${webGrid(WEEKEND, .75)}</div>
  <div class="sec">${secHead('Collections', { see: 'See all', go: 'collection' })}<div class="g2-grid g2-cols-4 mt-3">${COLLS.map(c => collTile(c)).join('')}</div></div>
  ${webFoot()}
</div>`);

desk('web-home-loading', { name: 'Web home at 1440: loading', url: 'plansy.app', audit: [1] }, () => `${webNav('home')}
<div class="dwrap" style="padding-top:28px;padding-bottom:48px">
  <div><div class="lt">${homeTitle()}</div><div class="sb t-2 row gap-1">${I('navigation-arrow')}<b class="strong">Westlands</b>${I('caret-down')}</div></div>
  <div class="g2-home-grid mt-5"><span class="skel ph g2-skel-hero" style="height:380px"></span><div>${secHead('Friends went', { level: 'group' })}${skeleton('row', { n: 5 })}</div></div>
  <div class="sec">${secHead('Trending in Nairobi')}<div class="g2-grid g2-cols-4 mt-3">${Array.from({ length: 4 }, () => `<div><span class="skel ph" style="display:block;height:195px"></span><div class="mt-2">${skeleton('text')}</div></div>`).join('')}</div></div>
</div>`);

/* ---------- web place at 1440 ---------- */
desk('web-place', { name: 'Web place page at 1440', url: 'plansy.app/nairobi/saffron-yard', audit: [2, 8] }, () => `${webNav('explore')}
<div class="dwrap g2-flush" style="padding-top:24px;padding-bottom:48px">
  <div class="fn mu">Nairobi · Westlands · Restaurants</div>
  <div class="row between mt-2" style="align-items:flex-end">
    <div><div class="row gap-3"><span class="lt">Saffron Yard ${seal()}</span></div>
      <div class="bd t-2 mt-1"><span class="ok semi">Open till 11pm</span> · Indian grill · Westlands · KSh 2,400 a head</div>
      <div class="mt-3">${tags([tag('90+ mentions this week', { tone: 'pri', icon: 'trend-up' }), tag('Halal', { icon: 'check-circle' }), tag('Night Safe', { icon: 'shield-check' })])}</div></div>
    <div class="row gap-2">${btn('Save', { kind: 'tinted', size: 'sm', full: false, icon: 'bookmark-simple' })}${btn('Write a Take', { kind: 'tinted', size: 'sm', full: false, icon: 'pencil-simple-line', go: 'take' })}${btn('Share', { kind: 'tinted', size: 'sm', full: false, icon: 'export' })}</div>
  </div>
  <div class="g2-gallery mt-5">${ph('saffron', { w: 560, h: 308, cls: 'g2-span2', inner: `<div class="tl" style="top:auto;bottom:12px">${tag('24 photos', { glass: true, icon: 'camera' })}</div>` })}${ph('saffronFood', { w: 280, h: 150, cls: '' })}${ph('saffronDish', { w: 280, h: 150, cls: '' })}${ph('saffronRoom', { w: 280, h: 150, cls: '' })}${ph('cocktail', { w: 280, h: 150, cls: '' })}</div>
  <div class="g2-place-grid mt-6">
    <div>
      ${pageTabs([['Overview'], ['Menu', 42], ['Takes', 32], ['Events', 2]], 0)}
      <div class="g2-grid g2-cols-2 mt-5">
        <div>
          ${ratingCells([['4.6', 'Friends', '4&nbsp;went'], ['4.8', 'Plansy', '32&nbsp;Takes'], ['4.5', 'Google', '1.2k&nbsp;reviews']])}
          <div class="mt-2">${freshLine('Hours confirmed by the venue 3 days ago', 'Google rating live', { icon: 'seal-check' })}</div>
          <div class="mt-5">${kitCard(`<div class="row gap-3">${avStack(['Wanjiru', 'Brian', 'Kamau'], 28, { ring: 'var(--card)' })}<span class="fn t-2"><b class="strong">Wanjiru, Brian</b> and 2 friends went</span></div><div class="co mt-3">"The lamb chops are unreal. Ask for the window table."</div><div class="fn mu mt-2">Wanjiru · ${starRow(5, 13)} · Booked with Plansy</div>`)}</div>
          ${secHead('What Takes say', { level: 'group' })}
          <div class="mt-2">${wrapChips([['Lamb chops', 14], ['Live band', 9], ['Good for groups', 8], ['Great value', 6], ['Slow at first', 3]].map(([t, n]) => chip(t, { size: 'sm', count: n })))}</div>
          ${secHead('Takes', { level: 'group' })}
          <div class="stack-3 mt-2">${webTakes()}</div>
          <div class="mt-2">${btn('See all 32 Takes', { kind: 'plain', size: 'sm', full: false, go: 'take' })}</div>
        </div>
        <div>
          ${grp([
            li({ plainIcon: 'clock', title: 'Open now · till 11pm', sub: 'Fri to Sat till 11pm · Sun till 9pm', chev: true }),
            li({ plainIcon: 'warning-circle', title: '18 nut-free dishes', sub: '6 with peanuts · venue, 24 Nov', chev: true, go: 'menu' }),
            li({ plainIcon: 'shield-check', title: 'Night Safe', sub: 'Door security · lit parking', chev: true }),
            li({ plainIcon: 'wheelchair', title: 'Step-free entrance', sub: 'Parking for 20 cars' }),
          ], { cls: 'ico-rows', style: 'margin:0' })}
          <div class="stack-1 mt-3"><div class="cp mu">Facts: the venue (claimed 12 Oct), Overture Maps, OpenStreetMap</div><div>${btn('Report a problem', { kind: 'plain', size: 'sm', full: false, icon: 'flag', go: 'report' })}</div></div>
        </div>
      </div>
    </div>
    <div class="g2-sticky-r">${kitCard(`
      <div class="t3">Add to Friday dinner?</div><div class="sb t-2 mt-1">Picks for ${FRIDAY.crewName} close at ${FRIDAY.picksClose}. Pitch it, or book a table just for you.</div>
      <div class="mt-3">${crewIn('picks', { size: 26, ring: 'var(--card)', names: false })}</div>
      <div class="mt-4">${btn('Pitch to Friday dinner', { go: 'plan-home' })}</div>
      <div class="g2-center mt-1">${btn('Book a table for me', { kind: 'plain', full: false, go: 'booking' })}</div>
      ${hr()}
      <div class="row gap-2 mt-3">${IF('whatsapp-logo', 'g2-wa')}<span class="fn t-2 grow">Books on WhatsApp · replies in about 15 min · no deposit</span></div>
      <div class="minimap mt-3">${mapArt()}<div class="pin on" style="left:50%;top:62%"><div class="pb"><img src="${photoURL('saffron', 22, 22)}" alt="">Saffron Yard</div></div></div>
      <div class="fn mu mt-2">Woodvale Grove, Westlands · 9 min drive</div>`, { raised: true })}</div>
  </div>
  ${webFoot()}
</div>`);

desk('web-place-error', { name: "Web place at 1440: error (couldn't load)", url: 'plansy.app/nairobi/saffron-yard', audit: [8] }, () => `${webNav('explore')}
<div class="dwrap" style="padding-top:96px;padding-bottom:48px">
  ${errorState({ title: "This page didn't load", body: "Saffron Yard is still there. Our side had a hiccup; it's usually back in a few seconds." })}
  <div class="g2-center">${btn('Back to Today', { kind: 'plain', full: false, go: 'web-home' })}</div>
</div>`);

/* ---------- guest link at 1440 (spec W1): one tap is In and the pick; deadline and "None of these work" ---------- */
const guestOpts = () => OPTS.slice(0, 2).map(([p, n, m], i) => {
  const ins = i === 0 ? FRIDAY.stages.picks.picks.saffron : FRIDAY.stages.picks.picks.lantern;
  return kitCard(`<div class="g2-opt">${ph(p, { w: 80, h: 80, cls: 'r-md', style: 'width:80px;height:80px' })}<div class="grow"><div class="row gap-2"><span class="g2-letter">${String.fromCharCode(65 + i)}</span><span class="hl">${n}</span></div><div class="sb mu mt-1">${m}</div><div class="fn t-2 mt-1">${ins.length} in so far</div></div>${btn("I'm in", { kind: 'tinted', size: 'md', full: false, go: 'web-guest-done' })}</div>`, { pad: 'dense' });
}).join('');
const guestHead = () => `<div class="row between pad" style="padding-top:18px;padding-bottom:18px">${wordmark(26)}<span class="fn mu">No app needed</span></div>`;
desk('web-guest', { name: 'Web guest link at 1440 (one tap)', url: 'plansy.app/p/fri-dinner', audit: [19] }, () => `${guestHead()}
<div class="dcol" style="padding-bottom:48px">
  ${ph('saffronRoom', { w: 680, h: 320, cls: 'r-xl', style: 'height:300px', scrim: 'side', both: true, pos: 'center 30%', inner: `<div class="ov"><div class="row gap-2">${av('Amani', 28)}<span class="sb g2-sub2">Amani's plan</span></div><div class="lt mt-1">Dinner, Friday 8pm</div><div class="bd g2-sub2">Westlands · ${crewCounts('picks')}</div></div>` })}
  <div class="t2 mt-6">Which works for you?</div>
  <div class="bd t-2 mt-1">One tap. You're in, and that's your pick.</div>
  <div class="mt-2">${countdown(`Picks close Fri ${FRIDAY.picksClose}`, `${FRIDAY.timeLeft} left`)}</div>
  <div class="stack-3 mt-4">${guestOpts()}</div>
  <div class="row gap-4 g2-center mt-4">${btn('None of these work for me', { kind: 'plain', full: false, go: 'web-guest-none' })}${btn("I can't make it", { kind: 'plain', full: false, go: 'web-guest-out' })}</div>
  <div class="cp mu center mt-4">Only people who say In are shown by name. Your phone number is never shown to the group.</div>
</div>`);

/* guest done (spec W2): "Get updates on WhatsApp" is the main action; Done is plain. Success: the tick pops once. */
desk('web-guest-done', { name: "Web guest link at 1440: you're in", url: 'plansy.app/p/fri-dinner', audit: [19] }, () => `${guestHead()}
<div class="dcol" style="padding-top:40px;padding-bottom:48px">
  <div class="stack-2" style="align-items:center;text-align:center"><span class="g2-done-disc">${IB('check')}</span><div class="dsp mt-2">You're in.</div><div class="bd t-2">Your pick is saved. Amani will see it.</div></div>
  <div class="mt-8">${field({ label: 'Your name (optional)', placeholder: 'So the crew knows it is you', helper: 'Shown to the 5 people in this plan only.' })}</div>
  <div class="mt-6">${btn('Get updates on WhatsApp', { icon: 'whatsapp-logo', go: 'whatsapp' })}</div>
  <div class="cp mu center mt-2">The winner at 6pm, the booking, and a reminder on the day. Nothing else. Stop any time.</div>
  <div class="g2-center mt-3">${btn('Done', { kind: 'plain', full: false, go: 'web-guest' })}</div>
</div>`);

/* guest after the deadline: the link still works and says what happened. A count, no names, until the guest joins (spec W1, W3). */
desk('web-guest-closed', { name: 'Web guest link at 1440: picks closed', url: 'plansy.app/p/fri-dinner', audit: [19] }, () => `${guestHead()}
<div class="dcol" style="padding-bottom:48px">
  ${ph('saffron', { w: 680, h: 320, cls: 'r-xl', style: 'height:260px', scrim: 'side', both: true, pos: 'center 30%', inner: `<div class="ov"><div class="sb g2-sub2">Picks closed at 6pm</div><div class="lt mt-1">It's Saffron Yard</div><div class="bd g2-sub2">Friday 8:00pm · Woodvale Grove, Westlands</div></div>` })}
  <div class="mt-6 row gap-3">${av('Amani', 32)}<div class="fn"><b class="semi">${FRIDAY.stages.itsOn.in.length} in</b> · Amani's plan</div></div>
  <div class="mt-6">${callout({ icon: 'info', title: 'You missed the vote, not the dinner', body: 'Ask Amani to add you. The table is for 5, so Tilly will check if the venue can fit one more.' })}</div>
  <div class="mt-6">${btn('Ask Amani to add me', { icon: 'whatsapp-logo', go: 'whatsapp' })}</div>
  <div class="g2-center mt-2">${btn("I can't make it", { kind: 'plain', full: false, go: 'web-guest-out' })}</div>
</div>`);

/* guest said no (spec W1): says so plainly, keeps the door open, offers the same WhatsApp updates */
desk('web-guest-out', { name: "Web guest link at 1440: you're out", url: 'plansy.app/p/fri-dinner', audit: [19] }, () => `${guestHead()}
<div class="dcol" style="padding-top:40px;padding-bottom:48px">
  <div class="stack-2" style="align-items:center;text-align:center"><span class="g2-done-disc off">${IB('x')}</span><div class="dsp mt-2">You're out.</div><div class="bd t-2">Amani will see you can't make it. No one else sees your answer by name.</div></div>
  <div class="mt-8">${btn('Get updates on WhatsApp', { icon: 'whatsapp-logo', go: 'whatsapp' })}</div>
  <div class="cp mu center mt-2">Only the final plan, so you know where everyone ended up. Stop any time.</div>
  <div class="g2-center mt-3">${btn('Change my answer', { kind: 'plain', full: false, go: 'web-guest' })}</div>
</div>`);

/* guest says none of the options work: suggest a place, or ask the organiser */
desk('web-guest-none', { name: 'Web guest link at 1440: none of these work', url: 'plansy.app/p/fri-dinner', audit: [19] }, () => `${guestHead()}
<div class="dcol" style="padding-top:40px;padding-bottom:48px">
  <div class="t2">Not these two? Tell Amani.</div>
  <div class="bd t-2 mt-1">Suggest a place, or say what you would rather do. It goes to Amani, not the whole group.</div>
  <div class="mt-6">${field({ label: 'Your suggestion', placeholder: 'A place, or what you fancy', helper: 'Amani decides whether to add it.' })}</div>
  <div class="mt-6">${btn('Send to Amani', { go: 'whatsapp' })}</div>
  <div class="g2-center mt-3">${btn('Back to the two options', { kind: 'plain', full: false, go: 'web-guest' })}</div>
</div>`);

/* ---------- 390: phone browser ---------- */
const mwebTop = (signedIn = true) => `<div class="g2-mweb-top">${wordmark(22)}<span class="grow"></span>${gb('magnifying-glass', 'ask')}${signedIn ? meBtn() : btn('Get the app', { kind: 'tinted', size: 'sm', full: false, go: 'welcome' })}</div>`;
const safari = url => `<div class="safari"><div class="url">${I('lock-simple')}${url}</div></div>${hbar()}`;
screen('web-home-390', { group: 'web', name: 'Web home at 390', audit: [1, 20] }, () => `
${sbar()}${mwebTop()}
<div class="main">
  ${underNav()}
  <div class="pad"><div class="t1">${homeTitle()}</div><div class="sb t-2 row gap-1">${I('navigation-arrow')}<b class="strong">Westlands</b>${I('caret-down')}<span class="mu">· Fri 5 Dec</span></div></div>
  <div class="pad mt-4" data-go="plan-home">${ph('saffron', { w: 361, h: 400, cls: 'r-xl', style: 'height:380px', scrim: 'strong', pos: 'center 25%', inner: `<div class="ov">${webPlanCopy(false)}<div class="mt-4">${btn('Pick your spot', { go: 'plan-home' })}</div></div>` })}</div>
  ${shelfHead('Trending in Nairobi', 'See all', 'explore')}
  <div class="hs">${TRENDING.slice(0, 3).map(c => pcard({ ...c, w: 164 })).join('')}</div>
  ${shelfHead('This weekend', 'See all', 'weekend')}
  <div class="hs">${WEEKEND.map(c => pcard({ ...c, w: 164 })).join('')}</div>
  <div class="g2-under-nav"></div>
</div>
${safari('plansy.app')}`);

/* public place page at 390, signed out: the main action is "Plan this with friends" */
screen('web-place-390', { group: 'web', name: 'Web place page at 390 (signed out)', cls: 'plain', audit: [8] }, () => `
${sbar()}${mwebTop(false)}
<div class="main">
  ${underNav()}
  ${ph('saffron', { w: 393, h: 260, cls: '', style: 'height:230px', inner: '<div class="ov"><div class="dots"><span class="on"></span><span></span><span></span><span></span></div></div>' })}
  <div class="pad mt-4">
    <div class="t1">Saffron Yard ${seal()}</div>
    <div class="sb t-2 mt-1"><span class="ok semi">Open till 11pm</span> · Indian grill · KSh 2,400</div>
    <div class="sb t-2 mt-1">${srcRating('4.8', 'Plansy', '32')} · ${srcRating('4.5', 'Google', '1.2k')}</div>
    <div class="mt-3">${tags([tag('90+ mentions this week', { tone: 'pri', icon: 'trend-up' }), tag('Halal', { icon: 'check-circle' })], 2)}</div>
  </div>
  <div class="pad mt-4">${actionRow([['bookmark-simple', 'Save', 'welcome'], ['export', 'Share'], ['navigation-arrow', 'Directions']])}</div>
  <div class="pad mt-5">${kitCard(`<div class="co">"The lamb chops are unreal. Ask for the window table."</div><div class="fn mu mt-2">${starRow(5, 13)} · a verified Take, booked with Plansy</div>`)}</div>
  <div class="pad mt-5"><div class="t3">Takes <span class="mu">32</span></div><div class="stack-3 mt-2">${webTakes(2)}</div><div class="g2-center mt-2">${btn('See all 32 Takes', { kind: 'plain', full: false, go: 'take' })}</div></div>
  <div class="mt-5">${grp([
    li({ plainIcon: 'clock', title: 'Open now · till 11pm', sub: 'Fri to Sat till 11pm · Sun till 9pm' }),
    li({ plainIcon: 'whatsapp-logo', title: 'Books on WhatsApp', sub: 'Replies in about 15 min · no deposit' }),
    li({ plainIcon: 'map-pin', title: 'Woodvale Grove, Westlands', sub: 'Bolt · Uber · Maps', chev: true }),
  ], { cls: 'ico-rows', head: 'Details' })}</div>
  <div class="pad">${webFoot()}</div>
  <div class="g2-under-nav"></div><div class="g2-under-nav"></div>
</div>
<div class="dock" style="bottom:86px">${btn('Plan this with friends', { icon: 'users-three', go: 'welcome' })}</div>
${safari('plansy.app/nairobi/saffron-yard')}`);
