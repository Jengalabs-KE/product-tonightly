/* Plansy prototype v2: the night and after, parties and the rest: plan card, running late, home safe, Take by voice,
   parties, submit an event, report, privacy, notifications, WhatsApp.
   Group 'night'. iOS 26 frames. Built from the kit (kit.js, KIT.md); local one-offs carry the n- prefix.
   Content is made up: people, venues, codes and numbers. The night follows FRIDAY in kit.js.
   Haptics (MOTION-AND-PLAY.md): "Tell them" and "I'm home safe" fire .success; RSVP tiles and tags fire selectionChanged;
   the star input fires impact(.light) per half star; live ETAs, counts and skeletons never buzz. */

const NF = FRIDAY;
/* the screen behind a sheet, with the time of the moment (sheetBehind in screens-ios.js has no time) */
const nBehind = (p = 'saffron', t = '7:48') => `<div class="behind n-behind" style="border-radius:44px">${ph(p, { w: 393, h: 852, cls: 'n-fill' })}</div>${sbar(true, t)}`;
/* nav with the title always shown that still turns to glass on scroll.
   KIT REQUEST: nav({titleAlways:true}); the kit's collapses:false never gets a background, so content shows under the title. */
const nNav = o => nav({ ...o, collapses: true }).replace('<span class="ttl ">', '<span class="ttl show">');
/* photo hero: a tag, a title and one meta line, over a strong scrim */
const nHero = (p, { tagHtml = '', title = '', meta = '', h = 248, pre = '' } = {}) =>
  ph(p, { w: 393, h: 300, cls: 'n-hero', style: `height:${h}px`, top: true, scrim: 'strong', inner: `${pre}<div class="ov">${tagHtml ? `<div class="mb-2">${tagHtml}</div>` : ''}<div class="t1">${title}</div>${meta ? `<div class="sb n-op2 mt-1">${meta}</div>` : ''}</div>` });
/* crew member with a status badge on the avatar */
const crewLead = (name, icon, bg) => withBadge(av(name, 40), icon, bg);
/* the booking pass strip: three facts, one confirmation line */
const nightPass = () => kitCard(`${stats([[codeText(NF.code), 'Booking code'], [NF.tableNo, 'Table · window'], ['8:15pm', 'Held until']])}${hr()}<div class="fn t-2">${IF('check-circle', 'ok')} Confirmed by ${NF.placeName} on WhatsApp, Wed 6:21pm. No deposit.</div>`, { pad: 'dense', cls: 'n-pass' });

/* ================= 33. Tonight's plan card (the night) ================= */
screen('night', { group: 'night', name: "Tonight's plan (the night)" }, () => `
<div class="ambient"><img src="${photoURL('saffron', 200, 300)}" alt=""></div>
${sbar(true, '7:48')}${nav({ back: 'plans', title: NF.title, onPhoto: true, right: gb('export', 'plan-share', { onPhoto: true }) })}
<div class="main no-tabs">
  ${nHero('saffron', { tagHtml: tag('Tonight', { glass: true, icon: 'moon-stars' }), title: `${NF.placeName}, ${NF.time}`, meta: 'Mpaka Rd, Westlands · table for 5 · 9 min by car' })}
  <div class="pad mt-3">${nightPass()}</div>
  ${grp([
    li({ lead: crewLead('Wanjiru', 'check', 'var(--success)'), title: 'Wanjiru', sub: 'At the table since 7:41pm', right: tag('Arrived', { tone: 'ok', icon: 'check' }) }),
    li({ lead: crewLead('Kamau', 'car-profile', 'var(--primary-fill)'), title: 'Kamau', sub: 'Waiyaki Way · slow traffic', value2: ['12 min', 'On the way'] }),
    li({ lead: crewLead('Brian', 'clock', 'var(--warning)'), title: 'Brian', sub: 'Tilly told the venue at 7:30pm', right: tag('20 min late', { tone: 'wn', icon: 'clock' }) }),
    li({ lead: av('Amani', 40), title: 'You', sub: 'Leave by 7:51pm to make 8:00pm', value2: ['9 min', 'By car'] }),
    li({ lead: av('Achieng', 40), title: 'Achieng', sub: 'Said "on my way" at 7:40pm · not sharing location', value2: ['—', 'No ETA'] }),
  ], { head: "Who's on the way · live", cls: 'av-rows', foot: 'Live location is for this plan only. It stops at 2am, or when each of you is home.' })}
  ${grp([
    li({ plainIcon: 'letter-circle-p', title: 'Parking', sub: 'Basement, KSh 200 · valet after 7pm' }),
    li({ plainIcon: 'door-open', title: 'Way in', sub: 'Mpaka Rd entrance, 1st floor, lift beside the pharmacy' }),
    li({ plainIcon: 'phone', title: `Call ${NF.placeName}`, sub: 'Verified number · usually answers', chev: true }),
  ], { head: 'Getting there', cls: 'ico-rows', foot: 'Parking and the way in come from Saffron Yard, checked 3 days ago.' })}
  ${grp([
    li({ plainIcon: 'car-profile', title: 'Book a ride home', sub: 'Bolt, Uber or Little, with your home filled in', chev: true }),
    li({ plainIcon: 'house-line', title: 'Home safe check', sub: 'Tilly asks at 11:30pm, then tells the crew', sw: true, go: 'home-safe' }),
  ], { head: 'Later', cls: 'ico-rows', foot: 'Prices and drivers come from each app. Plansy never sees your trip unless you share it.' })}
  ${grp([
    li({ plainIcon: 'receipt', title: 'Square up after', sub: `${NF.bill.payer} scans the bill · split evenly by 5`, chev: true, go: 'square-up' }),
    li({ plainIcon: 'share-network', title: 'Share plan', sub: 'plansy.app/p/fri-dinner · address and time only', chev: true, go: 'plan-share' }),
  ], { head: 'After', cls: 'ico-rows' })}
  <div class="n-end"></div>
</div>
${dock(btnRow(btn('Directions', { icon: 'navigation-arrow' }), btn('Running late', { kind: 'tinted', icon: 'clock', go: 'running-late' })), "Tilly reminds you at 7:35pm if you haven't left.")}${hbar()}`);

/* night, loading: the pass and the live list arrive (skeletons never buzz) */
screen('night-loading', { group: 'night', name: "Tonight's plan · loading" }, () => `
${sbar(false, '7:48')}${nNav({ back: 'plans', title: NF.title })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="n-navspace"></div>
  <div class="pad"><span class="skel ph n-skel-hero"></span></div>
  <div class="pad mt-3">${kitCard(skeleton('text'), { pad: 'dense' })}</div>
  <div class="grp-h">Who's on the way · live</div>${skeleton('row', { n: 4 })}
</div>
${dock(btnRow(btn('Directions', { icon: 'navigation-arrow', disabled: true }), btn('Running late', { kind: 'tinted', icon: 'clock', disabled: true })))}${hbar()}`);

/* night, offline: the saved pass still works; live parts wait for a connection */
screen('night-error', { group: 'night', name: "Tonight's plan · offline" }, () => `
${sbar(true, '7:52')}${nav({ back: 'plans', title: NF.title, onPhoto: true })}
<div class="main no-tabs">
  ${nHero('saffron', { tagHtml: tag('Tonight', { glass: true, icon: 'moon-stars' }), title: `${NF.placeName}, ${NF.time}`, meta: 'Mpaka Rd, Westlands · table for 5' })}
  <div class="mt-3">${offlineBar("You're offline. Your booking is saved on this phone.")}</div>
  <div class="pad mt-3">${nightPass()}</div>
  <div class="grp-h">Who's on the way · live</div><div class="pad">${callout({ icon: 'wifi-slash', body: "Live locations come back when you're online. Your crew still sees your last update, from 7:31pm." })}</div>
  ${grp([
    li({ plainIcon: 'door-open', title: 'Way in', sub: 'Mpaka Rd entrance, 1st floor, lift beside the pharmacy' }),
    li({ plainIcon: 'phone', title: `Call ${NF.placeName}`, sub: 'Works without data', chev: true }),
  ], { head: 'Getting there', cls: 'ico-rows' })}
</div>
${dock(btnRow(btn('Directions', { icon: 'navigation-arrow' }), btn('Running late', { kind: 'tinted', icon: 'clock', go: 'running-late' })), 'Running late sends by SMS while you are offline.')}${hbar()}`);

/* night, empty: no plan tonight */
screen('night-empty', { group: 'night', name: "Tonight's plan · nothing tonight" }, () => `
${sbar(false, '7:48')}${nNav({ back: 'plans', title: 'Tonight' })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="n-navspace"></div>
  <div class="pad n-done mt-4">
    <div class="t1">Nothing on tonight. Yet.</div>
    <div class="sb t-2 mt-1">It is 7:48pm. There is still time for a good one.</div>
  </div>
  ${grp([
    li({ img: 'saffron', title: 'Kanzi Rooftop', sub: 'Free table for 4 · 8:30pm · 3 friends free', chev: true, go: 'new-plan' }),
  ], { head: 'Tilly found one', cls: 'img-rows' })}
  <div class="pad mt-4">${btn('Start a plan', { icon: 'plus', go: 'new-plan' })}</div>
  ${grp([
    li({ img: 'lantern', title: 'Your next plan', sub: 'Sat brunch · Lantern House · picks open', chev: true, go: 'plans' }),
  ], { head: 'Coming up', cls: 'img-rows' })}
</div>${hbar()}`);

/* ================= Running late (sheet) ================= */
screen('running-late', { group: 'night', name: 'Running late (Tilly tells the venue and crew)' }, () => `
${nBehind('saffron', '7:49')}
<div class="sheet grouped n-sheet-m">
  ${sheetHead({ title: 'Running late', back: 'night' })}
  <div class="pad mt-2">${tillyLine(`How late? I'll tell ${NF.placeName} and your crew. Your table is held until <b>8:15pm</b>.`)}</div>
  <div class="pad mt-4">${tiles([
    tile({ value: '10', sub: 'min', center: true, badge: false }),
    tile({ value: '20', sub: 'min', center: true, on: true, badge: false }),
    tile({ value: '30', sub: 'min', center: true, badge: false }),
    tile({ icon: 'clock', sub: 'Other', center: true }),
  ], 4)}</div>
  <div class="pad fn mu center mt-2">You arrive about <b class="strong">8:20pm</b>. Brian is about 20 min late too; the others are on their way.</div>
  ${grp([
    li({ img: 'saffron', title: NF.placeName, sub: 'Hold the table till 8:25pm', sw: true }),
    li({ lead: avStack(['Wanjiru', 'Kamau'], 22, { more: 2, ring: 'var(--card-raised)' }), title: 'Your crew', sub: 'In the app, and 2 on WhatsApp', sw: true }),
  ], { head: 'Tilly tells', cls: 'img-rows' })}
  <div class="grp-h">What ${NF.placeName} reads</div>
  <div class="pad">${callout({ icon: 'whatsapp-logo', body: `Hi ${NF.placeName}, this is Tilly from Plansy. Table for 5 at 8:00pm, booking ${codeText(NF.code)}: Amani is running 20 min late. Please hold the table until 8:25pm. Thank you.` })}</div>
  ${dock(btn("Tell them I'm 20 min late", { go: 'night' }), `If ${NF.placeName} can't hold it, Tilly tells you at once.`)}
</div>${hbar()}`);

/* ================= 35. Home safe ================= */
screen('home-safe', { group: 'night', name: 'Home safe check' }, () => `
<div class="ambient n-amb-soft"><img src="${photoURL('bar', 200, 300)}" alt=""></div>
${sbar(false, '11:52')}${nNav({ back: 'night', close: true, right: gb('dots-three') })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="n-navspace"></div>
  <div class="pad">
    <div class="t1">Did you get home?</div>
    <div class="sb t-2 mt-1">Friday dinner ended at 11:20pm. Tap once and your crew knows you're safe.</div>
    <div class="row mt-3 n-safe">${btn('Call 999', { kind: 'danger', size: 'md', icon: 'phone-call', full: false })}${btn('Share my trip', { kind: 'tinted', size: 'md', icon: 'share-network', full: false })}</div>
  </div>
  ${grp([
    li({ lead: crewLead('Wanjiru', 'check', 'var(--success)'), title: 'Wanjiru', sub: 'Home safe · 11:31pm', right: tag('Home', { tone: 'ok', icon: 'check' }) }),
    li({ lead: crewLead('Kamau', 'check', 'var(--success)'), title: 'Kamau', sub: 'Home safe · 11:44pm', right: tag('Home', { tone: 'ok', icon: 'check' }) }),
    li({ lead: crewLead('Brian', 'car-profile', 'var(--primary-fill)'), title: 'Brian', sub: 'Bolt KDK 418Q · shared his trip', value2: ['8 min', 'To go'] }),
    li({ lead: crewLead('Achieng', 'question', 'var(--warning)'), title: 'Achieng', sub: 'No answer yet · asked 11:30pm', right: tag('Ask 12:15am', { tone: 'wn', icon: 'clock' }) }),
  ], { head: 'Your crew · 2 of 4 home', cls: 'av-rows', foot: "If Achieng doesn't answer by 12:15am, Tilly asks once more, then texts her trusted contact. Only the crew sees this." })}
  <div class="n-end"></div>
</div>
${dock(btn("I'm home safe", { icon: 'house-line', go: 'home-safe-done' }) + btn('Not yet, ask me in 30 min', { kind: 'plain' }), 'Your live location stops when you tap.')}${hbar()}`);

/* home safe, done: thanks, and the Take waits for the morning */
screen('home-safe-done', { group: 'night', name: 'Home safe · thanks' }, () => `
<div class="ambient n-amb-soft"><img src="${photoURL('bar', 200, 300)}" alt=""></div>
${sbar(false, '11:53')}${nNav({ back: 'home-safe', close: true })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="n-navspace"></div>
  <div class="pad n-done mt-4">
    ${withBadge(avStack(['Wanjiru', 'Kamau', 'Brian'], 52, { ring: 'var(--bg)' }), 'check', 'var(--success)')}
    <div class="t1 mt-4">The crew knows you're home</div>
    <div class="sb t-2 mt-1">Your live location has stopped. Sleep well, Amani.</div>
  </div>
  ${grp([
    li({ lead: crewLead('Wanjiru', 'check', 'var(--success)'), title: 'Wanjiru', sub: 'Home safe · 11:31pm' }),
    li({ lead: crewLead('Kamau', 'check', 'var(--success)'), title: 'Kamau', sub: 'Home safe · 11:44pm' }),
    li({ lead: crewLead('Brian', 'car-profile', 'var(--primary-fill)'), title: 'Brian', sub: '8 min away · shared his trip' }),
    li({ lead: crewLead('Achieng', 'question', 'var(--warning)'), title: 'Achieng', sub: 'Tilly is still checking on her' }),
  ], { head: 'Your crew', cls: 'av-rows' })}
  ${grp([
    li({ img: 'saffron', title: 'How was Saffron Yard?', sub: 'Tilly asks tomorrow at 11am. Or say it now in 30 seconds.', chev: true, go: 'take-voice' }),
  ], { head: 'Tomorrow', cls: 'img-rows' })}
</div>
${dock(btn('Done', { go: 'tonight' }))}${hbar()}`);

/* ================= 36. Your Take, with the voice draft ================= */
screen('take-voice', { group: 'night', name: 'Your Take with a voice draft (booked with Plansy)' }, () => `
${sbar(false, '10:14')}${nNav({ back: 'activity', close: true, title: 'Your Take', right: btn('Save draft', { kind: 'plain', full: false }) })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="n-navspace"></div>
  ${grp([li({ img: 'saffron', title: NF.placeName, sub: NF.day, right: statusText('Booked with Plansy', { tone: 'ok', icon: 'seal-check' }) })], { cls: 'img-rows', foot: 'Your Take counts more because you booked with Plansy.' })}
  <div class="pad mt-4">${kitCard(`<div class="row between"><span class="hl">Overall</span><span class="sb mu"><b class="hl strong tnum">4</b> · Really good</span></div><div class="mt-3 center">${starInput(4)}</div><div class="cp mu center mt-2">Tap a star, or slide for halves</div>`)}</div>
  <div class="pad mt-3">${kitCard(`
    <div class="row gap-3">${gb('play', '', { fill: true })}<div class="grow"><div class="wave">${[8, 14, 22, 18, 26, 12, 20, 28, 16, 24, 10, 18, 26, 22, 14, 20, 12, 8, 16, 22, 10, 14, 18, 12].map((h, i) => `<span class="${i < 9 ? 'p' : ''}" style="height:${h}px"></span>`).join('')}</div><div class="cp mu mt-1 tnum">0:14 of 0:38 · English and Sheng</div></div></div>
    <div class="co t-2 mt-3 n-trans">"Ile lamb chops ilikuwa fire. Service ilikuwa slow mwanzo, but the live band saved the night. Ask for the window table."</div>
    ${hr()}
    <div class="row between"><span class="fn-em at">${IF('sparkle')} Tilly's draft</span>${btn('Edit', { kind: 'plain', size: 'sm', icon: 'pencil-simple', full: false })}</div>
    <div class="bd mt-1">The lamb chops were unreal. Service was slow at first, but the live band made the night. Ask for the window table.</div>
    <div class="mt-2">${btn('Record again', { kind: 'plain', size: 'sm', icon: 'microphone', full: false })}</div>`)}</div>
  ${grp([`<div class="li"><div class="row n-chipwrap">${[['Lamb chops', 1], ['Live music', 1], ['With friends', 1], ['Slow service', 0], ['Date night', 0]].map(([t, on]) => chip(t, { on: !!on, check: true, size: 'sm' })).join('')}${chip('Add', { add: true, size: 'sm' })}</div></div>`], { head: 'Tags · Tilly picked 3 from your note' })}
  ${grp([['Food', 5], ['Service', 3], ['Vibe', 5], ['Value', 4]].map(([t, n]) => li({ title: t, right: starInput(n, 20) })), { head: 'The details · optional', foot: 'Tilly filled these from your note. Change any.' })}
  ${grp([`<div class="li">${['saffronFood', 'saffronDish', 'saffronRoom'].map(p => ph(p, { w: 72, h: 72, cls: 'r-md n-thumb' })).join('')}<span class="n-add">${I('camera-plus')}</span></div>`], { head: 'Photos · 3' })}
  <div class="pad fn mu mt-4">Audio is deleted when you post. One Take per place every 30 days; you can update it.</div>
  <div class="n-end"></div>
</div>
${dock(btn('Post Take', { go: 'seen' }), 'Posts as Amani K. · seen by everyone')}${hbar()}`);

/* Take by voice, couldn't hear: one clear way on */
screen('take-voice-error', { group: 'night', name: 'Your Take · voice note not clear' }, () => `
${sbar(false, '10:15')}${nNav({ back: 'take-voice', close: true, title: 'Your Take' })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="n-navspace"></div>
  ${grp([li({ img: 'saffron', title: NF.placeName, sub: `${NF.day} · with ${NF.crewName}` })], { cls: 'img-rows' })}
  <div class="n-center">${errorState({ icon: 'microphone-slash', title: "Tilly couldn't hear that", body: 'The band was loud. Try again somewhere quieter, or type your Take.', retry: '' })}</div>
</div>
${dock(btn('Record again', { icon: 'microphone', go: 'take-voice' }) + btn('Type it instead', { kind: 'plain', icon: 'keyboard', go: 'take' }))}${hbar()}`);

/* ================= 37. Host a party ================= */
screen('party-new', { group: 'night', name: 'Host a party' }, () => `
${sbar()}${nNav({ back: 'plans', close: true, title: 'Host a party' })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="n-navspace"></div>
  <div class="pad">${ph('cheers', { w: 393, h: 221, cls: 'r-lg n-cover', top: false, scrim: true, inner: `<div class="tr">${btn('Change cover', { kind: 'tinted on-photo', size: 'sm', icon: 'image', full: false })}</div>` })}</div>
  <div class="pad row mt-3 n-covers"><span class="fn mu grow">Suggested for a birthday</span>${['cheers', 'crew2', 'bar'].map((p, i) => `<span class="${cx('n-cov', i === 0 && 'on')}">${ph(p, { w: 96, h: 96, cls: 'r-md n-cov-ph' })}</span>`).join('')}</div>
  ${grp([`<div class="li"><div class="row n-chipwrap">${[['cake', 'Birthday', 1], ['house-line', 'House party'], ['fork-knife', 'Dinner'], ['graduation-cap', 'Graduation'], ['game-controller', 'Games night']].map(([ic, t, on]) => chip(t, { icon: ic, on: !!on, size: 'sm' })).join('')}</div></div>`], { head: 'Type' })}
  ${grp([
    `<div class="li"><div class="body"><input class="n-name" value="Amani's 30th" placeholder="Name your party" aria-label="Party name"></div></div>`,
    li({ title: 'When', value: 'Sat 13 Dec · 7pm', chev: true }),
    li({ title: 'RSVP by', value: 'Wed 10 Dec', chev: true }),
  ], { head: 'Details' })}
  ${grp([
    li({ title: 'Place', right: seg(['A venue', 'Private'], 1, { size: 'sm', inline: true }) }),
    li({ title: 'House 14, Kileleshwa', sub: 'Guests see it once you accept them', chev: true }),
  ], { head: 'Where' })}
  ${grp([
    li({ title: 'Who can see it', value: 'Invite only', chev: true }),
    li({ title: 'Approve each guest', sw: true }),
    li({ title: 'Plus-ones each', right: stepper(1, { min: 0, max: 3 }) }),
    li({ title: 'Keep it a surprise from', value: 'Nobody', chev: true }),
  ], { head: 'Who can come', foot: 'Invite only: people with the link. A public party goes through our checks first.' })}
  ${grp([
    li({ title: 'Chip-in', sub: 'Cake and drinks · goal 25,000', value: 'KSh 1,000', chev: true }),
    li({ title: 'Questions for guests', sub: 'Food needs (only you see) · a song', value: '2', chev: true }),
  ], { head: 'Options' })}
  <div class="n-end"></div>
</div>
${dock(btn('Create and get the link', { go: 'party-host' }), 'Guests RSVP in their browser. No app needed.')}${hbar()}`);

/* ================= 38. Party page (host) ================= */
const partyTag = () => tag("You're hosting", { glass: true, icon: 'crown-simple' });
screen('party-host', { group: 'night', name: 'Party page (host)' }, () => `
${sbar(true)}${nav({ back: 'plans', title: "Amani's 30th", onPhoto: true, right: gb('pencil-simple', 'party-new', { onPhoto: true }) + gb('export', '', { onPhoto: true }) })}
<div class="main no-tabs">
  ${nHero('cheers', { tagHtml: partyTag(), title: "Amani's 30th", meta: 'Sat 13 Dec · 7pm till late · Kileleshwa (private)' })}
  <div class="pad mt-4">
    <div class="row between"><span class="hl tnum">18 going</span><span class="fn mu tnum">5 maybe · 3 can't · 6 no reply</span></div>
    <div class="mt-2">${tally([18, 5, 3])}</div>
  </div>
  ${grp([
    li({ lead: avStack(['Nia', 'Liam'], 28, { ring: 'var(--card)' }), title: '2 asking to come', sub: "Nia (Wanjiru's plus-one) and Liam", right: btn('Review', { kind: 'tinted', size: 'sm', full: false }) }),
  ], { head: 'Needs you' })}
  <div class="grp-h">Chip-in · closes Fri 12 Dec</div>
  <div class="pad">${kitCard(`
    <div class="row n-base"><span class="t2 tnum">KSh 14,000</span><span class="sb mu">of 25,000</span></div>
    <div class="mt-3">${barProgress(.56, '', { tone: 'ok', size: 'md' })}</div>
    <div class="row between fn mt-2"><span class="t-2 tnum">14 of 25 paid</span><span class="mu">Reminder Wed 10 Dec</span></div>
    ${hr()}
    <div class="row">${av('Dev', 24)}<span class="grow fn t-2 ell">Dev paid KSh 1,000 by M-Pesa</span><span class="fn mu">4:12pm</span></div>`)}</div>
  ${grp([
    li({ plainIcon: 'bowl-food', title: 'Food needs', sub: '3 vegetarian · 1 no pork · 1 nut allergy', value: '5', chev: true }),
    li({ plainIcon: 'music-notes', title: 'Song requests', sub: 'Most asked: Afro house (4)', value: '11', chev: true }),
  ], { head: 'Answers · only you see names', cls: 'ico-rows' })}
  ${grp([
    li({ avatar: 'Wanjiru', title: 'Wanjiru', sub: 'Plus Nia · chipped in KSh 2,000', right: tag('Going', 'ok') }),
    li({ avatar: 'Kamau', title: 'Kamau', sub: 'Chipped in KSh 1,000', right: tag('Going', 'ok') }),
    li({ avatar: 'Dev', title: 'Dev', sub: 'Chipped in KSh 1,000', right: tag('Going', 'ok') }),
    li({ title: 'See all 18 going', chev: true, cls: 'n-more' }),
  ], { head: 'Going', cls: 'av-rows' })}
  ${grp([
    li({ plainIcon: 'question', title: '5 maybe', chev: true }),
    li({ plainIcon: 'x-circle', title: "3 can't go", chev: true }),
    li({ plainIcon: 'hourglass-medium', title: '6 no reply', sub: 'One nudge each, on WhatsApp', right: btn('Nudge', { kind: 'tinted', size: 'sm', full: false }) }),
  ], { head: 'Everyone else', cls: 'ico-rows', foot: '32 invited. Guests only see who is going.' })}
  <div class="n-end"></div>
</div>
${dock(btn('Message guests', { icon: 'chat-circle-text' }) + btn('Copy invite link', { kind: 'plain', icon: 'link' }))}${hbar()}`);

/* party host, just created: no replies yet */
screen('party-host-empty', { group: 'night', name: 'Party page (host) · no replies yet' }, () => `
${sbar(true)}${nav({ back: 'plans', title: "Amani's 30th", onPhoto: true, right: gb('pencil-simple', 'party-new', { onPhoto: true }) })}
<div class="main no-tabs">
  ${nHero('cheers', { tagHtml: partyTag(), title: "Amani's 30th", meta: 'Sat 13 Dec · 7pm till late · Kileleshwa (private)' })}
  ${emptyState({ icon: 'paper-plane-tilt', title: 'No replies yet', body: 'Share the link in your WhatsApp groups. Replies show here as they come in.' })}
  ${grp([
    li({ plainIcon: 'link', title: 'plansy.app/party/amani-30', sub: 'Invite only · RSVP by Wed 10 Dec' }),
    li({ plainIcon: 'gift', title: 'Chip-in', sub: 'KSh 1,000 each · goal 25,000', value: 'KSh 0', chev: true }),
  ], { cls: 'ico-rows' })}
</div>
${dock(btn('Share the invite', { icon: 'export' }))}${hbar()}`);

/* ================= 39. Party invite (guest, web at 390, no app) ================= */
const guestHero = () => nHero('crew2', { h: 256, pre: `<div class="n-wm">${wordmark(22, 'mono-white')}</div>`, tagHtml: `<span class="row">${av('Amani', 24)}<span class="sb n-op2">Amani invites you</span></span>`, title: "Amani's 30th", meta: 'Sat 13 Dec · 7pm till late' });
const nSafari = (url = 'plansy.app/party/amani-30') => `<div class="safari"><div class="url">${I('lock-simple')}${url}</div></div>`;
screen('party-guest', { group: 'night', name: 'Party invite (guest, phone browser, no app)', cls: 'plain' }, () => `
${sbar(true)}<div class="sbar-bg"></div>
<div class="main n-web">
  ${guestHero()}
  <div class="pad stack-3 mt-4">
    <div class="row n-fact">${I('map-pin', 'pt')}<div class="grow"><div class="sb">Kileleshwa, Nairobi</div><div class="fn mu">${I('lock-simple')} Exact address once Amani accepts you</div></div></div>
    <div class="row n-fact">${avStack(['Wanjiru', 'Kamau', 'Dev'], 24, { ring: 'var(--surface)' })}<span class="sb grow">18 going, including Wanjiru and Kamau</span></div>
    <div class="row n-fact">${I('gift', 'pt')}<span class="sb grow">Chip-in KSh 1,000 for cake and drinks <span class="mu">· optional</span></span></div>
  </div>
  <div class="grp-h big">Are you coming?</div>
  <div class="pad">${tiles([tile({ icon: 'check-circle', label: 'Going', on: true, center: true, badge: false }), tile({ icon: 'question', label: 'Maybe', center: true }), tile({ icon: 'x-circle', label: "Can't go", center: true })], 3)}</div>
  <div class="pad stack-4 mt-6">
    ${field({ label: 'Any food needs? Only Amani sees this', value: 'Vegetarian' })}
    ${field({ label: 'One song you want to hear', placeholder: 'Optional' })}
    ${field({ label: 'First name', value: 'Sami' })}
    ${phoneField({ label: 'Phone, for one code', value: '712 345 214', helper: 'We text a code so only invited guests see the address.' })}
  </div>
</div>
<div class="dock on-surface n-web-dock">${btn('Send RSVP', { go: 'party-guest-code' })}<div class="note">No app, no account.</div></div>
${nSafari()}${hbar()}`);

/* guest: one code by SMS */
screen('party-guest-code', { group: 'night', name: 'Party invite (guest) · code', cls: 'plain' }, () => `
${sbar()}<div class="sbar-bg"></div>
<div class="main n-web">
  <div class="sb-space"></div>
  <div class="pad mt-6">
    <div class="row">${av('Amani', 32)}<span class="fn mu">Amani's 30th · Sat 13 Dec</span></div>
    <div class="t1 mt-4">Enter the code</div>
    <div class="sb t-2 mt-1">We sent 6 digits to <b class="strong tnum">+254 712 345 214</b>.</div>
    <div class="mt-6">${otp('4827', 4)}</div>
    <div class="row between mt-4"><span class="fn mu tnum">New code in 0:42</span>${btn('Change number', { kind: 'plain', size: 'sm', full: false, go: 'party-guest' })}</div>
  </div>
</div>
<div class="dock n-web-dock">${btn('Confirm', { go: 'party-guest-done' })}</div>
${nSafari()}${hbar()}`);

/* guest: request sent (the host still approves) */
screen('party-guest-done', { group: 'night', name: 'Party invite (guest) · request sent', cls: 'plain' }, () => `
${sbar(true)}<div class="sbar-bg"></div>
<div class="main n-web">
  ${nHero('crew2', { h: 256, pre: `<div class="n-wm">${wordmark(22, 'mono-white')}</div>`, tagHtml: tag('Request sent', { glass: true, icon: 'paper-plane-tilt' }), title: "Amani's 30th", meta: 'Sat 13 Dec · 7pm till late · Kileleshwa' })}
  <div class="pad mt-4">${kitCard(`<div class="row gap-3">${av('Amani', 40)}<div class="grow"><div class="hl">Amani approves guests</div><div class="fn mu">We text you the exact address once you're accepted, usually the same day.</div></div></div>${hr()}<div class="row between"><span class="fn mu">Your answer</span><span class="sb strong">Going · Sami</span></div>`, { pad: 'dense' })}</div>
  ${grp([
    li({ plainIcon: 'gift', title: 'Chip in KSh 1,000', sub: 'Cake and drinks · M-Pesa, optional', chev: true }),
    li({ plainIcon: 'pencil-simple', title: 'Change your answer', sub: 'Until Wed 10 Dec', chev: true, go: 'party-guest' }),
  ], { cls: 'ico-rows', style: 'margin-top:16px' })}
  <div class="pad fn mu mt-6 center">Plan your own nights with friends. ${btn('Get Plansy', { kind: 'plain', size: 'sm', full: false })}</div>
</div>
${nSafari()}${hbar()}`);

/* guest: the invite has closed */
screen('party-guest-error', { group: 'night', name: 'Party invite (guest) · RSVP closed', cls: 'plain' }, () => `
${sbar(true)}<div class="sbar-bg"></div>
<div class="main n-web">
  ${guestHero()}
  ${errorState({ icon: 'calendar-x', title: 'RSVPs closed on Wed 10 Dec', body: 'Amani stopped taking replies. Ask Amani to let you in, and they can send a new link.', retry: '' })}
</div>
<div class="dock on-surface n-web-dock">${btn('Message Amani on WhatsApp', { icon: 'whatsapp-logo' })}</div>
${nSafari()}${hbar()}`);

/* ================= 46. Forward a poster / submit an event ================= */
const eventSteps = (first = '2:14pm', second = 'Now') => [['Read', first], ['You check', second], ['We check', 'Within 24h'], ['Live', 'On Explore']];
const posterHead = (sub) => `<div class="pad row n-top">${ph('salsa', { w: 92, h: 120, cls: 'r-md n-poster' })}<div class="grow"><div class="sb t-2">${sub}</div><div class="fn mu mt-2">${I('instagram-logo')} Also on the organiser's Instagram</div></div></div>`;
screen('submit-event', { group: 'night', name: 'Forwarded poster: check what we read' }, () => `
${sbar()}${nNav({ back: 'explore', close: true, title: 'Add an event' })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="n-navspace"></div>
  ${posterHead('From the poster you forwarded on WhatsApp at 2:14pm. Fix anything wrong, then send it.')}
  <div class="mt-6">${stepBar(1, { steps: eventSteps() })}</div>
  ${grp([
    li({ title: 'KSh 500, or 400 before 9pm', sub: 'Price · from the small print', right: statusText('Check', { tone: 'wn', icon: 'warning' }), chev: true }),
    li({ title: '18+', sub: 'Age · not on the poster, a guess', right: statusText('Not sure', { tone: 'er', icon: 'question' }), chev: true }),
  ], { head: 'Please check · 2' })}
  ${grp([
    li({ title: 'Salsa Social Night', sub: 'Name', chev: true }),
    li({ title: 'Thu 11 Dec · 8pm – 1am', sub: 'When', chev: true }),
    li({ title: `Mercato Verde, Kilimani ${seal()}`, sub: 'Where · matched to a Plansy place', chev: true }),
    li({ title: 'Salsa Kenya', sub: 'Organiser · from the Instagram handle', chev: true }),
  ], { head: 'Looks right', foot: "Source: your forward plus the organiser's post. Our team checks every new organiser by hand." })}
  ${grp([
    li({ title: "I'm the organiser", sub: 'Lets us show your poster. Otherwise we link to the source.', sw: false }),
  ])}
  <div class="n-end"></div>
</div>
${dock(btn('Send for checking', { go: 'whatsapp' }), "We'll tell you on WhatsApp when it's live, or why not.")}${hbar()}`);

/* submit event, reading the poster */
screen('submit-event-loading', { group: 'night', name: 'Forwarded poster · reading' }, () => `
${sbar()}${nNav({ back: 'explore', close: true, title: 'Add an event' })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="n-navspace"></div>
  ${posterHead(`<span class="row">${spinner(16)}<span>Reading your poster. This takes a few seconds.</span></span>`)}
  <div class="mt-6">${stepBar(0, { steps: eventSteps('Now', 'Next') })}</div>
  <div class="grp-h">What we read</div>${skeleton('row', { n: 5 })}
</div>
${dock(btn('Send for checking', { disabled: true }))}${hbar()}`);

/* submit event, couldn't read it */
screen('submit-event-error', { group: 'night', name: 'Forwarded poster · could not read' }, () => `
${sbar()}${nNav({ back: 'explore', close: true, title: 'Add an event' })}
<div class="main no-tabs">
  <div class="sb-space"></div><div class="n-navspace"></div>
  ${posterHead('The poster you forwarded on WhatsApp at 2:14pm.')}
  <div class="n-center">${errorState({ icon: 'image-broken', title: "We couldn't read this poster", body: 'The photo is too blurry to read the date and place. Forward a sharper one on WhatsApp, or type the details.', retry: '' })}</div>
</div>
${dock(btn('Choose another photo', { icon: 'image', go: 'submit-event' }) + btn('Type it in', { kind: 'plain', icon: 'keyboard' }))}${hbar()}`);

/* ================= 47. Report (opened from a place; Takes and people open it from their own page) ================= */
const reportSheet = (inner, dk) => `${nBehind('saffron', '6:42')}<div class="sheet grouped n-sheet-l">${inner}${dk}</div>${hbar()}`;
const placeSubject = () => grp([li({ img: 'saffron', title: `${NF.placeName} ${seal()}`, sub: 'Westlands · listing from the venue' })], { cls: 'img-rows', style: 'margin-top:8px' });
screen('report', { group: 'night', name: 'Report a problem with a place' }, () => reportSheet(`
  ${sheetHead({ title: 'Report a problem', back: 'place' })}
  <div class="n-sheet-scroll">
  ${placeSubject()}
  ${grp([
    li({ icon: 'shield-warning', iconBg: 'var(--error)', title: 'Safety concern', sub: 'Our safety team looks within 2 hours', chev: true, go: 'report-safety' }),
  ], { head: 'Is someone at risk?' })}
  ${grp([['Closed for good'], ['Moved somewhere else'], ['Wrong hours', 1], ['Wrong prices'], ['Something else']].map(([t, on]) => li({ title: t, check: !!on })), { head: "What's wrong with the listing?" })}
  ${grp([
    li({ title: 'Fridays', sub: 'Listed: closes 11pm', value: '12pm – 1am', chev: true }),
    li({ plainIcon: 'camera-plus', title: 'Add a photo of the sign', sub: 'Optional · helps us fix it faster' }),
  ], { head: 'What are the right hours?', cls: 'ico-rows' })}
  <div class="n-end"></div>
  </div>`, dock(btn('Send report', { go: 'report-sent' }), 'We reply in Activity. Most fixes take under 48 hours.')));

/* report: safety first, 999 before anything else. No reason is ticked until the reporter picks one. */
const safetyForm = (picked) => reportSheet(`
  ${sheetHead({ title: 'Safety concern', left: 'back', back: 'report' })}
  <div class="n-sheet-scroll">
  <div class="pad mt-2">${callout({ icon: 'phone-call', tone: 'er', title: 'In danger now? Call 999', body: 'Kenya police, fire and ambulance. Free from any phone.', action: btn('Call 999', { kind: 'danger', size: 'sm', icon: 'phone', full: false }) })}</div>
  ${grp(['Someone made me feel unsafe', 'Unsafe building or exit', 'Drink spiking', 'Something else'].map((t) => li({ title: t, check: t === picked, go: 'report-safety-picked' })), { head: 'What happened at Saffron Yard?' })}
  <div class="pad mt-6">${field({ label: 'Tell us more · optional', placeholder: 'What happened, and when', multiline: true })}</div>
  <div class="grp-f">Only our safety team reads this. We never tell the venue who reported.</div>
  <div class="n-end"></div>
  </div>`, dock(btn('Send to our safety team', picked ? { go: 'report-safety-sent' } : { disabled: true }), picked ? 'A person reads it within 2 hours, day or night.' : 'Pick what happened to send. A person reads it within 2 hours.'));
screen('report-safety', { group: 'night', name: 'Report a problem · safety concern' }, () => safetyForm(null));
screen('report-safety-picked', { group: 'night', name: 'Report a problem · safety, reason picked' }, () => safetyForm('Someone made me feel unsafe'));

/* report: sent (a listing fix) */
const reportEnd = (o) => reportSheet(`
  ${sheetHead({ title: '', back: 'place' })}
  <div class="pad n-done mt-2">
    <div class="t1 ok n-tick">${IF('check-circle')}</div>
    <div class="t1 mt-3">Thanks. We have it.</div>
    <div class="sb t-2 mt-1">${o.line}</div>
  </div>
  ${placeSubject()}
  ${grp([
    li({ plainIcon: o.icon, title: o.what, sub: o.sub, value: o.value }),
    li({ plainIcon: 'bell-simple', title: `Report ${o.id}`, sub: 'Sent 6:42pm', value: 'Open', chev: true, go: 'activity' }),
  ], { cls: 'ico-rows', head: 'What you reported' })}
  ${o.foot ? `<div class="grp-f">${o.foot}</div>` : ''}`, dock(btn('Done', { go: 'place' }), o.dockNote));
screen('report-sent', { group: 'night', name: 'Report a problem · sent' }, () => reportEnd({ line: 'We reply in Activity. Most listing fixes take up to 48 hours.', icon: 'clock', what: 'Wrong hours', sub: 'Fridays · listed closes 11pm', value: '12pm – 1am', id: '#R-2207' }));
/* report: safety sent (its own end: 2 hours, 999 again, the venue is never told) */
screen('report-safety-sent', { group: 'night', name: 'Report a problem · safety sent' }, () => reportEnd({ line: 'A person on our safety team reads it within 2 hours, day or night.', icon: 'shield-warning', what: 'Someone made me feel unsafe', sub: 'At Saffron Yard', value: '', id: '#R-2208', foot: 'We never tell the venue who reported.', dockNote: 'In danger now? Call 999. Free from any phone.' }));

/* ================= 45. Privacy ================= */
screen('privacy', { group: 'night', name: 'Privacy and your data' }, () => `
${sbar()}${nav({ back: 'settings', title: 'Privacy' })}
<div class="main no-tabs">
  <div class="sb-space"></div>
  ${largeTitle('Privacy')}
  ${grp([
    li({ plainIcon: 'pencil-simple-line', title: 'Your Takes', sub: 'With your name and photo', value: 'Everyone', chev: true }),
    li({ plainIcon: 'map-pin', title: 'Your visits', sub: 'Places you went, not when', value: 'Friends', chev: true }),
    li({ plainIcon: 'users-three', title: 'Your plans', sub: 'Who picked what, in small plans', value: 'The crew', chev: true }),
  ], { head: 'Who sees what', cls: 'ico-rows', foot: 'Budgets, allergies and private answers are never shown to anyone.' })}
  ${grp([
    li({ plainIcon: 'navigation-arrow', title: 'While using the app', sub: 'On since 28 Nov', sw: true }),
    li({ plainIcon: 'broadcast', title: 'Live on plan nights', sub: 'Asked each night · last on 5 Dec', sw: true }),
  ], { head: 'Location', cls: 'ico-rows', foot: 'Live location is for your crew only, and stops at 2am or when you are home.' })}
  ${grp([
    li({ plainIcon: 'chat-circle-text', title: 'Chats with Tilly', sub: 'On since 1 Dec · reply STOP to end', sw: true }),
    li({ plainIcon: 'bell-simple', title: 'Plan reminders', sub: 'On since 1 Dec', sw: true }),
  ], { head: 'WhatsApp', cls: 'ico-rows' })}
  ${grp([
    li({ plainIcon: 'address-book', title: 'Contacts', sub: 'Off · you said no on 28 Nov', sw: false }),
    li({ plainIcon: 'microphone', title: 'Microphone', sub: 'On since 6 Dec · audio deleted on post', sw: true }),
  ], { head: 'On this phone', cls: 'ico-rows' })}
  ${grp([
    li({ plainIcon: 'sparkle', title: 'Ideas from my activity', sub: 'On since 28 Nov', sw: true }),
    li({ plainIcon: 'megaphone-simple', title: 'News and offers', sub: 'Off · never said yes', sw: false }),
    li({ plainIcon: 'file-text', title: 'The words you agreed to', sub: 'Every yes and no, with the date', chev: true }),
  ], { head: 'Personalisation', cls: 'ico-rows', foot: 'Turning one off stops it now.' })}
  ${grp([
    li({ plainIcon: 'download-simple', title: 'Download my data', sub: 'A copy within 48 hours', chev: true }),
    li({ plainIcon: 'pencil-simple', title: 'Correct my data', sub: 'Name, phone, birthday', chev: true }),
    li({ plainIcon: 'trash', title: 'Delete my account', sub: 'All gone within 14 days', danger: true, chev: true }),
  ], { head: 'Your data', cls: 'ico-rows', foot: 'Kenya Data Protection Act 2019. Questions: privacy@plansy.app. You can also complain to the ODPC.' })}
  <div class="n-end"></div>
</div>${hbar()}`);

/* ================= Notification settings ================= */
screen('notif-settings', { group: 'night', name: 'Notification settings (caps and quiet hours)' }, () => `
${sbar()}${nav({ back: 'settings', title: 'Notifications' })}
<div class="main no-tabs">
  <div class="sb-space"></div>
  ${largeTitle('Notifications')}
  ${grp([
    li({ title: 'Plan updates', sub: 'Up to 3 a day · no limit on the night', sw: true }),
    li({ title: 'Bookings', sub: 'Confirmed, changed or cancelled', sw: true }),
    li({ title: 'Home safe check', sub: 'Plan nights only', sw: true }),
  ], { head: 'Your plans' })}
  ${grp([
    li({ title: 'Invites', sub: 'Plans and parties you are asked to', sw: true }),
    li({ title: "Friends' Takes and visits", sub: 'One summary a day, 7pm · in the app only, never a push', sw: true }),
  ], { head: 'Friends' })}
  <div class="grp-h">Ideas and alerts</div>
  <div class="pad">${kitCard(`<div class="row between"><span class="hl">This week</span><span class="hl tnum">2 of 5</span></div><div class="mt-3">${barSeg(2, 5, { size: 'md' })}</div><div class="fn mu mt-2">Up to 1 a day and 5 a week, never more. Plan updates don't count. Next idea: today around 5pm.</div>`, { pad: 'dense' })}</div>
  ${grp([
    li({ title: 'Ideas for tonight', sw: true }),
    li({ title: 'New places near you', sw: false }),
    li({ title: 'Events you might like', sw: true }),
    li({ title: 'Deals and offers', sub: `Needs your yes to news and offers. <span class="pt">Turn on in Privacy</span>`, right: toggle(false, { disabled: true }), go: 'privacy', cls: 'n-dim' }),
  ], { style: 'margin-top:8px', foot: 'All four share the 5 a week. Deals: at most 2 of them.' })}
  ${grp([
    li({ title: 'Quiet hours', sw: true }),
    li({ title: 'From', value: '11pm', chev: true }),
    li({ title: 'To', value: '8am', chev: true }),
  ], { head: 'Quiet time', foot: 'Nothing sounds in quiet hours. On a plan night, the home safe check still comes.' })}
  ${grp([
    li({ title: 'In the app', sw: true }),
    li({ title: 'WhatsApp, for plans and bookings', sub: 'To your number ending 391 · since 1 Dec', sw: true }),
  ], { head: 'Where they arrive', foot: 'Reply STOP on WhatsApp to end messages there at any time.' })}
  <div class="n-end"></div>
</div>${hbar()}`);

/* ================= F-12. Tilly on WhatsApp (1:1 chat with the Plansy number) ================= */
screen('whatsapp', { group: 'night', name: 'Tilly on WhatsApp (1:1 chat)', cls: 'plain' }, () => `
<div class="wa"><div class="wa-bg"></div>
${sbar(false, '6:12')}
<div class="wa-head"><span class="bk">${I('caret-left')}</span>${appIcon(36)}<div class="grow"><div class="nm">Plansy ${IF('seal-check')}</div><div class="sub">Official business account</div></div><span class="ic">${I('video-camera')}</span><span class="ic">${I('phone')}</span></div>
<div class="wa-body">
  <div class="wa-sys">${I('lock-simple')} Planning chat on since 1 Dec · reply STOP to end</div>
  <div class="wa-m in">Hi Amani, I'm Tilly, Plansy's AI assistant. What shall we do?<span class="t">6:02pm</span></div>
  <div class="wa-btns"><div>${I('plus-circle')}Start a plan</div><div>${I('calendar-dots')}What's on this weekend</div><div>${I('list-bullets')}My plans</div></div>
  <div class="wa-m out">dinner friday 8pm, 5 of us, westlands<span class="t">6:03pm${IB('checks')}</span></div>
  <div class="wa-m in"><div class="wa-card">${ph('saffron', { w: 300, h: 120, cls: 'wa-ph' })}<div class="tx"><b>Friday dinner · Amani's crew</b><span>plansy.app/p/fri-dinner</span></div></div>Here's your plan link. Forward it to your group. Friends tap once to pick, no app needed. Picks close <b>Fri 6pm</b>.<span class="t">6:03pm</span></div>
  <div class="wa-btns two"><div>Forward to group</div><div>Open plan</div></div>
  <div class="wa-day">Today</div>
  <div class="wa-m in"><b>Reminder:</b> Friday dinner at Saffron Yard, 8:00pm. Table for 5, booking <b>PLN-48K2</b>. Leave by 7:35pm.<span class="t">6:12pm</span></div>
  <div class="wa-btns two"><div data-go="night">${I('navigation-arrow')}Directions</div><div data-go="running-late">${I('clock')}Running late</div></div>
</div>
<div class="wa-in-bar">${I('plus')}<div class="f">Message</div>${I('camera')}${I('microphone')}</div>
</div>${hbar()}`);
