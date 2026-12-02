/* Plansy prototype v2: Android (Material 3) versions of Today, Place and the Huddle.
   Own platform, not a reskin: top app bar, search bar, navigation bar with a pill indicator,
   Material Symbols Rounded, assist and suggestion chips (no iOS tags), tonal buttons. Night-first in dark,
   like iOS. Type comes from the kit classes; the .droid frame switches them to Roboto Flex. 412 x 892.
   Haptics: Android constants from MOTION-AND-PLAY.md (CONFIRM, CLOCK_TICK, GESTURE_THRESHOLD_ACTIVATE). */
function droid(id, meta, fn) { SCREENS.push({ id, kind: 'droid', group: 'android', ...meta, fn }); }
const asbar = (onPhoto = false) => `<div class="sbar ${onPhoto ? 'on-photo' : ''}"><span>6:42</span><span class="ic">${MS('signal_cellular_alt', true)}${MS('wifi', true)}${MS('battery_full', true)}</span></div>`;
function m3nav(on) {
  const map = { home: 'tonight-android', explore: 'explore', plan: 'plans', activity: 'activity', me: 'me', crews: 'plans' };
  return `<nav class="m3-nav">${ACTIVE_TABS.tabs.map(t => `<div class="it ${on === t.key ? 'on' : ''}" data-go="${map[t.key]}"><span class="ind">${t.avatar ? `<img class="g2-m3-av sm" src="${faceURL('Amani', 24)}" alt="">` : MS(t.ms, on === t.key)}</span>${t.label}</div>`).join('')}</nav>`;
}
/* M3 assist chip (filters, facts) and suggestion chip (Tilly's pick, in the tonal Jacaranda) */
const m3chip = (icon, t, { tone = '', go = '' } = {}) => `<span class="g2-m3-chip ${tone}"${go ? ` data-go="${go}"` : ''}>${icon ? MS(icon, true) : ''}${t}</span>`;
const m3Me = () => `<div class="m3-ib" data-go="me"><img class="g2-m3-av" src="${faceURL('Amani', 32)}" alt="Me"></div>`;

/* the live plan card: 3+ lines on a photo, so the strong scrim, and the subject lifted away from the text */
const m3PlanCopy = () => `
    <div class="fn g2-sub2">${FRIDAY.crewName} · ${FRIDAY.dayShort} ${FRIDAY.time}</div>
    <div class="t1">${FRIDAY.title}</div>
    <div class="sb g2-sub2">${FRIDAY.placeName} leads 3 to 1</div>
    <div class="row gap-3 mt-3">${avStack(FRIDAY.stages.picks.in, 28, { ring: 'transparent' })}<span class="sb semi">${crewCounts('picks')} · closes ${FRIDAY.picksClose}</span></div>
    <button class="m3-btn mt-4" style="width:100%" data-go="plan-home">Pick your spot</button>`;
const m3Shelf = () => `${shelfHead('Tonight near you', 'See all', 'explore')}
  <div class="hs">${[
    { p: 'sundowner', name: 'Afro House Sundowner', meta: 'Live now · Lantern House', sub: '<div class="fn t-2">KSh 1,500 · 18+</div>' },
    { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Mercato Verde · 7:30pm', sub: '<div class="fn t-2">Free entry</div>' },
    { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · Kilimani', sub: `<div class="fn t-2">${srcRating('4.7', 'Plansy')}</div>` },
  ].map(c => pcard({ ...c, w: 164, go: 'place-android' })).join('')}</div>`;

/* light: M3 large top app bar over the content. dark: night-first, the plan is a full-bleed poster and the bars recede.
   Pull to refresh: GESTURE_THRESHOLD_ACTIVATE at the threshold. Tab change: CLOCK_TICK. */
droid('tonight-android', { name: 'Android: Today (home)', audit: [1, 3] }, theme => {
  if (theme === 'dark') return `
${asbar(true)}
<div class="m3-top"><span class="grow"></span>${m3Me()}</div>
<div class="main">
  ${ph('saffron', { w: 412, h: 640, cls: '', style: 'height:620px', scrim: 'strong', top: true, pos: 'center 25%', inner: `
    <div class="g2-m3-poster-top"><div class="lt">${homeTitle()}</div><div class="sb g2-sub2 row gap-1">${MS('near_me')}Westlands${MS('arrow_drop_down')}</div>
      <div class="m3-search g2-m3-search-photo mt-4" data-go="ask">${MS('search')}<span class="grow">Ask Plansy</span>${MS('mic')}</div></div>
    <div class="ov" data-go="plan-home">${m3PlanCopy()}</div>` })}
  <div class="mt-6">${m3Shelf()}</div>
</div>
${m3nav('home')}`;
  return `
${asbar()}
<div class="m3-top"><span class="grow"></span>${m3Me()}</div>
<div class="main">
  <div class="m3-large">${homeTitle()}</div>
  <div class="g2-m3-loc sb t-2">${MS('near_me')}Westlands${MS('arrow_drop_down')}</div>
  <div class="pad mt-4"><div class="m3-search" data-go="ask">${MS('search')}<span class="grow">Ask Plansy</span>${MS('mic')}</div></div>
  <div class="pad mt-5" data-go="plan-home">${ph('saffron', { w: 380, h: 400, cls: 'r-xl', style: 'height:392px', scrim: 'strong', pos: 'center 25%', inner: `<div class="ov">${m3PlanCopy()}</div>` })}</div>
  <div class="mt-2">${m3Shelf()}</div>
</div>
${m3nav('home')}`;
});

/* loading: skeleton after 300ms; content fades in with a 40ms stagger. No haptics. */
droid('tonight-android-loading', { name: 'Android: Today, loading', audit: [1] }, () => `
${asbar()}
<div class="m3-top"><span class="grow"></span>${m3Me()}</div>
<div class="main">
  <div class="m3-large">${homeTitle()}</div>
  <div class="g2-m3-loc sb t-2">${MS('near_me')}Westlands${MS('arrow_drop_down')}</div>
  <div class="pad mt-4"><div class="m3-search">${MS('search')}<span class="grow">Ask Plansy</span>${MS('mic')}</div></div>
  <div class="pad mt-5"><span class="skel ph g2-skel-hero" style="height:392px"></span></div>
  ${shelfHead('Tonight near you', '')}
  ${skeleton('shelf', { n: 3, w: 164 })}
</div>
${m3nav('home')}`);

/* Place: the same cut as iOS. Name and seal, one meta line, one ratings line, three tonal actions,
   facts in Details. Save: CLOCK_TICK and a snackbar with Undo. */
droid('place-android', { name: 'Android: Place page', audit: [8] }, () => {
  const row = (ic, t, sub, go = '') => `<div class="g2-m3-row"${go ? ` data-go="${go}"` : ''}>${MS(ic)}<div class="grow"><div class="bd">${t}</div><div class="fn mu">${sub}</div></div>${go ? MS('chevron_right', false, 'mu') : ''}</div>`;
  return `
${asbar(true).replace('sbar on-photo', 'sbar on-photo g2-sb-ph')}
<div class="m3-top"><div class="g2-m3-barbg"></div><div class="m3-ib on-photo g2-m3-ib" data-go="tonight-android">${MS('arrow_back')}</div><span class="grow t2 g2-m3-ttl">Saffron Yard</span><div class="m3-ib on-photo g2-m3-ib">${MS('more_vert')}</div></div>
<div class="main">
  ${ph('saffron', { w: 560, h: 300, cls: '', style: 'height:280px', top: true, pos: 'left 90%', inner: '<div class="scrim top"></div><div class="g2-m3-dotpill"><div class="dots"><span class="on"></span><span></span><span></span><span></span><span></span></div></div>' })}
  <div class="pad mt-4">
    <div class="row gap-2"><span class="t1">Saffron Yard</span>${MS('verified', true, 'pt')}</div>
    <div class="sb t-2 mt-1"><span class="ok semi">Open till 11pm</span> · Indian grill · Westlands · KSh 2,400</div>
    <div class="sb t-2 mt-1 row gap-1">${MS('star', true)}<b class="strong tnum">4.8</b> Plansy · <b class="strong tnum">4.5</b> Google</div>
    <div class="row gap-2 mt-3">${m3chip('trending_up', '90+ mentions this week', { go: 'buzz' })}${m3chip('check_circle', 'Halal')}</div>
  </div>
  <div class="g2-m3-acts">${[['bookmark', 'Save'], ['share', 'Share'], ['directions', 'Directions']].map(([ic, t]) => `<div class="g2-m3-act"><span class="c">${MS(ic)}</span>${t}</div>`).join('')}</div>
  <div class="m3-tabs mt-4"><span class="on">Overview</span><span>Menu</span><span>Takes</span><span>Events</span></div>
  <div class="pad row gap-3 mt-4">${avStack(['Wanjiru', 'Brian', 'Kamau'], 32, { ring: 'var(--bg)' })}<span class="sb t-2 grow"><b class="strong">Wanjiru, Brian</b> and 2 friends went</span></div>
  <div class="pad mt-3">${kitCard(`<div class="co">"The lamb chops are unreal. Ask for the window table."</div><div class="fn mu mt-2">Wanjiru · ${starRow(5, 13)} · Booked with Plansy</div>`)}</div>
  <div class="g2-m3-head">Details</div>
  ${row('schedule', 'Open now · till 11pm', 'Fri to Sat 12 to 11pm · Sun 12 to 9pm', 'place')}
  ${row('chat', 'Books on WhatsApp', 'Usually replies in 15 min · no deposit')}
  ${row('no_food', '18 nut-free dishes', '6 contain peanuts · from the venue, 24 Nov', 'menu')}
  ${row('shield', 'Night Safe', 'Door security · lit parking · staff code')}
  ${row('accessible', 'Step-free entrance', 'Accessible toilet · parking for 20 cars')}
  ${row('flag', 'Report a problem', 'Closed, moved, wrong hours or price', 'report')}
  <div class="pad cp mu mt-2">Facts from the venue (claimed 12 Oct), Overture Maps and OpenStreetMap.</div>
  <div class="g2-under-nav"></div><div class="g2-under-nav"></div>
</div>
<div class="g2-m3-dock"><button class="m3-btn tonal" style="flex:none" data-go="booking">Book</button><button class="m3-btn" data-go="plan-home">Pitch to Friday dinner</button></div>`;
});

/* Full Huddle: In by name, Maybe and Pass as counts. Swipe past the threshold: GESTURE_THRESHOLD_ACTIVATE,
   then the stamp (motion 3). Tilly's pick is an M3 suggestion chip in the tonal Jacaranda. */
droid('huddle-android', { name: 'Android: Full Huddle (More options)', audit: [7] }, () => {
  const h = FRIDAY.stages.huddle;
  return `
<div class="ambient"><img src="${photoURL('lantern', 200, 300)}" alt=""></div>
${asbar()}
<div class="m3-top layer"><div class="m3-ib" data-go="tonight-android">${MS('arrow_back')}</div><div class="grow t2">Full Huddle</div><div class="m3-ib" data-go="vote-list">${MS('view_list')}</div></div>
<div class="main layer">
  <div class="g2-under-nav"></div><div class="g2-under-nav"></div>
  <div class="row gap-3 g2-center">${avStack(['Amani', 'Wanjiru', 'Kamau', 'Achieng'], 24, { ring: 'var(--bg)' })}<span class="sb t-2 tnum">${h.voted} of ${h.of} voted · closes ${FRIDAY.picksClose}</span></div>
  <div class="pad mt-4">${ph('lantern', { w: 380, h: 470, cls: 'r-xl', style: 'height:460px', scrim: 'strong', inner: `<div class="tl">${m3chip('auto_awesome', "Tilly's pick", { tone: 'tilly' })}</div><div class="ov"><div class="t1">Lantern House</div><div class="sb g2-sub2">Rooftop grill · Westlands · KSh 1,800</div><div class="sb mt-2">Halal grill fits everyone · 9 to 22 min for all</div><div class="fn mt-3 g2-sub2">Vote to see where the crew stands.</div></div>` })}</div>
  <div class="dots ink mt-4"><span></span><span class="on"></span><span></span></div>
  <div class="pad m3-vote mt-4"><div>${MS('close')}Pass</div><div class="maybe">${MS('help')}Maybe</div><div class="in" data-go="its-on">${MS('check', true)}In</div></div>
  <div class="sb mu center mt-3">Swipe right for In, left for Pass, up for Maybe.</div>
  <div class="g2-center"><button class="m3-btn text" data-go="re-plan">Can't make it?</button></div>
</div>`;
});
