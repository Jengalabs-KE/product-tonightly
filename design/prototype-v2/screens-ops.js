/* Plansy prototype v2: the venue page (web, venues.plansy.app) and the admin console (admin.plansy.app).
   Group 'ops'. Desktop at 1440. Specs: docs/product/10, 11 (V1 to V8, X1 to X11, flows F-10 and F-11), 08, 16, 06; plan/12 (K7, K24).
   Decisions used: #27 staff two-factor, #30 claim by replying from the listed number, #37 venues pay nothing, #40 nothing paid.
   Built from the kit v3 (KIT.md): btn, tag, statusText, chip, searchField, kbd, kitCard, callout, stats, table, check, toggle,
   barProgress, starRow, srcRating, field, choice, seg, emptyState, errorState, skeleton.
   One storyline for every ops screen: today is Fri 5 Dec 2026. Saffron Yard was claimed on 22 Nov, its menu read on 23 Nov,
   and 36 of 42 dishes had allergens confirmed on 24 Nov (the consumer place and menu pages say the same).
   All venues, staff and guests are made up. Phone numbers are masked placeholders.
   Motion (MOTION-AND-PLAY.md, desktop rules; all off under Reduce Motion):
   - Approve, Reject, Confirm dishes: the row slides out left (--dur-base, --ease-exit) and the next row takes focus; the list count ticks down.
   - Inline edit (queue values): the hover outline fades in over --dur-fast; Enter saves with a one-frame tick, Esc restores.
   - Hold alarm (desk): at 15 minutes the hold row's alarm icon rings once (scale 1 → 1.15 → 1) and a toast slides in; no looping pulse.
   - Takedown clock: the bar grows once a minute with no animation; it never flashes.
   - Purge dialog: scales in from 0.96 with the console blurring behind (--dur-base, --ease-enter); the danger button stays disabled until the typed text matches.
   - Claim: while waiting for the YES the spinner turns; on the reply the step dots fill green one by one (60 ms apart), then the done card.
   Phones (venue owners often use the venue page on a phone): Confirm, Post reply and Send request give a light haptic tap; Purge has no phone path. */
{ // block scope: these helpers stay private to this file

/* ---------- shared facts (one source, so screens agree) ---------- */
const OPS_TODAY = new Date(2026, 11, 5);
const MON = { Oct: 9, Nov: 10, Dec: 11 };
const daysAgo = d => { const [dd, mm] = d.split(' '); return Math.round((OPS_TODAY - new Date(2026, MON[mm], +dd)) / 864e5); };
const MENU = { dishes: 42, confirmed: 36, toCheck: 6, nutFree: 18, peanut: 6, treeNut: 12, read: '23 Nov', confirmedOn: '24 Nov' };
const PHONE = '+254 7•• ••• 412';
/* staff have no portraits of their own in photos.js: they borrow a stand-in face, and keep their own name */
const STAND = { Ravi: 'Sami', Faith: 'Imani', Wambui: 'Halima' };
const staffAv = (name, s = 32) => `<img class="av" src="${faceURL(STAND[name], s)}" style="width:${s}px;height:${s}px" alt="${name}">`;
const sm = (t, o = {}) => btn(t, { size: 'sm', full: false, ...o });
const ghost = (t, o = {}) => sm(t, { kind: 'ghost', ...o });
const plain = (t, o = {}) => sm(t, { kind: 'plain', ...o });
const thumb = (k, cls = 'o-thumb') => ph(k, { w: 64, h: 64, cls });
const head = (title, right = '', sub = '') => `<div class="o-ch"><div class="grow"><div class="hl ell">${title}</div>${sub ? `<div class="fn mu ell">${sub}</div>` : ''}</div>${right}</div>`;
const foot = inner => `<div class="o-cf">${inner}</div>`;
const flush = (inner, style = '') => kitCard(inner, { pad: 'flush', style });
const two = (a, b) => `<div><div>${a}</div><span class="s">${b}</span></div>`;
/* desk table with day or section group rows; same markup and classes as the kit table() */
const groupTable = ({ cols, groups, sel = '' }) => `<table class="tbl"><thead><tr>${cols.map(([t, k]) => `<th class="${k || ''}">${t}</th>`).join('')}</tr></thead><tbody>${groups.map(([label, rows]) => `${label ? `<tr class="o-gr"><td colspan="${cols.length}" class="fn-em t-2">${label}</td></tr>` : ''}${rows.map(r => `<tr class="${r.id && r.id === sel ? 'sel' : ''}">${r.cells.map((c, j) => `<td class="${(cols[j] || [])[1] || ''}">${c}</td>`).join('')}</tr>`).join('')}`).join('')}</tbody></table>`;
/* kit table() with column widths */
const widths = (w, html) => html.replace('<table class="tbl">', `<table class="tbl"><colgroup>${w.map(x => `<col${x ? ` style="width:${x}px"` : ''}>`).join('')}</colgroup>`);

/* ---------- venue page shell ---------- */
const VNAV = [['venue-listing', 'storefront', 'Listing'], ['venue-menu', 'book-open-text', 'Menu and allergens', 'menu'], ['venue-bookings', 'calendar-check', 'Bookings', 'bookings'], ['venue-reviews', 'chat-circle-text', 'Reviews', 'reviews'], ['venue-remove', 'flag', 'Remove or correct']];
/* sidebar counts follow the screen: an empty section shows no badge (0 or none) */
const VCOUNT = { menu: MENU.toCheck, bookings: 1, reviews: 2 };
let vCounts = VCOUNT;
let vFresh = false; // a just-claimed venue: every section opens on its empty state
const vSide = on => `<aside class="o-side">
  <div class="o-brand">${wordmark(24)}<span class="o-for">for venues</span></div>
  <div class="o-venue">${thumb('saffron', 'o-thumb')}<div class="grow"><div class="lb ell">Saffron Yard</div>${statusText('Claimed', { tone: 'pri', icon: 'seal-check' })}</div>${I('caret-up-down', 'mu')}</div>
  ${VNAV.map(([k, ic, l, n]) => `<div class="o-it ${on === k ? 'on' : ''}" data-go="${vFresh && k !== 'venue-listing' ? k + '-empty' : vFresh ? 'venue-listing-empty' : k}">${on === k ? IF(ic) : I(ic)}${l}${vCounts[n] ? `<span class="grow"></span>${countBadge(vCounts[n], 'neutral')}` : ''}</div>`).join('')}
  <div class="o-sec">Help</div>
  <div class="o-it">${I('whatsapp-logo')}Talk to our venue team</div>
  <div class="o-it">${I('scroll')}Venue terms</div>
  <div class="o-foot stack-3"><div><div class="fn-em t-2">Free for every venue</div><div class="cp mu mt-1">No fees, no tiers, no deposits.</div></div><div class="row gap-3">${staffAv('Ravi', 32)}<div class="grow"><div class="fn-em">Ravi</div><div class="cp mu">Owner · signed in by WhatsApp</div></div></div></div>
</aside>`;
const topBar = (h, s, right = '') => `<div class="o-top"><div class="grow"><div class="o-h">${h}</div>${s ? `<div class="o-s">${s}</div>` : ''}</div>${right}</div>`;
/* refresh sits beside the page actions and leads to that section's loading state */
const refresh = go => btn('', { kind: 'plain', size: 'sm', icon: 'arrow-clockwise', full: false, go });
const vPage = (on, title, sub, right, body, grid = '', { counts = VCOUNT, rf = '', fresh = false } = {}) => { vCounts = fresh ? {} : counts; vFresh = fresh; return `<div class="ops">${vSide(on)}<div class="o-mainc">${topBar(title, sub, `${right}${rf ? refresh(rf) : ''}`)}<div class="o-body"${grid ? ` style="display:grid;${grid}"` : ''}>${body}</div></div></div>`; };

/* ---------- admin shell ---------- */
const ANAV = [
  ['Verify', [['admin-queue', 'check-square-offset', 'Verification queue', 'queue'], ['', 'map-pin-area', 'Places and merges'], ['', 'calendar-star', 'Events'], ['', 'seal-check', 'Venue claims', [6, 'neutral']]]],
  ['Trust', [['admin-takedowns', 'flag', 'Takedowns', 'td'], ['', 'shield-warning', 'Moderation', [11, 'neutral']]]],
  ['Run', [['admin-desk', 'headset', 'Bookings desk', 'desk'], ['', 'robot', 'Agents and pauses'], ['admin-sources', 'plugs-connected', 'Sources and switches'], ['', 'chart-line-up', 'Data quality'], ['', 'coins', 'Costs and caps']]],
];
/* red = late (a takedown under 4 hours, a booking stuck over 30 minutes); the neutral number is the total. 0 shows nothing. */
const ACOUNT = { queue: [0, 38], td: [1, 5], desk: [2, 4] };
let aCounts = ACOUNT;
const aBadge = k => { const [late, all] = aCounts[k] || [0, 0]; return `${late ? countBadge(late, '') : ''}${all ? countBadge(all, 'neutral') : ''}`; };
const aSide = (on, who = 'Faith') => `<aside class="o-side">
  <div class="o-brand">${wordmark(24)}<span class="o-for">Ops</span></div>
  ${ANAV.map(([sec, items]) => `<div class="o-sec">${sec}</div>${items.map(([k, ic, l, c]) => `<div class="o-it ${on === k ? 'on' : ''}"${goAttr(k)}>${on === k ? IF(ic) : I(ic)}${l}${c ? (typeof c === 'string' ? `<span class="grow"></span><span class="row gap-1">${aBadge(c)}</span>` : `<span class="grow"></span>${countBadge(...c)}`) : ''}</div>`).join('')}`).join('')}
  <div class="o-foot"><div class="fn-em t-2">Desk open Thu–Sun, <span style="white-space:nowrap">10:00–21:00</span></div><div class="cp mu mt-1">Red counts are late: a takedown under 4 hours, a booking stuck over 30 minutes.</div></div>
</aside>`;
const ROLE = { Faith: 'Verifier · since 08:04', Wambui: 'Data lead · since 09:30' };
const staff = (who = 'Faith', go = '') => `<div class="row gap-3"${goAttr(go)}>${tag('Two-factor on', { tone: 'ok', icon: 'shield-check' })}${staffAv(who, 36)}<div><div class="fn-em">${who}</div><div class="cp mu">${ROLE[who]}</div></div></div>`;
const aSearch = () => `<div style="width:260px">${searchField({ placeholder: 'Search places, events, people' }).replace(/<\/div>$/, `${kbd('/')}</div>`)}</div>`;
const aPage = (on, title, sub, body, grid = '', { who = 'Faith', overlay = '', counts = ACOUNT, rf = '', staffGo = '' } = {}) => { aCounts = counts; return `<div class="ops o-rel">${aSide(on, who)}<div class="o-mainc">${topBar(title, sub, `${aSearch()}${rf ? refresh(rf) : ''}${staff(who, staffGo)}`)}<div class="o-body tight"${grid ? ` style="display:grid;${grid}"` : ''}>${body}</div></div>${overlay}</div>`; };

/* ---------- states: one look for empty, loading and error in both products ---------- */
const skelTable = (n = 6, title = '') => flush(`${title ? head(title) : `<div class="o-ch"><span class="skel h" style="width:180px"></span></div>`}${skeleton('row', { n })}`);
const skelSide = () => `<div class="stack-4">${kitCard(skeleton('text'))}${kitCard(skeleton('text'))}</div>`;
const emptyCard = o => kitCard(emptyState(o), { style: 'align-self:start' });
const errorCard = o => kitCard(errorState(o), { style: 'align-self:start' });

/* =====================================================================
   V1 to V3: claim landing. Claim by replying from the listed number (#30). Booking requests are a separate, unticked yes (Kenya DPA).
   ===================================================================== */
const claimTop = () => `<div class="o-ctop">${wordmark(26)}<span class="o-for">for venues</span><span class="grow"></span><span class="fn mu">Free for every venue</span>${ghost('Help on WhatsApp', { icon: 'whatsapp-logo', go: 'venue-claim-error' })}</div>`;
let claimed = false; // the done step shows the Claimed badge on the venue card
const claimLeft = () => `<div>
  <div class="fn-em pt">You're on Plansy</div>
  <div class="lt mt-1">Is this Saffron Yard?</div>
  <div class="co t-2 mt-2">People in Nairobi already find, plan and book your place on Plansy. Claim the page to keep it right. It's free.</div>
  <div class="mt-5">${flush(`<div style="display:grid;grid-template-columns:240px 1fr">${ph('saffron', { w: 240, h: 280, cls: '', style: 'height:100%;min-height:280px' })}
    <div class="o-cb">
      <div class="row gap-2"><span class="t3">Saffron Yard</span><span class="grow"></span>${claimed ? tag('Claimed', { tone: 'pri', icon: 'seal-check' }) : tag('Not claimed yet', { icon: 'seal-question' })}</div>
      <div class="sb mu">Indian grill · Westlands · KSh 2,400 a head</div>
      <div class="stack-2 mt-3 fn">
        <div class="row gap-2">${I('map-pin', 'mu')}Woodvale Grove, Westlands, Nairobi</div>
        <div class="row gap-2">${I('whatsapp-logo', 'mu')}<span class="tnum">${PHONE}</span><span class="mu">· the number on your listing</span></div>
        <div class="row gap-2">${I('clock', 'mu')}Hours 12:00–23:00 ${statusText('last checked 28 Oct', { tone: 'wn' })}</div>
        <div class="row gap-2">${I('book-open-text', 'mu')}No menu yet ${statusText('allergens not confirmed', { tone: 'wn' })}</div>
      </div>
      ${hr()}
      ${stats([['1,240', 'views, 30 days'], ['38', 'group picks'], ['14', 'requests']])}
      <div class="cp mu mt-3">Facts from OpenStreetMap, Overture Maps and a data partner.</div>
    </div></div>`)}</div>
  <div class="row between mt-2"><span class="fn mu">Not your place?</span>${plain('Find your venue', { iconAfter: 'arrow-right', go: 'venue-claim' })}</div>
  <div class="t2 mt-5">What you get, free</div>
  <div class="mt-3" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
    ${[['seal-check', 'A Claimed badge', 'Guests see the facts come from you.'], ['pencil-simple-line', 'Fix it yourself', 'Hours, photos, menu and more.'], ['calendar-check', 'Every Plansy booking', 'Each request, in one list.'], ['chat-circle-text', 'Reply to reviews', 'One public reply per review.']].map(([ic, t, s]) => kitCard(`<div class="o-gain">${I(ic)}<div class="grow"><div class="hl ell">${t}</div><div class="fn mu">${s}</div></div></div>`, { pad: 'dense' })).join('')}
  </div>
</div>`;
const fairPlay = () => kitCard(`<div class="row between"><span class="hl">Fair-play rules</span>${plain('Venue terms', { iconAfter: 'arrow-right', go: 'venue-claim' })}</div><div class="stack-2 mt-2 fn t-2">${['Ask guests for reviews, but never reward one.', 'Listing facts must be true. False hours lose the badge.', 'Booking details are used only for that booking.'].map(t => `<div class="row gap-2" style="align-items:flex-start">${I('check', 'pt')}<span>${t}</span></div>`).join('')}</div>`);
const claimShell = (right, done = false) => { claimed = done; return `<div class="ops solo">${claimTop()}<div class="o-cwrap"><div style="display:grid;grid-template-columns:1fr 440px;gap:48px;align-items:start">${claimLeft()}<div class="stack-4">${kitCard(right, { raised: true, style: 'padding:24px' })}${fairPlay()}</div></div></div></div>`; };
const claimSteps = (done = 0) => `<div class="stack-3 mt-4">${[[`We send a WhatsApp to <b class="tnum">${PHONE}</b>, the number already on your listing.`], ['You reply <b>YES</b> from that phone.'], ['The page is yours, and this browser stays signed in.']].map(([t], i) => `<div class="row gap-3" style="align-items:flex-start"><span class="o-num ${i < done ? 'done' : ''}">${i < done ? IB('check') : i + 1}</span><div class="sb">${t}</div></div>`).join('')}</div>`;

desk('venue-claim', { group: 'ops', name: 'Venue: claim your page (V1 to V3)', url: 'venues.plansy.app/claim/saffron-yard' }, () => claimShell(`
  <div class="t3">Claim it in one reply</div>
  <div class="sb mu mt-1">No password, no forms. We check it's you on WhatsApp.</div>
  ${claimSteps(0)}
  <div class="cp mu mt-4">The message you'll get</div>
  <div class="o-wa mt-2"><div class="o-b"><div class="o-who">Plansy</div>Someone asked to manage <b>Saffron Yard</b> on Plansy. Reply YES to claim it, or NO if this wasn't you.<span class="o-tm">now</span></div></div>
  <div class="row gap-3 mt-4" style="align-items:flex-start">${check(false, { shape: 'square' })}<div class="fn"><div class="fn-em">Also send booking requests to this number</div><div class="mu">Optional. Staff reply yes, no or another time. Stop any time.</div></div></div>
  <div class="mt-4">${btn('Send the WhatsApp to ••• 412', { icon: 'whatsapp-logo', go: 'venue-claim-loading' })}</div>
  ${hr()}
  <div class="fn-em">Number changed, or no WhatsApp?</div>
  <div class="stack-2 mt-2">
    ${li({ plainIcon: 'instagram-logo', title: 'Put a code in your Instagram bio', sub: 'Checked in a few minutes', chev: true, go: 'venue-claim-error' })}
    ${li({ plainIcon: 'file-text', title: 'Upload a business permit', sub: 'Checked in 1 working day', chev: true, go: 'venue-claim-error' })}
  </div>`));

/* claim, waiting for the YES (loading) */
desk('venue-claim-loading', { group: 'ops', name: 'Venue: claim, waiting for YES (loading)', url: 'venues.plansy.app/claim/saffron-yard' }, () => claimShell(`
  <div class="row gap-3">${spinner(22)}<div class="t3">Waiting for your YES</div></div>
  <div class="sb mu mt-1">Sent to <span class="tnum">${PHONE}</span> at 14:02. Reply from that phone; this page updates by itself.</div>
  ${claimSteps(1)}
  <div class="o-wa mt-4"><div class="o-b"><div class="o-who">Plansy</div>Someone asked to manage <b>Saffron Yard</b> on Plansy. Reply YES to claim it, or NO if this wasn't you.<span class="o-tm">14:02 · delivered</span></div></div>
  <div class="mt-3">${countdown('The request works for', '9 min 41 s')}</div>
  <div class="row gap-2 mt-4">${btn('Send again in 0:45', { kind: 'tinted', size: 'md', disabled: true })}</div>
  ${hr()}
  <div class="row gap-2">${plain('Use Instagram instead', { icon: 'instagram-logo', go: 'venue-claim-error' })}<span class="grow"></span>${plain('Cancel', { go: 'venue-claim' })}</div>`));

/* claim, the number can't get WhatsApp (error) */
desk('venue-claim-error', { group: 'ops', name: 'Venue: claim, number not on WhatsApp (error)', url: 'venues.plansy.app/claim/saffron-yard' }, () => claimShell(`
  ${callout({ icon: 'warning-circle', tone: 'wn', title: "This number isn't on WhatsApp", body: `We couldn't deliver to <span class="tnum">${PHONE}</span>. If your number changed, claim another way and update it after.` })}
  <div class="hl mt-5">Claim another way</div>
  <div class="stack-2 mt-3">
    ${choice({ title: 'Put a code in your Instagram bio', sub: '@saffronyard.nbi · checked in a few minutes', lead: I('instagram-logo', 'pt'), on: true })}
    ${choice({ title: 'Upload a business permit or licence', sub: 'Checked by our team in 1 working day', lead: I('file-text', 'mu') })}
  </div>
  <div class="mt-5">${btn('Show my Instagram code', { icon: 'instagram-logo', go: 'venue-claim-done' })}</div>
  <div class="row mt-2">${plain('Try WhatsApp again', { go: 'venue-claim-loading' })}</div>`));

/* claim, done (the flow ends on the listing) */
desk('venue-claim-done', { group: 'ops', name: 'Venue: claim, done', url: 'venues.plansy.app/claim/saffron-yard' }, () => claimShell(`
  <div class="row gap-3"><span class="o-num done">${IB('check')}</span><div class="t3">Saffron Yard is yours</div></div>
  <div class="sb mu mt-1">You replied YES at 14:03. The Claimed badge is live, and this browser stays signed in.</div>
  ${claimSteps(3)}
  ${hr()}
  <div class="stack-2 fn">
    <div class="row gap-2">${statusText('Claimed badge on', { tone: 'ok', icon: 'seal-check' })}</div>
    <div class="row gap-2">${statusText('Booking requests off', { icon: 'prohibit' })}<span class="mu">· you didn't tick it. Turn on in Listing.</span></div>
  </div>
  <div class="mt-5">${btn('Set up your page', { iconAfter: 'arrow-right', go: 'venue-listing-empty' })}</div>
  <div class="cp mu mt-2">About 10 minutes: hours, booking method, photos, menu.</div>`, true));

/* =====================================================================
   V4: listing editor with checklist and per-field source and last-checked.
   ===================================================================== */
const tillyText = (t, icon = 'sparkle') => `<span class="stx at">${IF(icon)}${t}</span>`;
const SRCICON = { you: ['storefront', 'ok'], osm: ['globe-hemisphere-east', ''], take: ['chat-circle-text', ''], ai: ['sparkle', 'tilly'], vend: ['database', 'wn'] };
const srcCell = (k, t, sub = '') => `${k === 'ai' ? tillyText(t) : statusText(t, { tone: SRCICON[k][1], icon: SRCICON[k][0] })}${sub ? `<span class="s">${sub}</span>` : ''}`;
const LFIELDS = [
  ['Name', 'Saffron Yard', srcCell('you', 'You'), '22 Nov', 'Edit'],
  ['Address', two('Woodvale Grove, Westlands', 'pin checked'), srcCell('osm', 'OpenStreetMap', 'confirmed by you'), '22 Nov', 'Edit'],
  ['Opening hours', two('Mon–Thu 12:00–23:00', 'Fri–Sat to 00:30 · Sun to 22:00'), srcCell('you', 'You'), 'Today', 'Edit', 'venue-listing-error'],
  ['Special hours', two('Closed 25 Dec', '31 Dec open till 02:00'), srcCell('you', 'You'), 'Today', 'Edit'],
  ['WhatsApp', two(`<span class="tnum">${PHONE}</span>`, 'booking requests on'), srcCell('you', 'You', 'turned on 22 Nov'), '22 Nov', 'Edit'],
  ['Booking method', two('WhatsApp request', 'walk-ins · groups over 10 call'), srcCell('you', 'You'), '22 Nov', 'Edit'],
  ['Price per head', 'KSh 2,000–2,800', srcCell('take', 'Plansy takes', '212 takes'), '1 Dec', 'Edit'],
  ['Tags', two('Indian grill · Groups · Halal', 'Garden · Tilly suggested'), srcCell('ai', 'From your menu'), '23 Nov', 'Review'],
  ['Links', two('@saffronyard.nbi', 'saffronyard.co.ke'), srcCell('osm', 'Overture Maps'), '18 Nov', 'Edit'],
  ['Parking, security', '<span class="mu">No details yet</span>', srcCell('vend', 'Data partner'), '28 Oct', 'Add'],
];
const listingRows = () => LFIELDS.map(([f, v, s, d, a, go]) => {
  f = `<span style="white-space:nowrap">${f}</span>`;
  const stale = daysAgo(d === 'Today' ? '5 Dec' : d) > 30;
  return [f, v, s, stale ? `${statusText(d, { tone: 'wn' })}<span class="s" style="white-space:nowrap">${daysAgo(d)} days ago</span>` : `<span class="${d === 'Today' ? 'ok semi' : 'mu'}">${d}</span>`, plain(a, { go })];
});
const readyCard = () => kitCard(`<div class="row between"><span class="hl">Get your page ready</span><span class="fn mu tnum">4 of 5 done</span></div>
  <div class="mt-3">${barProgress(.8, '', { tone: 'ok', size: 'md' })}</div>
  <div class="mt-2">${[['Hours', 'Checked today', true], ['Booking method', 'WhatsApp request', true], ['Photos', '4 of yours', true], ['Menu', `${MENU.dishes} dishes read ${MENU.read}`, true]].map(([t, s, d]) => `<div class="o-dl" style="grid-template-columns:24px 1fr auto">${check(d, { done: true })}<div><div class="sb">${t}</div><div class="cp mu">${s}</div></div><span></span></div>`).join('')}
  <div class="o-dl" style="grid-template-columns:24px 1fr auto">${check(false)}<div><div class="sb">Allergens</div><div class="cp mu">${MENU.confirmed} of ${MENU.dishes} · ${MENU.toCheck} to check</div></div>${sm(`Check ${MENU.toCheck}`, { kind: 'tinted', go: 'venue-menu' })}</div></div>`);

desk('venue-listing', { group: 'ops', name: 'Venue: listing editor (V4)', url: 'venues.plansy.app/saffron-yard/listing' }, () => vPage('venue-listing', 'Listing', 'Edits go live at once, are logged, and reset the “checked” date guests see.',
  `${statusText('Saved 2 min ago', { tone: 'ok', icon: 'check-circle' })}${ghost('View public page', { icon: 'arrow-square-out', go: 'web-place' })}`,
  `${flush(`${head('Your facts', tag('1 to update', 'wn'), 'Where each fact came from, and when it was last checked')}
    ${widths([130, 0, 150, 88, 76], table({ cols: [['Field'], ['What guests see'], ['Source'], ['Checked'], ['', 'n']], rows: listingRows() })).replace('<table class="tbl">', '<table class="tbl" style="table-layout:fixed">')}
    ${foot(`<span class="fn-em">Photos</span>${['saffron', 'saffronFood', 'saffronDish', 'saffronRoom'].map(p => ph(p, { w: 96, h: 72, cls: 'o-shot' })).join('')}<span class="o-add">${I('plus')}</span>`)}
    <div class="o-cb fn mu" style="padding-top:0">4 photos, all yours (22 Nov). Add 2 more for a fuller page.</div>`, 'align-self:start')}
  <div class="stack-4">
    ${readyCard()}
    ${kitCard(`<div class="hl">How guests see you</div>
      <div class="row gap-3 mt-3">${thumb('saffron', 'o-thumb lg')}<div class="grow"><div class="hl">Saffron Yard ${seal()}</div><div class="fn mu">Indian grill · Westlands · KSh 2,400</div><div class="mt-1">${statusText('Claimed', { tone: 'pri', icon: 'seal-check' })}</div></div></div>
      <div class="cp mu mt-3">The badge stays while your facts stay true. It goes if facts are found false twice.</div>`)}
    ${kitCard(`<div class="hl">Temporarily closed?</div><div class="fn mu mt-1">We stop sending bookings until the date you choose.</div><div class="mt-3">${ghost('Set a closure', { icon: 'calendar-x', go: 'venue-listing-error' })}</div>`)}
  </div>`, 'grid-template-columns:1fr 340px;gap:24px', { rf: 'venue-listing-loading' }));

desk('venue-listing-loading', { group: 'ops', name: 'Venue: listing (loading)', url: 'venues.plansy.app/saffron-yard/listing' }, () => vPage('venue-listing', 'Listing', 'Edits go live at once, are logged, and reset the “checked” date guests see.', '',
  `${skelTable(9, 'Your facts')}${skelSide()}`, 'grid-template-columns:1fr 340px;gap:24px;align-items:start'));
desk('venue-listing-empty', { group: 'ops', name: 'Venue: listing, just claimed (empty)', url: 'venues.plansy.app/saffron-yard/listing' }, () => vPage('venue-listing', 'Listing', 'Edits go live at once, are logged, and reset the “checked” date guests see.', '',
  `${emptyCard({ icon: 'storefront', title: 'Start with your hours', body: 'Your page has a name and an address so far. Hours and a booking method put you into group plans.', action: btn('Add your hours', { size: 'md', full: false, icon: 'clock', go: 'venue-listing' }) })}<div class="stack-4">${kitCard(`<div class="row between"><span class="hl">Get your page ready</span><span class="fn mu tnum">0 of 5 done</span></div><div class="mt-3">${barProgress(0, '', { tone: 'ok', size: 'md' })}</div><div class="fn mu mt-3">Hours, booking method, photos, menu, allergens. About 10 minutes.</div>`)}</div>`, 'grid-template-columns:1fr 340px;gap:24px;align-items:start', { fresh: true }));
desk('venue-listing-error', { group: 'ops', name: 'Venue: listing, save failed (error)', url: 'venues.plansy.app/saffron-yard/listing' }, () => vPage('venue-listing', 'Listing', 'Edits go live at once, are logged, and reset the “checked” date guests see.', statusText('Not saved', { tone: 'er', icon: 'warning-circle' }),
  `<div class="stack-4">${callout({ icon: 'wifi-slash', tone: 'wn', title: 'Your new hours are not saved yet', body: "We couldn't reach Plansy at 14:06. Your changes stay on this page; guests still see the old hours.", action: sm('Try again', { kind: 'tinted', icon: 'arrow-clockwise', go: 'venue-listing' }) })}
    ${kitCard(`<div class="hl">Opening hours</div><div class="mt-3" style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px">${field({ label: 'Mon–Thu', value: '12:00–23:00', size: 'sm' })}${field({ label: 'Fri–Sat', value: '12:00–00:30', size: 'sm', error: 'Not saved' })}${field({ label: 'Sun', value: '12:00–22:00', size: 'sm' })}</div>`)}</div>
  <div class="stack-4">${readyCard()}</div>`, 'grid-template-columns:1fr 340px;gap:24px;align-items:start'));

/* =====================================================================
   V5: menu and allergens. Dishes read from the PDF; the venue confirms allergens.
   Marks: a filled disc with the allergen's letter = contains (you confirmed) · dashed ring = our guess · dash = none.
   ===================================================================== */
const ALG = [['Peanut', 'P'], ['Tree nut', 'T'], ['Gluten', 'G'], ['Dairy', 'D'], ['Egg', 'E'], ['Shellfish', 'S'], ['Sesame', 'Se']];
/* the 6 dishes still to check (all marks are guesses until the venue confirms) */
const TOCHECK = [
  ['Chicken malai kebab', 'Grill', '1,350', '- s - s - - -', 'Halal', 'Cashew in marinade?', true],
  ['Butter chicken', 'Curries', '1,600', '- s - s - - -', 'Halal', 'Cashew in sauce?', true],
  ['Kashmiri korma', 'Curries', '1,500', '- s - s - - -', 'Halal', 'Price unclear', false],
  ['Prawn koliwada', 'Grill', '1,900', '- - s - - s -', '', 'Wheat as well?', false],
  ['Samosa chaat', 'Small plates', '550', '- - s s - - s', 'Veg', 'Chutney unlisted', false],
  ['Pistachio kulfi', 'Dessert', '600', '- s - s - - -', 'Veg', 'Not listed', false],
];
/* a "?" is our guess and is never published: tap it to set Contains or None (it leads to the set state) */
const alMark = (v, i, go = '') => v === 'c' ? `<span class="o-al c">${ALG[i][1]}</span>` : v === 's' ? `<span class="o-al s"${goAttr(go)}>?</span>` : '<span class="o-al n">–</span>';
const menuTable = (rows, selIdx = 0, markGo = '') => `<table class="tbl" style="table-layout:fixed"><colgroup><col style="width:48px"><col><col style="width:72px">${ALG.map(() => '<col style="width:64px">').join('')}<col style="width:96px"></colgroup>
  <thead><tr><th></th><th></th><th></th><th colspan="7" class="o-grp-h">Allergens</th><th class="o-div"></th></tr>
  <tr><th></th><th>Dish</th><th class="n">KSh</th>${ALG.map(([a]) => `<th class="o-alg-col">${a === 'Shellfish' ? 'Shellf.' : a === 'Sesame' ? 'Sesame' : a}</th>`).join('')}<th class="o-div">Diet</th></tr></thead>
  <tbody>${rows.map(([n, sec, p, al, diet, need, ticked], r) => `<tr class="${r === selIdx ? 'sel' : ''}"><td>${check(ticked, { shape: 'square' })}</td>
    <td><div class="semi ell">${n}</div><span class="s ell">${need ? statusText(need, { tone: 'wn', icon: 'warning' }) : sec}</span></td>
    <td class="n">${p}</td>${al.split(' ').map((a, i) => `<td class="o-alg-col">${alMark(a, i, markGo)}</td>`).join('')}
    <td class="o-div">${diet ? tag(diet, { size: 'sm' }) : '<span class="mu">–</span>'}</td></tr>`).join('')}</tbody></table>`;
const menuLeft = (page = 0) => `<div class="stack-3">
  ${kitCard(`<div class="row gap-2">${I('file-pdf', 'mu')}<div class="grow"><div class="fn-em ell">Saffron-Yard-menu-Nov.pdf</div><div class="cp mu">4 pages · uploaded ${MENU.read} by Ravi</div></div></div>
    <div class="o-menu-pg mt-3">
      <div class="o-mh">Saffron Yard</div><div class="o-ms2">from the tandoor and the grill</div>
      <div class="o-sec2">Grill</div>
      <div class="o-di"><span>Lamb chops, tandoori</span><span>1850</span></div><div class="o-dd">yoghurt, Kashmiri chilli, ginger</div>
      <div class="o-di hit"><span>Chicken malai kebab</span><span>1350</span></div><div class="o-dd">cream, cheese, cashew paste, cardamom</div>
      <div class="o-di"><span>Paneer tikka</span><span>1200</span></div><div class="o-dd">paneer, peppers, mint chutney</div>
      <div class="o-di"><span>Prawn koliwada</span><span>1900</span></div><div class="o-dd">gram flour, carom, lime</div>
      <div class="o-sec2">Curries</div>
      <div class="o-di"><span>Butter chicken</span><span>1600</span></div>
      <div class="o-di"><span>Dal makhani</span><span>950</span></div>
    </div>
    <div class="row between mt-3">${seg(['1', '2', '3', '4'], page, { size: 'sm', inline: true })}<span class="cp mu">Page ${page + 1} of 4</span></div>`)}
  ${kitCard(tillyLine(`<b>${MENU.dishes} dishes read</b> on ${MENU.read}. You confirmed ${MENU.confirmed} on ${MENU.confirmedOn}; ${MENU.toCheck} still need you.`))}
</div>`;
const menuChips = (on = 1) => [chip('All', { size: 'sm', count: MENU.dishes, on: on === 0 }), chip('To check', { size: 'sm', count: MENU.toCheck, on: on === 1 }), chip('Confirmed', { size: 'sm', count: MENU.confirmed, on: on === 2 })].join('');
const legend = () => `<div class="row gap-4 cp t-2"><span class="row gap-1"><span class="o-al c">P</span>Contains</span><span class="row gap-1"><span class="o-al s">?</span>Our guess: tap to set</span><span class="row gap-1"><span class="o-al n">–</span>None</span></div>`;
const MENU_SUB = 'Only allergens you confirm show to guests as facts. Our guesses show as “not confirmed”.';

const menuChipsGo = (on = 1) => [chip('All', { size: 'sm', count: MENU.dishes, on: on === 0 }), chip('To check', { size: 'sm', count: MENU.toCheck, on: on === 1, go: 'venue-menu' }), chip('Confirmed', { size: 'sm', count: MENU.confirmed, on: on === 2, go: 'venue-menu-error' })].join('');
const menuMain = ({ set = false } = {}) => {
  const rows = set ? TOCHECK.map((r, i) => i < 2 ? [r[0], r[1], r[2], '- c - c - - -', r[4], '', true] : r) : TOCHECK;
  return vPage('venue-menu', 'Menu and allergens', MENU_SUB, ghost('Upload a new menu', { icon: 'upload-simple', go: 'venue-menu-loading' }),
  `${menuLeft()}
  ${flush(`<div class="o-ch"><div class="row gap-2">${menuChipsGo(1)}</div><span class="grow"></span>${legend()}</div>
    ${menuTable(rows, 0, set ? '' : 'venue-menu-marks')}
    ${foot(`<span class="fn mu grow">${set ? '2 selected · every mark is set. Guests will see these as facts.' : 'Set every ? to Contains or None, then confirm.'}</span>${ghost('Edit dish', { icon: 'pencil-simple', go: 'venue-menu-marks' })}${set ? sm('Confirm 2 dishes', { icon: 'check', go: 'venue-menu-confirmed' }) : sm('Set 4 marks first', { icon: 'check', disabled: true })}`)}`, 'align-self:start')}`, 'grid-template-columns:280px 1fr;gap:24px', { rf: 'venue-menu-loading' });
};
desk('venue-menu', { group: 'ops', name: 'Venue: menu and allergens (V5)', url: 'venues.plansy.app/saffron-yard/menu' }, () => menuMain());
desk('venue-menu-marks', { group: 'ops', name: 'Venue: menu, marks set, ready to confirm', url: 'venues.plansy.app/saffron-yard/menu' }, () => menuMain({ set: true }));

/* the confirmed view: what the venue said on 24 Nov (contains marks are letters, never ticks) */
const CONFIRMED = [
  ['Lamb chops, tandoori', 'Grill', '1,850', '- - - c - - -', 'Halal'],
  ['Paneer tikka', 'Grill', '1,200', '- - - c - - -', 'Veg, Jain'],
  ['Dal makhani', 'Curries', '950', '- - - c - - -', 'Veg'],
  ['Garlic naan', 'Breads', '250', '- - c c - - -', 'Veg'],
  ['Peanut chikki sundae', 'Dessert', '650', 'c - - c - - -', 'Veg'],
  ['Badam lassi', 'Drinks', '400', '- c - c - - -', 'Veg'],
].map(([n, s, p, a, d]) => [n, s, p, a, d, '', false]);
desk('venue-menu-confirmed', { group: 'ops', name: 'Venue: menu, 2 dishes confirmed', url: 'venues.plansy.app/saffron-yard/menu' }, () => vPage('venue-menu', 'Menu and allergens', MENU_SUB, ghost('Upload a new menu', { icon: 'upload-simple', go: 'venue-menu-loading' }),
  `<div class="stack-3">${kitCard(tillyLine(`<b>${MENU.dishes} dishes read.</b> You have confirmed ${MENU.confirmed + 2}; ${MENU.toCheck - 2} still need you.`))}</div>
  ${flush(`<div class="o-ch"><div class="row gap-2">${chip('All', { size: 'sm', count: MENU.dishes })}${chip('To check', { size: 'sm', count: MENU.toCheck - 2, go: 'venue-menu' })}${chip('Confirmed', { size: 'sm', count: MENU.confirmed + 2, on: true })}</div><span class="grow"></span>${legend()}</div>
    <div class="o-cb">${callout({ icon: 'check-circle', tone: 'ok', title: '2 dishes confirmed', body: 'Guests now see their allergens as facts. 4 dishes still show “not confirmed”.' })}</div>
    ${menuTable([['Chicken malai kebab', 'Grill', '1,350', '- c - c - - -', 'Halal', '', false], ['Butter chicken', 'Curries', '1,600', '- c - c - - -', 'Halal', '', false], ...CONFIRMED.slice(0, 4)], -1)}
    ${foot(`<span class="fn mu grow">6 of ${MENU.confirmed + 2} confirmed dishes. Letters mean the dish contains it.</span>${btn('Check the other 4', { size: 'sm', full: false, go: 'venue-menu' })}`)}`, 'align-self:start')}`, 'grid-template-columns:280px 1fr;gap:24px', { counts: { ...VCOUNT, menu: MENU.toCheck - 2 }, rf: 'venue-menu-loading' }));
desk('venue-menu-loading', { group: 'ops', name: 'Venue: menu, reading a new PDF (loading)', url: 'venues.plansy.app/saffron-yard/menu' }, () => vPage('venue-menu', 'Menu and allergens', MENU_SUB, '',
  `<div class="stack-3">${kitCard(`<div class="row gap-2">${spinner(18)}<div class="grow"><div class="fn-em">Reading Saffron-Yard-menu-Dec.pdf</div><div class="cp mu">Page 2 of 4 · about a minute</div></div></div><div class="mt-3">${barProgress(.5, '', { size: 'md' })}</div><div class="cp mu mt-3">You can leave this page. Your current menu stays live until you confirm the new one.</div>`)}</div>
  ${flush(`<div class="o-ch"><div class="row gap-2">${menuChips(0)}</div></div>${skeleton('row', { n: 7 })}`, 'align-self:start')}`, 'grid-template-columns:280px 1fr;gap:24px'));
desk('venue-menu-empty', { group: 'ops', name: 'Venue: menu, none yet (empty)', url: 'venues.plansy.app/saffron-yard/menu' }, () => vPage('venue-menu', 'Menu and allergens', MENU_SUB, '',
  emptyCard({ icon: 'book-open-text', title: 'No menu yet', body: 'Upload a PDF or a few photos. We read the dishes and prices; you confirm the allergens. Guests with allergies filter on this.', action: btn('Upload your menu', { size: 'md', full: false, icon: 'upload-simple', go: 'venue-menu-loading' }) }), 'grid-template-columns:1fr 340px;gap:24px', { fresh: true }));
desk('venue-menu-error', { group: 'ops', name: 'Venue: menu, page unreadable (error)', url: 'venues.plansy.app/saffron-yard/menu' }, () => vPage('venue-menu', 'Menu and allergens', MENU_SUB, '',
  `${menuLeft(2)}${flush(`<div class="o-ch"><div class="row gap-2">${menuChipsGo(2)}</div><span class="grow"></span>${legend()}</div>
    <div class="o-cb">${callout({ icon: 'image-broken', tone: 'wn', title: "We couldn't read page 3", body: 'The photo is blurred, so Desserts and Drinks are missing. Pages 1, 2 and 4 are in.', action: sm('Upload page 3 again', { kind: 'tinted', icon: 'upload-simple', go: 'venue-menu-loading' }) })}</div>
    ${menuTable(CONFIRMED, -1)}${foot(`<span class="fn mu grow">6 of ${MENU.confirmed} confirmed dishes · confirmed by you on ${MENU.confirmedOn}. Letters mean the dish contains it.</span>${plain('Show all 36', { go: 'venue-menu' })}`)}`, 'align-self:start')}`, 'grid-template-columns:280px 1fr;gap:24px'));

/* =====================================================================
   V6: bookings from Plansy. Read-only. Staff reply on WhatsApp.
   ===================================================================== */
const ST = { ok: ['Confirmed', 'ok'], wait: ['Waiting for you', 'wn'], alt: ['New time accepted', 'pri'] };
const bk = (t, p, n, note, how, st, sub, id = '') => ({ id, cells: [`<span class="tnum">${t}</span>`, p, `<span style="white-space:nowrap">${n}</span>`, note === '' ? '<span class="mu">–</span>' : `<div class="ell" style="max-width:220px">${note}</div>`, statusText(how, { icon: how.startsWith('Tilly') ? 'sparkle' : 'user' }), `${tag(ST[st][0], ST[st][1])}<span class="s">${sub}</span>`] });
const BOOK_SUB = 'Read-only. Your staff reply on WhatsApp as they do today. Nothing to install.';
const bookRight = () => `<span class="fn mu">Requests go to <span class="tnum">${PHONE}</span></span>${plain('Change', { go: 'venue-listing' })}`;
const bookStats = () => stats([['14', 'requests this week'], ['11', 'confirmed'], ['14 min', 'your typical reply'], ['52', 'guests since 22 Nov']], { tiles: true });

const bookingsMain = ({ replied = false } = {}) => vPage('venue-bookings', 'Bookings from Plansy', BOOK_SUB, bookRight(),
  `<div class="stack-4" style="min-width:0">${bookStats()}
    ${flush(`<div class="o-ch"><div class="row gap-2">${chip('Upcoming', { size: 'sm', count: 6, on: true })}${chip('Waiting for you', { size: 'sm', count: replied ? 0 : 1 })}${chip('Past', { size: 'sm', count: 31 })}</div><span class="grow"></span>${ghost('Export CSV', { icon: 'download-simple' })}</div>
      ${groupTable({ cols: [['Time'], ['Party', 'n'], ['Name'], ['Notes'], ['Came by'], ['Status']], sel: 'amani', groups: [
        ['Friday 5 December · tonight', [bk('7:30pm', 2, 'Zara M.', 'Window table if free', 'Tilly, WhatsApp', 'ok', 'Replied in 9 min'), replied ? bk('8:00pm', 5, 'Amani K.', 'Birthday · 1 peanut allergy', 'Tilly, WhatsApp', 'ok', 'Replied in 14 min', 'amani') : bk('8:00pm', 5, 'Amani K.', 'Birthday · 1 peanut allergy', 'Tilly, WhatsApp', 'wait', 'Sent 12 min ago', 'amani')]],
        ['Saturday 6 December', [bk('1:30pm', 8, 'Otieno W.', 'Team lunch · 2 vegetarian', 'Tilly, WhatsApp', 'alt', 'You offered 1:30pm'), bk('7:00pm', 2, 'Imani T.', 'Anniversary', "Guest's own", 'ok', 'Replied in 15 min'), bk('8:30pm', 4, 'Halima A.', 'Halal only', "Guest's own", 'ok', 'Replied in 22 min')]],
        ['Sunday 7 December', [bk('12:30pm', 3, 'Nia O.', 'High chair', 'Tilly, WhatsApp', 'ok', 'Replied in 4 min')]],
      ] })}`)}</div>
  ${flush(`${head('Tonight, 8:00pm · 5 people', replied ? tag('Confirmed', 'ok') : tag('Waiting for you', 'wn'), 'Amani K. · birthday · Fri 5 Dec')}
    <div class="o-cb">
      <div class="cp mu">What your WhatsApp received</div>
      <div class="o-wa mt-2">
        <div class="o-b"><div class="o-who">Plansy bookings</div>New booking request from Plansy.<br><b>Fri 5 Dec, 8:00pm, 5 people.</b> Name: Amani.<br>Notes: birthday, one guest has a peanut allergy.<br>Reply <b>YES</b>, <b>NO</b> or another time, like “8:30”.<span class="o-tm">18:02</span></div>
        ${replied ? '<div class="o-b me"><div class="o-who">You, from your phone</div>YES<span class="o-tm">18:16 · read</span></div>' : '<div class="o-b"><div class="o-who">Plansy bookings</div>Reminder: Amani\'s group is waiting for your reply.<span class="o-tm">18:12</span></div>'}
      </div>
      <div class="stack-2 mt-4 fn">
        <div class="row gap-2" style="align-items:flex-start">${I('users', 'mu')}<span>Amani's crew picked you: 3 of 4 picks</span></div>
        <div class="row gap-2" style="align-items:flex-start">${I('warning-circle', 'mu')}<span class="grow">Peanut allergy: ${MENU.confirmed - MENU.peanut} dishes confirmed peanut-free, ${MENU.peanut} contain peanut, ${MENU.toCheck} not checked yet</span>${plain(`Check ${MENU.toCheck}`, { go: 'venue-menu' })}</div>
        <div class="row gap-2" style="align-items:flex-start">${I('hand-coins', 'mu')}<span>No deposit. Plansy charges you nothing.</span></div>
      </div>
      <div class="mt-4">${callout({ icon: 'lock-simple', body: 'Guest details are used only for this booking and leave this page 90 days after the visit.' })}</div>
      <div class="mt-4">${replied ? `<div class="fn t-2 mb-2">Amani's group has been told: confirmed for 8:00pm.</div>${btn('Open WhatsApp', { kind: 'ghost', icon: 'whatsapp-logo', size: 'md' })}` : btn('Reply in WhatsApp', { icon: 'whatsapp-logo', size: 'md', go: 'venue-bookings-replied' })}</div>
    </div>`, 'align-self:start')}`, 'grid-template-columns:1fr 360px;gap:24px', { counts: { ...VCOUNT, bookings: replied ? 0 : 1 }, rf: 'venue-bookings-loading' });
desk('venue-bookings', { group: 'ops', name: 'Venue: bookings from Plansy (V6)', url: 'venues.plansy.app/saffron-yard/bookings' }, () => bookingsMain());
desk('venue-bookings-replied', { group: 'ops', name: 'Venue: bookings, you replied YES', url: 'venues.plansy.app/saffron-yard/bookings' }, () => bookingsMain({ replied: true }));

desk('venue-bookings-loading', { group: 'ops', name: 'Venue: bookings (loading)', url: 'venues.plansy.app/saffron-yard/bookings' }, () => vPage('venue-bookings', 'Bookings from Plansy', BOOK_SUB, bookRight(),
  `<div class="stack-4"><div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${[1, 2, 3, 4].map(() => kitCard(skeleton('text'), { pad: 'dense' })).join('')}</div>${skelTable(6)}</div>${skelSide()}`, 'grid-template-columns:1fr 360px;gap:24px;align-items:start'));
desk('venue-bookings-empty', { group: 'ops', name: 'Venue: bookings, none yet (empty)', url: 'venues.plansy.app/saffron-yard/bookings' }, () => vPage('venue-bookings', 'Bookings from Plansy', BOOK_SUB, bookRight(),
  `${emptyCard({ icon: 'calendar-blank', title: 'No Plansy bookings yet', body: 'When a group picks you, the request comes to your WhatsApp and shows here. Most venues get their first within a week of claiming.', action: ghost('See your public page', { icon: 'arrow-square-out', go: 'web-place' }) })}${kitCard(`<div class="hl">Ready for requests</div><div class="stack-2 mt-3 fn"><div>${statusText('Booking requests on', { tone: 'ok', icon: 'check-circle' })}</div><div>${statusText('Hours checked today', { tone: 'ok', icon: 'check-circle' })}</div><div>${statusText(`${MENU.toCheck} dishes to check`, { tone: 'wn', icon: 'warning' })}</div></div>`, { style: 'align-self:start' })}`, 'grid-template-columns:1fr 360px;gap:24px', { fresh: true }));
desk('venue-bookings-error', { group: 'ops', name: 'Venue: bookings, WhatsApp number bounced (error)', url: 'venues.plansy.app/saffron-yard/bookings' }, () => vPage('venue-bookings', 'Bookings from Plansy', BOOK_SUB, bookRight(),
  `<div class="stack-4">${callout({ icon: 'warning-circle', tone: 'er', title: 'Requests to your WhatsApp are bouncing', body: `Since 16:40, messages to <span class="tnum">${PHONE}</span> fail. We've paused new requests and our desk is calling you. Guests already booked are not affected.`, action: sm('Change the number', { kind: 'tinted', go: 'venue-listing' }) })}
    ${bookStats()}${kitCard(errorState({ title: "Couldn't load your bookings", body: 'The list will be back in a moment. Nothing you confirmed is lost.' }))}</div>${kitCard(`<div class="hl">Pick a booking</div><div class="fn mu mt-1">Its WhatsApp thread and details show here once the list loads.</div>`, { style: 'align-self:start' })}`, 'grid-template-columns:1fr 360px;gap:24px;align-items:start'));

/* =====================================================================
   V7: reviews. Takes with verified-visit badges, one public reply each.
   ===================================================================== */
const BADGE = { booked: ['Booked with Plansy', 'ok', 'calendar-check'], receipt: ['Verified receipt', 'ok', 'receipt'], visited: ['Visited', 'pri', 'map-pin'] };
const take = ({ who, nm, s, b, when, tx, crit, help, body = '', sel = false }) => `<div class="o-take ${sel ? 'on' : ''}">
  <div class="row gap-3">${av(who, 40)}<div class="grow"><div class="row gap-2"><span class="hl">${nm}</span>${starRow(s, 13)}${tag(BADGE[b][0], { tone: BADGE[b][1], icon: BADGE[b][2], size: 'sm' })}</div><div class="cp mu">${when} · ${crit}</div></div><span class="cp mu">${help} found helpful</span></div>
  <div class="sb mt-2">${tx}</div>${body}</div>`;
const REV_SUB = 'Takes from Plansy guests. You can post one public reply per review.';
const ratingCard = () => kitCard(`<div class="hl">Your Plansy rating</div>
  <div class="row gap-3 mt-2"><span class="num-lg">4.4</span><div>${starRow(4.4, 15)}<div class="cp mu">212 takes · 148 verified visits</div></div></div>
  <div class="stack-2 mt-3">${[['Food', 4.6], ['Service', 4.1], ['Vibe', 4.5], ['Value', 4.0]].map(([k, v]) => `<div class="o-score"><span>${k}</span>${barProgress(v / 5, '', { tone: 'ink' })}<span class="semi tnum">${v.toFixed(1)}</span></div>`).join('')}</div>
  ${hr()}<div class="row between fn">${srcRating('4.5', 'Google', '1,180')}<span class="cp mu">shown separately, never mixed</span></div>
  <div class="cp mu mt-2">Verified visits count up to 3 times more than unverified ones.</div>`);
const badgeCard = () => kitCard(`<div class="hl">What the badges mean</div><div class="stack-3 mt-3 fn">${[['visited', 'Phone was here, with consent'], ['booked', 'A confirmed Plansy booking'], ['receipt', 'M-Pesa or receipt matched']].map(([k, t]) => `<div style="display:grid;grid-template-columns:160px 1fr;gap:8px;align-items:center"><div>${tag(BADGE[k][0], { tone: BADGE[k][1], icon: BADGE[k][2], size: 'sm' })}</div><span class="mu">${t}</span></div>`).join('')}</div>`);
const revChips = (on = 1, n = 2) => `<div class="row gap-2">${chip('All', { size: 'sm', count: 212, on: on === 0 })}${chip('Needs a reply', { size: 'sm', count: n, on: on === 1 })}${chip('Verified', { size: 'sm', count: 148 })}${chip('3 stars or less', { size: 'sm', count: 19 })}</div><span class="grow"></span>${menuBtn('Newest first')}`;

const REPLY = 'Thank you Halima, and sorry about the wait. Thursday was short-staffed in the kitchen. All our chicken is halal, and every waiter now gives the same answer. Ravi, Saffron Yard';
const HALIMA = { who: 'Halima', nm: 'Halima A.', s: 3, b: 'receipt', when: '3 days ago', crit: 'Food 4 · Service 2 · Vibe 3 · Value 3', help: 4, tx: 'Food was good but we waited 40 minutes for mains on a Thursday. Asked twice about halal chicken and got two different answers.' };
const OTIENO = { who: 'Otieno', nm: 'Otieno W.', s: 4, b: 'booked', when: '4 days ago', crit: 'Food 5 · Service 3 · Vibe 4 · Value 4', help: 2, tx: 'Team lunch for 8. They moved us to the garden without being asked twice. Starters were slow; the mains and the naan basket were spot on.' };
const reviewsMain = ({ replied = false } = {}) => vPage('venue-reviews', 'Reviews', REV_SUB, '',
  `${flush(`<div class="o-ch">${revChips(1, replied ? 1 : 2)}</div>
    ${replied
      ? take({ ...HALIMA, body: `<div class="o-reply mt-3"><div class="row gap-2"><span class="fn-em">Reply from Saffron Yard</span>${statusText('Posted just now', { tone: 'ok', icon: 'check-circle' })}</div><div class="sb mt-1">${REPLY}</div><div class="cp mu mt-2">Public. You can edit it for 48 hours. Halima gets a WhatsApp.</div></div>` })
      : take({ ...HALIMA, sel: true, body: `<div class="mt-4">${field({ label: 'Your public reply', multiline: true, focus: true, value: `<span class="o-wrap">${REPLY}</span>` })}
        <div class="row gap-2 mt-2">${tillyText('Tilly drafted this. Edit it before posting.')}<span class="grow"></span>${plain('Not now')}${sm('Post reply', { icon: 'paper-plane-tilt', go: 'venue-reviews-replied' })}</div>
        <div class="cp mu mt-2">Public, under your venue name. You can edit it for 48 hours. Halima may update her take after you reply.</div></div>` })}
    ${take({ ...OTIENO, sel: replied, body: `<div class="mt-2">${plain('Reply', { icon: 'arrow-bend-up-left', go: replied ? 'venue-reviews-empty' : '' })}</div>` })}
    ${foot(`<span class="fn mu grow">${replied ? '1 waiting for a reply.' : 'That\'s everything waiting for a reply.'} Answered reviews are under All.</span>${plain('See all 212')}`)}`, 'align-self:start')}
  <div class="stack-4">${ratingCard()}${badgeCard()}${callout({ icon: 'scales', title: 'The rule', body: "You can ask guests for a review. You can't offer anything for one, or for a star level. Breaking this removes the reviews and the Claimed badge." })}</div>`, 'grid-template-columns:1fr 340px;gap:24px', { counts: { ...VCOUNT, reviews: replied ? 1 : 2 }, rf: 'venue-reviews-loading' });
desk('venue-reviews', { group: 'ops', name: 'Venue: reviews and replies (V7)', url: 'venues.plansy.app/saffron-yard/reviews' }, () => reviewsMain());
desk('venue-reviews-replied', { group: 'ops', name: 'Venue: reviews, reply posted', url: 'venues.plansy.app/saffron-yard/reviews' }, () => reviewsMain({ replied: true }));

desk('venue-reviews-loading', { group: 'ops', name: 'Venue: reviews (loading)', url: 'venues.plansy.app/saffron-yard/reviews' }, () => vPage('venue-reviews', 'Reviews', REV_SUB, '',
  `${flush(`<div class="o-ch">${revChips(1, 2)}</div>${[1, 2, 3].map(() => `<div class="o-cb">${skeleton('text')}</div>`).join('')}`)}${skelSide()}`, 'grid-template-columns:1fr 340px;gap:24px;align-items:start'));
desk('venue-reviews-empty', { group: 'ops', name: 'Venue: reviews, all answered (empty)', url: 'venues.plansy.app/saffron-yard/reviews' }, () => vPage('venue-reviews', 'Reviews', REV_SUB, '',
  `${flush(`<div class="o-ch">${revChips(1, 0)}</div>${emptyState({ icon: 'check-circle', title: 'All caught up', body: 'Every take has a reply. New ones show here, and we tell you on WhatsApp once a day at most.', action: ghost('See all 212', { go: 'venue-reviews' }) })}`, 'align-self:start')}<div class="stack-4">${ratingCard()}</div>`, 'grid-template-columns:1fr 340px;gap:24px', { counts: { ...VCOUNT, reviews: 0 } }));
desk('venue-reviews-error', { group: 'ops', name: 'Venue: reviews, reply not posted (error)', url: 'venues.plansy.app/saffron-yard/reviews' }, () => vPage('venue-reviews', 'Reviews', REV_SUB, '',
  `${flush(`<div class="o-ch">${revChips(1, 2)}</div>
    ${take({ who: 'Halima', nm: 'Halima A.', s: 3, b: 'receipt', when: '3 days ago', crit: 'Food 4 · Service 2 · Vibe 3 · Value 3', help: 4, sel: true, tx: 'Food was good but we waited 40 minutes for mains on a Thursday. Asked twice about halal chicken and got two different answers.',
      body: `<div class="mt-4">${field({ label: 'Your public reply', multiline: true, value: '<span class="o-wrap">Thank you Halima, and sorry about the wait. Call us on 07•• ••• ••• and we will make it up to you.</span>', error: "Phone numbers can't go in a public reply. Guests can message you from your page." })}
        <div class="row gap-2 mt-2"><span class="grow"></span>${plain('Not now')}${sm('Post reply', { icon: 'paper-plane-tilt', disabled: true })}</div></div>` })}`, 'align-self:start')}
  <div class="stack-4">${ratingCard()}</div>`, 'grid-template-columns:1fr 340px;gap:24px'));

/* =====================================================================
   V8: remove or correct. Takedown and correction requests from the venue, handled within 24 hours (docs/product/16).
   ===================================================================== */
const RM_SUB = 'Tell us what is wrong. We fix or remove it within 24 hours and tell you when it is done.';
const rmForm = (sent = false) => kitCard(`<div class="hl">${sent ? 'Request sent' : 'New request'}</div>${sent ? `<div class="mt-3">${callout({ icon: 'check-circle', tone: 'ok', title: 'Sent at 14:21. We answer within 24 hours.', body: 'We tell you on WhatsApp when it is done.' })}</div>` : ''}
  <div class="stack-2 mt-3">
    ${choice({ title: 'Remove an event', sub: "It isn't at your venue, or it's off", on: true })}
    ${choice({ title: 'Remove a photo or review excerpt', sub: 'Not yours, or used without consent' })}
    ${choice({ title: 'Stop reading a page of yours', sub: 'Your website or Instagram; we keep only what you type here' })}
    ${choice({ title: "This isn't my venue", sub: "We'll take the claim back and check" })}
  </div>
  <div class="stack-3 mt-4">
    ${field({ label: 'Which event', value: sent ? '' : 'Afro Night · Sat 13 Dec · listed at Saffron Yard', trailing: I('caret-up-down'), size: 'sm' })}
    ${field({ label: "What's wrong", multiline: true, value: sent ? '' : '<span class="o-wrap">This is at Lantern House next door, not us. Guests keep calling to book it.</span>' })}
  </div>
  <div class="mt-4">${sent ? btn('Send request', { size: 'md', icon: 'paper-plane-tilt', disabled: true }) : btn('Send request', { size: 'md', icon: 'paper-plane-tilt', go: 'venue-remove-sent' })}</div>
  <div class="cp mu mt-2">Your own facts (hours, phone, price) you can fix yourself in ${`<span class="pt" data-go="venue-listing">Listing</span>`}; they go live at once.</div>`);
const removeMain = (sent = false) => vPage('venue-remove', 'Remove or correct', RM_SUB, '',
  `${rmForm(sent)}
  ${flush(`${head('Your requests', '', 'Every request gets an answer, logged with its time')}
    ${widths([0, 120, 170], table({ cols: [['Request'], ['Sent'], ['Status']], sel: 0, rows: [
      ...(sent ? [[two('Remove “Afro Night” event', "At Lantern House, not here"), '<span class="tnum">Today 14:21</span>', `${statusText('In progress', { tone: 'pri', dot: true })}<span class="s tnum">23h 59m left</span>`]] : []),
      [two('Hours wrong in the data partner feed', 'Sunday shown as closed'), '<span class="tnum">Today 11:40</span>', `${statusText('In progress', { tone: 'pri', dot: true })}<span class="s tnum">21h 20m left</span>`],
      [two('Remove an old photo', 'Cover photo from 2019'), '<span class="tnum">28 Nov</span>', `${statusText('Removed', { tone: 'ok', icon: 'check-circle' })}<span class="s">in 3h 10m</span>`],
      [two('Remove “Ladies night” event', "Wasn't ours"), '<span class="tnum">24 Nov</span>', `${statusText('Removed', { tone: 'ok', icon: 'check-circle' })}<span class="s">in 40 min</span>`],
    ] }))}
    ${foot(`<span class="fn mu grow">Not happy with an answer? Reply to our WhatsApp and a person reads it the same day.</span>`)}`, 'align-self:start')}`, 'grid-template-columns:1fr 1fr;gap:24px;align-items:start', { rf: 'venue-remove-loading' });
desk('venue-remove', { group: 'ops', name: 'Venue: remove or correct (V8)', url: 'venues.plansy.app/saffron-yard/remove' }, () => removeMain());
desk('venue-remove-sent', { group: 'ops', name: 'Venue: remove or correct, request sent', url: 'venues.plansy.app/saffron-yard/remove' }, () => removeMain(true));
desk('venue-remove-loading', { group: 'ops', name: 'Venue: remove or correct (loading)', url: 'venues.plansy.app/saffron-yard/remove' }, () => vPage('venue-remove', 'Remove or correct', RM_SUB, '', `${rmForm()}${skelTable(3, 'Your requests')}`, 'grid-template-columns:1fr 1fr;gap:24px;align-items:start'));
desk('venue-remove-empty', { group: 'ops', name: 'Venue: remove or correct, no requests (empty)', url: 'venues.plansy.app/saffron-yard/remove' }, () => vPage('venue-remove', 'Remove or correct', RM_SUB, '', `${rmForm()}${emptyCard({ icon: 'flag', title: 'No requests yet', body: 'Anything you send shows here with a 24-hour clock, and we tell you on WhatsApp when it is done.' })}`, 'grid-template-columns:1fr 1fr;gap:24px;align-items:start', { fresh: true }));
desk('venue-remove-error', { group: 'ops', name: 'Venue: remove or correct, not sent (error)', url: 'venues.plansy.app/saffron-yard/remove' }, () => vPage('venue-remove', 'Remove or correct', RM_SUB, '', `<div class="stack-4">${callout({ icon: 'wifi-slash', tone: 'wn', title: 'Your request is not sent yet', body: "We couldn't reach Plansy. It is kept on this page; nothing is lost.", action: sm('Send again', { kind: 'tinted', icon: 'arrow-clockwise', go: 'venue-remove-sent' }) })}${rmForm()}</div>${errorCard({ title: "Couldn't load your requests", body: 'Requests you sent are safe and still on the 24-hour clock.' })}`, 'grid-template-columns:1fr 1fr;gap:24px;align-items:start'));

/* =====================================================================
   X1: verification queue. Urgency first, source in the middle, extracted fields on the right.
   ===================================================================== */
const QUEUE = [
  ['Afro House Sundowner', 'Event · Lantern House · Sat 6 Dec', 'S2 · Claimed venue Instagram', .78, '1h 12m left', 'er', true],
  ['Comedy Night: Laugh Lab', 'Event · Kanzi Rooftop · tonight', 'S1 · Poster sent on WhatsApp', .71, '1h 40m left', 'er'],
  ['Jazz on the Terrace', 'Event · Mercato Verde · tonight', 'S5 · Ticketing page', .84, '2h 05m left', 'wn'],
  ['Salsa social', 'Event · Ember & Ash · Sat 6 Dec', 'S6 · Venue website', .66, '3h 30m left', 'wn'],
  ["Kiko's Kitchen closing?", 'Closure · always a person', 'S7 + a guest report', .62, 'Today', ''],
  ['Bean & Bloom, Karen', 'New venue · always a person', 'Overture + Instagram', .74, 'Today', ''],
  ['Nairobi Fintech Summit', 'Business event · new domain', 'S10 · Web search', .61, 'Today', ''],
  ['Ember & Ash new menu', 'Venue change', 'S6 · Venue website', .88, 'Today', ''],
];
const qList = (rows = QUEUE, on = 0, total = 38) => flush(`<div class="o-ch"><div class="row gap-2">${chip('All', { size: 'sm', count: total, on: true })}${chip('Next 48h', { size: 'sm', count: 9 })}</div><span class="grow"></span>${menuBtn('Type')}</div>
  <div class="o-scroll grow">${rows.map(([t, m, s, c, due, k], i) => `<div class="o-row ${i === on ? 'on' : ''}"><div class="o-t">${t}</div><div class="o-r">${statusText(due, { tone: k, icon: k ? 'timer' : '' })}</div><div class="o-m">${m}</div><div class="o-r cp mu">conf. ${c.toFixed(2)}</div><div class="o-m o-wide">${s}</div></div>`).join('')}</div>
  ${foot(`<span class="fn mu grow">${rows.length} of ${total} · urgent first</span>${plain('Load more', { go: 'admin-queue-loading' })}`)}`, 'display:flex;flex-direction:column;min-height:0');
const QSUB = '38 waiting · events in the next 48 hours first · target 2 hours';
/* the two items the storyline walks through: the open one, and the next one after Approve */
const QITEMS = {
  afro: { thumb: 'lantern', handle: 'lanternhouse.nbi', where: 'Claimed venue · shared through the venue page · today 14:12', img: 'sundowner', tag: ['S2 · Low risk', 'ok'], overall: .78, own: 'Lantern House on Instagram',
    post: `<mark class="o-ev">AFRO HOUSE SUNDOWNER</mark><span class="o-evn">1</span> is back. This <mark class="o-ev">Saturday 6th Dec</mark><span class="o-evn">2</span>, rooftop from <mark class="o-ev">4pm</mark><span class="o-evn">3</span> <mark class="o-ev low">till late</mark><span class="o-evn">4</span> with DJ Kali and friends. <mark class="o-ev">Early bird 1,500 / gate 2,000</mark><span class="o-evn">5</span>. Tickets: <mark class="o-ev">link in bio (Quicket)</mark><span class="o-evn">6</span>.`,
    also: [['ticket', 'S5 · Quicket page', 'conf. 0.90'], ['users', 'S11 · 3 people asked about it', '']],
    fields: [['Title', 'Afro House Sundowner', 1, .96], ['Venue', `Lantern House ${seal()}`, '', .99], ['Date', 'Sat 6 Dec 2026', 2, .95], ['Starts', '16:00', 3, .93], ['Ends', 'Not stated: “till late”', 4, .41], ['Price', 'KSh 1,500 early · 2,000 gate', 5, .90], ['Tickets', 'quicket.co.ke/events/afro-house…', 6, .92], ['Category', 'Music · Afro house · 18+', '', .82]],
    note: callout({ icon: 'copy', tone: 'wn', title: 'Possible series', body: 'Afro House Sundowner, Sat 29 Nov, same venue.', action: sm('Merge into the series', { kind: 'tinted' }) }),
    why: 'A person checks this because the overall score is between 0.60 and 0.90 and the end time is weak. Set an end time, or keep “till late”.' },
  comedy: { thumb: 'kanzi', handle: 'Poster sent on WhatsApp', where: 'Submitted by the venue · today 17:40', img: 'kanzi', tag: ['S1 · Low risk', 'ok'], overall: .71, own: 'Kanzi Rooftop (sent by the venue)',
    post: `<mark class="o-ev">COMEDY NIGHT: LAUGH LAB</mark><span class="o-evn">1</span> returns <mark class="o-ev">tonight</mark><span class="o-evn">2</span>. Doors <mark class="o-ev">8pm</mark><span class="o-evn">3</span>, show till <mark class="o-ev low">10:30 or so</mark><span class="o-evn">4</span>. <mark class="o-ev">KSh 1,000 at the door</mark><span class="o-evn">5</span>. Tables on the terrace, book on WhatsApp.`,
    also: [['users', 'S11 · 5 people asked about it', '']],
    fields: [['Title', 'Comedy Night: Laugh Lab', 1, .94], ['Venue', `Kanzi Rooftop ${seal()}`, '', .99], ['Date', 'Fri 5 Dec 2026', 2, .92], ['Starts', '20:00', 3, .90], ['Ends', '22:30 (“or so”)', 4, .58], ['Price', 'KSh 1,000 at the door', 5, .88], ['Tickets', 'Pay at the door', '', .70], ['Category', 'Comedy · 18+', '', .80]],
    note: callout({ icon: 'info', body: 'Tonight: it goes live as soon as you approve. Kanzi Rooftop is a claimed venue.' }),
    why: 'A person checks this because the overall score is between 0.60 and 0.90 and the end time is weak. Confirm the end time with the venue, or keep “or so”.' },
};
const qPanes = (D, nextGo = '') => `${flush(`${head('Source', `${tag(D.tag[0], D.tag[1])}${plain('Original', { iconAfter: 'arrow-square-out' })}`)}
    <div class="o-cb grow o-scroll">
      <div class="row gap-3">${thumb(D.thumb)}<div class="grow"><div class="fn-em">${D.handle}</div><div class="cp mu">${D.where}</div></div></div>
      <div class="mt-3">${ph(D.img, { w: 520, h: 280, cls: 'r-lg', style: 'height:240px' })}</div>
      <div class="sb mt-3">${D.post}</div>
      ${hr()}
      <div class="fn-em">Also seen on</div>
      <div class="stack-1 mt-2 fn">${D.also.map(([ic, t, c]) => `<div class="row gap-2">${I(ic, 'mu')}<span class="grow">${t}</span>${c ? `<span class="cp mu tnum">${c}</span>` : ''}</div>`).join('')}</div>
      <div class="mt-3">${callout({ icon: 'copyright', body: `We store the facts and the link, not the photo or caption. Credit: ${D.own}.` })}</div>
    </div>`, 'display:flex;flex-direction:column;min-height:0')}
  ${flush(`${head('What we extracted', `<span class="cp mu">Overall</span><div style="width:56px">${barProgress(D.overall, '', { tone: 'wn', size: 'md' })}</div><span class="fn-em tnum">${D.overall.toFixed(2)}</span>`)}
    <div class="o-cb grow">
      ${D.fields.map(([l, v, e, c]) => `<div class="o-dl"><span class="o-lab">${l}</span><span class="o-val ${c < .6 ? 'weak' : ''} ${l === 'Ends' ? 'hov' : ''}"><span class="ell">${v}</span>${e ? `<span class="o-evn">${e}</span>` : ''}${I('pencil-simple', 'o-pen')}</span><span class="cp tnum ${c < .6 ? 'er semi' : 'mu'}">${c.toFixed(2)}</span></div>`).join('')}
      <div class="mt-3">${D.note}</div>
      <div class="cp mu mt-3">${D.why}</div>
      <div class="row gap-3 cp mu mt-3">${[['A', 'approve'], ['E', 'edit'], ['M', 'merge'], ['R', 'reject']].map(([k, t]) => `<span class="row gap-1">${kbd(k)}${t}</span>`).join('')}</div>
    </div>
    ${foot(`${sm('Approve', { icon: 'check', go: nextGo })}${sm('Edit', { kind: 'tinted' })}${sm('Merge', { kind: 'tinted' })}<span class="grow"></span>${sm('Reject', { kind: 'danger', go: nextGo })}`)}`, 'display:flex;flex-direction:column;min-height:0')}`;
desk('admin-queue', { group: 'ops', name: 'Admin: verification queue (X1)', url: 'admin.plansy.app/queue' }, () => aPage('admin-queue', 'Verification queue', QSUB,
  `${qList()}${qPanes(QITEMS.afro, 'admin-queue-next')}`, 'grid-template-columns:300px 1fr 440px;gap:16px', { rf: 'admin-queue-loading' }));
desk('admin-queue-next', { group: 'ops', name: 'Admin: verification queue, next item after Approve', url: 'admin.plansy.app/queue' }, () => aPage('admin-queue', 'Verification queue', '37 waiting · events in the next 48 hours first · target 2 hours',
  `${qList(QUEUE.slice(1), 0, 37)}${qPanes(QITEMS.comedy, 'admin-queue-empty')}`, 'grid-template-columns:300px 1fr 440px;gap:16px', { counts: { ...ACOUNT, queue: [0, 37] }, rf: 'admin-queue-loading' }));

desk('admin-queue-loading', { group: 'ops', name: 'Admin: verification queue (loading)', url: 'admin.plansy.app/queue' }, () => aPage('admin-queue', 'Verification queue', QSUB,
  `${flush(`<div class="o-ch"><div class="row gap-2">${chip('All', { size: 'sm', on: true })}${chip('Next 48h', { size: 'sm' })}</div></div>${skeleton('row', { n: 8 })}`, 'align-self:start')}${kitCard(`${skeleton('text')}<span class="skel ph mt-3" style="height:240px"></span>${skeleton('text')}`, { style: 'align-self:start' })}${kitCard(skeleton('text'), { style: 'align-self:start' })}`, 'grid-template-columns:300px 1fr 440px;gap:16px'));
desk('admin-queue-empty', { group: 'ops', name: 'Admin: verification queue, clear (empty)', url: 'admin.plansy.app/queue' }, () => aPage('admin-queue', 'Verification queue', '0 waiting · target 2 hours',
  `${emptyCard({ icon: 'check-circle', title: 'Queue clear', body: 'Nothing waits for a person. 46 items checked today, the slowest in 1h 20m. New items land here in urgency order.', action: ghost('See what was approved today', { go: 'admin-queue' }) })}
  ${kitCard(`<div class="hl">While it's quiet</div><div class="stack-2 mt-3 fn"><div class="row gap-2">${I('seal-check', 'mu')}<span class="grow">Venue claims waiting</span>${countBadge(6, 'neutral')}</div><div class="row gap-2">${I('shield-warning', 'mu')}<span class="grow">Moderation reports</span>${countBadge(11, 'neutral')}</div></div>`, { style: 'align-self:start' })}`, 'grid-template-columns:1fr 340px;gap:16px', { counts: { ...ACOUNT, queue: [0, 0] } }));
desk('admin-queue-error', { group: 'ops', name: 'Admin: verification queue, source gone (error)', url: 'admin.plansy.app/queue' }, () => aPage('admin-queue', 'Verification queue', QSUB,
  `${qList()}${flush(`${head('Source', tag('S2 · Low risk', 'ok'))}<div class="o-cb">${errorState({ icon: 'link-break', title: 'The post is gone', body: 'lanternhouse.nbi removed it at 14:31. We keep only facts we already had, so approve them from another source or reject.', retry: 'Check again' })}</div>`, 'align-self:start')}
  ${flush(`${head('What we extracted')}<div class="o-cb">${callout({ icon: 'info', body: 'Fields from a removed post stay on hold until another source confirms them. S5 (Quicket) still shows the event.' })}</div>${foot(`${sm('Approve from S5', { icon: 'check', go: 'admin-queue-next' })}${sm('Reject', { kind: 'danger', go: 'admin-queue-next' })}`)}`, 'align-self:start')}`, 'grid-template-columns:300px 1fr 440px;gap:16px'));

/* =====================================================================
   X6: takedowns. A 24-hour clock each; elapsed time fills the bar. Finish only when every step is done.
   ===================================================================== */
const TDS = [
  ['Remove my review text', 'Google Maps reviewer · email', 'Review excerpt on Ember & Ash', 'S7 · data vendor', 21.8, 'Mercy', ['In progress', 'pri'], true],
  ['This isn’t our photo', "Kiko's Kitchen owner · WhatsApp", "Cover photo on Kiko's Kitchen", 'S6 · venue website', 17.3, 'Faith', ['New', '']],
  ['Never read my page', 'Kanzi Rooftop · email', 'Opt-out: 14 items', 'S6 · venue websites', 9.1, 'Joseph', ['New', '']],
  ['Event cancelled, take it down', 'Promoter · Remove link', 'Jazz on the Terrace, 12 Dec', 'S5 · ticketing page', 3.5, '', ['New', '']],
  ['Legal notice: listings use', 'Ticketing platform · email', '62 events from their pages', 'S5 · ticketing pages', 1.2, 'Founder', ['With the founder', '']],
];
const left = h => { const m = Math.round((24 - h) * 60); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m left`; };
const clock = h => { const k = 24 - h < 4 ? 'er' : 24 - h < 8 ? 'wn' : 'ink'; return `<div class="o-clock">${statusText(left(h), { tone: k === 'ink' ? '' : k, icon: 'timer' })}${barProgress(h / 24, '', { tone: k })}</div>`; };
const TSUB = 'Every request is removed or corrected within 24 hours, logged, and answered.';
const tdStats = () => stats([['5', 'open'], ['1', 'due in under 4 hours'], ['11', 'closed this week'], ['3h 40m', 'median time to close'], ['0', 'missed the 24 hours since beta']], { tiles: true });
const tdList = (rows = TDS, sel = 0, open = 5) => flush(`<div class="o-ch"><div class="row gap-2">${chip('Open', { size: 'sm', count: open, on: true })}${chip('Closed', { size: 'sm', count: 48 })}${chip('Opt-outs', { size: 'sm', count: 9 })}</div><span class="grow"></span>${menuBtn('Time left')}</div>
  ${widths([0, 220, 150, 130], table({ cols: [['Request'], ['Item and source'], ['Clock'], ['Status']], sel, rows: rows.map(([r, from, item, s, h, own, [st, k]]) => [two(`<div class="ell">${r}</div>`, `<span class="ell" style="display:block">${from}</span>`), `<div class="ell" title="${item}">${item}</div><span class="s ell">${s}</span>`, clock(h), `${statusText(st, { tone: k, dot: true })}<span class="s">${own || 'Unassigned'}</span>`]) })).replace('<table class="tbl">', '<table class="tbl" style="table-layout:fixed">')}`, 'align-self:start');
const STEPS = [['Hide the excerpt now', 'Mercy · 10:02', 'done'], ['Remove from search, feeds and cache', 'Purge job · 10:04', 'done'], ['Block this review ID from future vendor pulls', 'Next', 'now'], ['Reply to the requester', 'Template: “Removed within 24 hours”', ''], ['Close and log', '', '']];
const tdDetail = (stepErr = false, done = 2) => flush(`${head('Remove my review text', statusText(done === 2 ? '2h 12m left' : '2h 09m left', { tone: 'er', icon: 'timer' }))}
  <div class="o-cb">
    ${callout({ icon: 'quotes', title: 'From the requester, 16:24 yesterday', body: '“A review I wrote on Google Maps shows on your app under Ember & Ash. I didn\'t agree to this. Please remove it.”' })}
    <div class="row gap-3 mt-4">${thumb('ember')}<div class="grow"><div class="fn-em">Ember & Ash</div><div class="cp mu">1 Google Maps excerpt · vendor pull of 1 Nov</div></div>${tag('Hidden', { tone: 'ok', icon: 'eye-slash', size: 'sm' })}</div>
    <div class="row between mt-4"><span class="fn-em">Steps</span><span class="cp mu tnum">${done} of 5 done</span></div>
    ${STEPS.map(([t, sub, d], i) => { const dn = i < done, nw = i === done; const note = i === 2 && dn ? 'Mercy · 10:09' : sub; return `<div class="o-dl" style="grid-template-columns:24px 1fr auto">${stepErr && i === 1 ? `<span class="er">${IF('warning-circle')}</span>` : check(dn, { done: true })}<div><div class="fn ${nw ? 'semi' : ''}">${t}</div>${stepErr && i === 1 ? `<div class="cp er">Purge job failed at 10:04: cache node timed out</div>` : note ? `<div class="cp mu">${note}</div>` : ''}</div></div>`; }).join('')}
    <div class="mt-4">${stepErr ? btn('Run the purge again', { size: 'md', icon: 'arrow-clockwise', go: 'admin-takedowns' }) : done === 2 ? btn('Block this review ID', { size: 'md', icon: 'prohibit', go: 'admin-takedowns-step3' }) : btn('Reply to the requester', { size: 'md', icon: 'paper-plane-tilt', go: 'admin-takedowns-closed' })}</div>
    <div class="row gap-2 mt-2">${sm('Finish and reply', { kind: 'tinted', icon: 'paper-plane-tilt', disabled: true })}<span class="grow"></span>${ghost('Escalate', { icon: 'arrow-up-right' })}</div>
    <div class="cp mu mt-1">Finish and reply unlocks when all 5 steps are done.</div>
    <div class="cp mu mt-3">Legal notices go to the founder the same day. A source-wide purge is ready within 24 hours.</div>
  </div>`, 'align-self:start');
desk('admin-takedowns', { group: 'ops', name: 'Admin: takedowns, 24-hour clock (X6)', url: 'admin.plansy.app/takedowns' }, () => aPage('admin-takedowns', 'Takedowns', TSUB,
  `<div class="stack-4">${tdStats()}<div style="display:grid;grid-template-columns:1fr 380px;gap:16px">${tdList()}${tdDetail()}</div></div>`, '', { rf: 'admin-takedowns-loading' }));
desk('admin-takedowns-step3', { group: 'ops', name: 'Admin: takedowns, review ID blocked (step 3 done)', url: 'admin.plansy.app/takedowns' }, () => aPage('admin-takedowns', 'Takedowns', TSUB,
  `<div class="stack-4">${tdStats()}<div style="display:grid;grid-template-columns:1fr 380px;gap:16px">${tdList()}${tdDetail(false, 3)}</div></div>`, '', { rf: 'admin-takedowns-loading' }));
desk('admin-takedowns-closed', { group: 'ops', name: 'Admin: takedowns, closed in time', url: 'admin.plansy.app/takedowns' }, () => aPage('admin-takedowns', 'Takedowns', TSUB,
  `<div class="stack-4">${stats([['4', 'open'], ['1', 'due in under 4 hours'], ['12', 'closed this week'], ['3h 40m', 'median time to close'], ['0', 'missed the 24 hours since beta']], { tiles: true })}<div style="display:grid;grid-template-columns:1fr 380px;gap:16px">${tdList(TDS.slice(1), -1, 4)}${kitCard(`<div class="row gap-3"><span class="o-num done">${IB('check')}</span><div class="hl">Closed in 21h 50m</div></div><div class="fn mu mt-2">Remove my review text · Ember & Ash. Reply sent to the requester at 10:12, logged with the five steps.</div><div class="mt-4">${btn('Open the next request', { size: 'md', iconAfter: 'arrow-right', go: 'admin-takedowns' })}</div>`, { style: 'align-self:start' })}</div></div>`, '', { counts: { ...ACOUNT, td: [1, 4] }, rf: 'admin-takedowns-loading' }));
desk('admin-takedowns-loading', { group: 'ops', name: 'Admin: takedowns (loading)', url: 'admin.plansy.app/takedowns' }, () => aPage('admin-takedowns', 'Takedowns', TSUB,
  `<div class="stack-4">${tdStats()}<div style="display:grid;grid-template-columns:1fr 380px;gap:16px;align-items:start">${skelTable(5)}${kitCard(skeleton('text'))}</div></div>`));
desk('admin-takedowns-empty', { group: 'ops', name: 'Admin: takedowns, none open (empty)', url: 'admin.plansy.app/takedowns' }, () => aPage('admin-takedowns', 'Takedowns', TSUB,
  `<div class="stack-4">${stats([['0', 'open'], ['0', 'due in under 4 hours'], ['11', 'closed this week'], ['3h 40m', 'median time to close'], ['0', 'missed the 24 hours since beta']], { tiles: true })}${flush(`<div class="o-ch"><div class="row gap-2">${chip('Open', { size: 'sm', count: 0, on: true })}${chip('Closed', { size: 'sm', count: 48 })}</div></div>${emptyState({ icon: 'flag', title: 'No open takedowns', body: 'Every request this week was closed inside 24 hours. New ones arrive here with their clock already running.', action: ghost('See closed requests', { go: 'admin-takedowns-closed' }) })}`)}</div>`, '', { counts: { ...ACOUNT, td: [0, 0] } }));
desk('admin-takedowns-error', { group: 'ops', name: 'Admin: takedowns, purge failed (error)', url: 'admin.plansy.app/takedowns' }, () => aPage('admin-takedowns', 'Takedowns', TSUB,
  `<div class="stack-4">${tdStats()}<div style="display:grid;grid-template-columns:1fr 380px;gap:16px">${tdList()}${tdDetail(true)}</div></div>`));

/* =====================================================================
   X8: bookings desk. Every hold with its confirm-by time (K7), alarm 15 minutes before; stuck bookings; call script.
   Desk hours (K24): Thu–Sun 10:00–21:00. Now: Fri 5 Dec, 19:52.
   ===================================================================== */
const HOLDS = [
  ['Lantern House', "Sat 8:00pm · 8 · Wanjiru", 'Confirm by 20:10 tonight', 'Alarm in 3 min', 'wn'],
  ['Ember & Ash', 'Sun 7:30pm · 4 · Brian', 'Confirm by Sat 18:00', 'Alarm Sat 17:45', ''],
];
const STUCK = [
  ['Kanzi Rooftop', 'Tonight 8:00pm · 6 · Achieng', 'No reply to request or reminder', '50 min', 'er', true],
  ['Ember & Ash', 'Tonight 9:00pm · 4 · Brian', 'Two reminders, no reply', '38 min', 'er'],
  ['Mercato Verde', 'Sat 1:00pm · 9 · Otieno', 'Said no, offered no other time', '18 min', ''],
  ['Bean & Bloom', 'Sun 10:30am · 3 · Zara', 'Number is not on WhatsApp', '6 min', ''],
];
const DSUB = '4 stuck · 2 holds · 63 sent today, 57 confirmed by venues';
const holdsCard = () => flush(`${head('Holds', `<span class="cp mu">alarm 15 min before</span>`)}
  ${HOLDS.map(([v, m, k7, al, k]) => `<div class="o-row"><div class="o-t">${v}</div><div class="o-r">${statusText(al, { tone: k, icon: k ? 'alarm' : '' })}</div><div class="o-m o-wide">${m}</div><div class="o-m o-wide tnum">${k7}</div></div>`).join('')}`);
const stuckCard = (rows = STUCK) => flush(`${head('Stuck', `<span class="cp mu">longest wait first</span>`)}
  ${rows.map(([v, m, why, wait, k, on]) => `<div class="o-row ${on ? 'on' : ''}"><div class="o-t">${v}</div><div class="o-r">${statusText(wait, { tone: k, icon: 'hourglass-medium' })}</div><div class="o-m o-wide">${m}</div><div class="o-m o-wide">${why}</div></div>`).join('')}`);
const deskLeft = (stuck = STUCK) => `<div class="stack-3" style="min-height:0">${holdsCard()}${stuckCard(stuck)}<div class="cp mu">${I('voicemail')} Desk line read Wed 10:00 (closed day) · 2 messages, both answered</div></div>`;
const deskRight = () => `<div class="stack-3">
  ${kitCard(`<div class="hl">Achieng's group</div><div class="row gap-2 mt-2">${avStack(['Achieng', 'Nia', 'Liam', 'Otieno', 'Dev'], 28)}<span class="fn mu">+1 guest</span></div>
    <div class="fn mu mt-2">Last told 19:32. Next update due by 20:05.</div>
    <div class="o-wa mt-3"><div class="o-b me"><div class="o-who">Plansy, to the group</div>Kanzi hasn't replied yet, so someone from our team is calling them now. You'll hear by 20:05.<span class="o-tm">draft</span></div></div>
    <div class="mt-3">${btn('Send update to group', { kind: 'tinted', size: 'md', icon: 'paper-plane-tilt', go: 'admin-desk-resolved' })}</div>`)}
  ${kitCard(`<div class="hl">If Kanzi says no</div><div class="stack-3 mt-3">${[['lantern', 'Lantern House', '2nd in the vote · replies in 10 min'], ['skyline', 'Skyline Terrace', 'Fits 6 at 8pm · walk-in likely']].map(([p, n, m]) => `<div class="row gap-3">${thumb(p)}<div class="grow"><div class="fn-em">${n}</div><div class="cp mu">${m}</div></div>${plain('Ask')}</div>`).join('')}</div>`)}
  ${kitCard(`<div class="fn-em">Angry guest or a dispute?</div><div class="cp mu">Joseph, senior, on until 21:00</div><div class="mt-3">${btn('Hand over to Joseph', { kind: 'ghost', size: 'sm', full: true, icon: 'user-switch' })}</div>`, { pad: 'dense' })}
</div>`;
const deskHead = (extra = '') => `<div class="o-ch">${thumb('kanzi')}<div class="grow"><div class="hl ell">Kanzi Rooftop</div><div class="fn mu ell">Tonight 8:00pm · 6 people</div></div>${extra}</div>`;
desk('admin-desk', { group: 'ops', name: 'Admin: bookings desk (X8)', url: 'admin.plansy.app/desk' }, () => aPage('admin-desk', 'Bookings desk', DSUB,
  `${deskLeft()}
  ${flush(`${deskHead(ghost('Give back to Tilly', { icon: 'sparkle' }))}
    <div class="o-cb grow" style="display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:stretch">
      <div style="display:flex;flex-direction:column">
        <div class="fn-em mb-2">What happened</div>
        <div class="fn mu mb-3">Achieng's group · picked by vote · 2 vegetarian, terrace if possible</div>
        <div class="o-tl">${[['18:58', 'pri', 'Group vote closed: Kanzi Rooftop, 5 of 6'], ['19:02', 'pri', 'Tilly sent the request on WhatsApp'], ['19:17', 'wn', 'Reminder sent. Delivered, not read'], ['19:32', 'wn', 'Group told “still waiting on Kanzi”'], ['19:49', 'er', 'No reply after 47 min · moved to the desk'], ['19:50', 'ok', 'Faith took it over · Tilly paused here']].map(([t, k, s]) => `<div class="o-e k-${k}"><span class="o-at">${t}</span><span class="o-pt"></span><span>${s}</span></div>`).join('')}</div>
        <div class="o-pin"><div class="fn-em">Venue contact</div>
        ${[['Manager', '<span class="tnum">+254 7•• ••• 208</span>', 'checked 12 Nov'], ['Front desk', '<span class="tnum">+254 2•• ••• 650</span>', ''], ['Messages', 'Said yes to WhatsApp requests', '22 Oct']].map(([l, v, s]) => `<div class="o-dl" style="grid-template-columns:80px 1fr"><span class="o-lab">${l}</span><div><div class="fn" style="white-space:nowrap">${v}</div>${s ? `<div class="cp mu">${s}</div>` : ''}</div></div>`).join('')}
        <div class="cp mu mt-2">Usually replies in 25 min · answered 38 of 41 requests</div></div>
      </div>
      <div style="display:flex;flex-direction:column">
        <div class="row between mb-2"><span class="fn-em">Call script</span><span class="cp mu">about 1 minute</span></div>
        <div class="o-script" style="flex:1"><div class="sb">“Hello, this is Faith from Plansy. We sent you a WhatsApp booking for <b>6 people tonight at 8pm</b>, name <b>Achieng</b>. Can you take them?”</div>
          <div class="stack-2 mt-3 fn t-2"><div><b class="strong">If yes:</b> ask for the table or area, note a terrace seat, then tap Mark confirmed.</div><div><b class="strong">If full:</b> ask for the nearest time tonight (7:30–9:30pm), then tap Offer a new time.</div><div><b class="strong">If they ask about money:</b> “Plansy charges you nothing. No deposit.”</div><div><b class="strong">No answer twice:</b> offer the group their second pick.</div></div></div>
      </div>
    </div>
    ${foot(`${sm('Call venue', { icon: 'phone-call', go: 'admin-desk-error' })}${sm('Mark confirmed', { kind: 'tinted', icon: 'check', go: 'admin-desk-resolved' })}${sm('Offer a new time', { kind: 'tinted', icon: 'clock', go: 'admin-desk-resolved' })}`)}`, 'display:flex;flex-direction:column;min-height:0')}
  ${deskRight()}`, 'grid-template-columns:280px 1fr 280px;gap:16px', { rf: 'admin-desk-loading' }));
desk('admin-desk-resolved', { group: 'ops', name: 'Admin: bookings desk, venue confirmed', url: 'admin.plansy.app/desk' }, () => aPage('admin-desk', 'Bookings desk', '3 stuck · 2 holds · 63 sent today, 58 confirmed by venues',
  `${deskLeft(STUCK.slice(1))}
  ${flush(`${deskHead(tag('Confirmed', 'ok'))}
    <div class="o-cb grow">
      <div class="row gap-3"><span class="o-num done">${IB('check')}</span><div class="hl">Kanzi Rooftop took them at 8:00pm</div></div>
      <div class="fn mu mt-2">Table 6 on the terrace for 6 people, name Achieng. Confirmed by phone at 20:03; Faith logged it.</div>
      <div class="o-wa mt-4"><div class="o-b me"><div class="o-who">Plansy, to the group</div>Kanzi Rooftop confirmed: tonight 8:00pm, 6 people, terrace. No deposit. Enjoy!<span class="o-tm">20:04 · delivered</span></div></div>
      <div class="cp mu mt-3">The group was told. Tilly sends the directions and the 7pm reminder as usual.</div>
    </div>
    ${foot(`${sm('Next stuck booking', { iconAfter: 'arrow-right', go: 'admin-desk' })}${ghost('Give back to Tilly', { icon: 'sparkle' })}`)}`, 'align-self:start')}
  ${kitCard(`<div class="hl">Next up</div><div class="fn mu mt-1">Ember & Ash · tonight 9:00pm · 4 · Brian. Two reminders, no reply for 38 min.</div>`, { style: 'align-self:start' })}`, 'grid-template-columns:280px 1fr 280px;gap:16px', { counts: { ...ACOUNT, desk: [1, 3] }, rf: 'admin-desk-loading' }));

desk('admin-desk-loading', { group: 'ops', name: 'Admin: bookings desk (loading)', url: 'admin.plansy.app/desk' }, () => aPage('admin-desk', 'Bookings desk', DSUB,
  `<div class="stack-3">${skelTable(3, 'Holds')}${skelTable(4, 'Stuck')}</div>${kitCard(`${skeleton('text')}${skeleton('text')}`, { style: 'align-self:start' })}${skelSide()}`, 'grid-template-columns:280px 1fr 280px;gap:16px;align-items:start'));
desk('admin-desk-empty', { group: 'ops', name: 'Admin: bookings desk, nothing stuck (empty)', url: 'admin.plansy.app/desk' }, () => aPage('admin-desk', 'Bookings desk', '0 stuck · 2 holds · 63 sent today, 61 confirmed by venues',
  `<div class="stack-3">${holdsCard()}${flush(`${head('Stuck')}${inlineEmpty('Nothing stuck. Venues are replying in about 12 min.', { icon: 'check-circle' })}`)}</div>
  ${emptyCard({ icon: 'headset', title: 'Nothing needs a person', body: 'Tilly is handling every booking. The next hold alarm rings at 19:55 for Lantern House; it opens here by itself.', action: ghost('Open the agent log', {}) })}<div></div>`, 'grid-template-columns:280px 1fr 280px;gap:16px', { counts: { ...ACOUNT, desk: [0, 0] } }));
desk('admin-desk-error', { group: 'ops', name: 'Admin: bookings desk, call failed (error)', url: 'admin.plansy.app/desk' }, () => aPage('admin-desk', 'Bookings desk', DSUB,
  `${deskLeft()}
  ${flush(`${deskHead(tillyText('Tilly paused', 'pause'))}
    <div class="o-cb">${errorState({ icon: 'phone-x', title: "The call didn't connect", body: 'The manager line rang out twice (19:53, 19:55). Try the front desk, or offer the group their second pick.', retry: '' })}
      <div class="row gap-2" style="justify-content:center">${sm('Call the front desk', { icon: 'phone-call', go: 'admin-desk-resolved' })}${sm('Offer Lantern House', { kind: 'tinted', go: 'admin-desk-resolved' })}</div></div>`, 'align-self:start')}
  ${deskRight()}`, 'grid-template-columns:280px 1fr 280px;gap:16px'));

/* =====================================================================
   X11: sources and switches. Licence class, risk, reliability, opt-outs, vendor and review-text switches.
   Purge lives in each row's menu: data lead only, with a typed reason and a confirm that names the item count.
   ===================================================================== */
const SRCS = [
  ['S1', 'Submissions', 'Promoters, venues, posters', 'Consented', 'Sent to us', ['Low', 'ok'], 1.0, '1,204', 0, 'Live', true],
  ['S2', 'Claimed venues', 'Venue page and their Instagram', 'Consented', 'Venue terms', ['Low', 'ok'], 1.0, '312', 0, 'Live', true],
  ['S4', 'Event markup', 'Venue and ticket pages', 'Facts only', 'robots.txt kept', ['Low–med', 'pri'], .9, '486', 1, '2h ago', true],
  ['S5', 'Ticketing pages', 'Quicket, Mookh, Luma…', 'Facts and link', 'robots.txt kept', ['Medium', 'wn'], .9, '742', 2, '40 min ago', true],
  ['S6', 'Venue websites', 'Hours, menus, events', 'Facts only', 'robots.txt kept', ['Medium', 'wn'], .73, '2,960', 3, '1h ago', true],
  ['OV', 'Overture Maps', 'Places, 18 Nov release', 'Open data', 'CDLA 2.0', ['Low', 'ok'], .82, '9,812', 0, '18 Nov', true],
  ['OSM', 'OpenStreetMap', 'Kenya, daily diff', 'Open data', 'ODbL, credit shown', ['Low', 'ok'], .80, '6,430', 0, '04:00', true],
  ['S7', 'Google Maps via vendor', 'Places, ratings, reviews', 'Not licensed', "Founder's risk", ['Med–high', 'er'], .78, '0', 0, 'Never', false],
  ['S8', 'Social pages via vendor', 'Instagram, Facebook', 'Not licensed', "Founder's risk", ['High', 'er'], .71, '0', 3, 'Never', false],
  ['S10', 'Web search', 'Gaps only', 'Facts only', 'Link back', ['Low–med', 'pri'], .5, '118', 0, 'FAIL', true],
  ['S11', 'User signals', 'Mentions, check-ins', 'Consented', 'In-app', ['Low', 'ok'], .4, '204', 0, 'Live', true],
];
const RELI_MIN = .6;
const reli = v => `<div class="row gap-2" style="justify-content:flex-end"><div style="width:40px">${barProgress(v, '', { tone: v < RELI_MIN ? 'er' : 'ink' })}</div><span class="tnum ${v < RELI_MIN ? 'er semi' : ''}">${v.toFixed(2)}</span></div>`;
const rowMenu = (who) => `<div class="o-menu">
  <div class="o-mi">${I('list-bullets')}View items</div><div class="o-mi">${I('pause')}Pause this source</div><div class="o-mi">${I('download-simple')}Export the log</div><div class="o-sep"></div>
  ${who === 'Wambui' ? `<div class="o-mi danger" data-go="admin-sources-purge">${I('trash')}Purge one site's items…</div>` : `<div class="o-mi dis">${I('lock-simple')}<span class="grow">Purge items…</span><span class="cp">Data lead only</span></div>`}</div>`;
const srcRows = (menuOn = 'S6', who = 'Faith') => SRCS.map(([id, n, d, lic, lic2, [risk, rk], rel, items, opt, last, on]) => [
  two(`<div class="ell">${n}</div>`, `<span class="ell" style="display:block"><b>${id}</b> · <span class="${rk === 'er' ? 'er semi' : ''}">${lic}</span>, ${lic2}</span>`), tag(risk, { tone: rk, size: 'sm' }), reli(rel), items, `<span class="${opt ? '' : 'mu'}">${opt}</span>`,
  last === 'FAIL' ? two(statusText('Failed 06:00', { tone: 'er', icon: 'warning-circle' }), '<span class="pt">Retry</span> · timed out') : `<span class="${on ? 'mu' : 'er'}">${last}</span>`,
  `<div class="row">${toggle(on, { size: 'sm' })}</div>`, `<div class="o-rel">${btn('', { kind: 'plain', size: 'sm', icon: 'dots-three', full: false })}${id === menuOn ? rowMenu(who) : ''}</div>`]);
const srcTable = (menuOn, who) => flush(`${head('Sources', `<div style="width:220px">${searchField({ placeholder: 'Filter sources', go: 'admin-sources-empty' })}</div>`, 'Each field stores its source, fetch date and licence class')}
  ${widths([0, 96, 104, 72, 76, 120, 60, 52], table({ cols: [['Source and licence'], ['Risk'], ['Reliability', 'n'], ['Items', 'n'], ['Opt-outs', 'n'], ['Last run'], ['On'], ['']], rows: srcRows(menuOn, who) })).replace('<table class="tbl">', '<table class="tbl" style="table-layout:fixed">')}
  ${foot(`<span class="cp mu grow">Reliability starts from the source type (claimed venue 1.0, user mention 0.4), moves with each verifier's correction, and shows red under ${RELI_MIN.toFixed(2)}. We never get past logins, CAPTCHAs or rate limits.</span>`)}`, 'align-self:start');
const srcSide = () => `<div class="stack-3">
  ${kitCard(`<div class="hl">Paid data vendors</div><div class="cp mu mt-1">Turning one on spends money and needs the founder's yes. Nothing paid until launch (decision 40).</div>
    ${[['Google Maps places and ratings', 'S7 · adapter: Apify, swappable'], ['Public social pages', 'S8 · adapter: Apify · 412 accounts']].map(([t, s]) => `<div class="o-dl" style="grid-template-columns:1fr auto"><div><div class="fn-em">${t}</div><div class="cp mu">${s}</div></div>${toggle(false, { size: 'sm' })}</div>`).join('')}`)}
  ${kitCard(`<div class="hl">Review text, per market</div><div class="cp mu mt-1">When off we keep only rating, count and dates. Reviewer names and photos are never stored.</div>
    ${[['Kenya', 'Founder decides · off at public launch', false, false], ['Kenya closed beta', 'Recommended on for beta only', false, false], ['EU and UK', 'Off, locked', false, true], ['United States', 'Off, locked', false, true]].map(([m, s, on, lock]) => `<div class="o-dl" style="grid-template-columns:1fr auto auto"><div><div class="fn-em">${m}</div><div class="cp mu">${s}</div></div>${lock ? I('lock-simple', 'mu') : '<span></span>'}${toggle(on, { size: 'sm', disabled: lock })}</div>`).join('')}`)}
  ${kitCard(`<div class="hl">Recent opt-outs</div><div class="mt-1">${[['Kanzi Rooftop', 'Website · “never read my page”', 'Today'], ['Thornhill Gardens', 'Website · robots.txt added', '28 Nov'], ['A promoter', 'Ticket pages · by email', '26 Nov']].map(([n, s, d]) => `<div class="o-dl" style="grid-template-columns:1fr auto"><div><div class="fn-em">${n}</div><div class="cp mu">${s}</div></div><span class="cp mu">${d}</span></div>`).join('')}</div>`)}
</div>`;
const SSUB = 'Where every fact comes from, what we may keep, and one-step off switches.';
desk('admin-sources', { group: 'ops', name: 'Admin: sources and switches (X11)', url: 'admin.plansy.app/sources' }, () => aPage('admin-sources', 'Sources and switches', SSUB, `${srcTable('S6', 'Faith')}${srcSide()}`, 'grid-template-columns:1fr 320px;gap:16px', { rf: 'admin-sources-loading', staffGo: 'admin-sources-lead' }));
desk('admin-sources-lead', { group: 'ops', name: 'Admin: sources, signed in as the data lead', url: 'admin.plansy.app/sources' }, () => aPage('admin-sources', 'Sources and switches', SSUB, `${srcTable('S6', 'Wambui')}${srcSide()}`, 'grid-template-columns:1fr 320px;gap:16px', { who: 'Wambui', rf: 'admin-sources-loading', staffGo: 'admin-sources' }));
desk('admin-sources-purge', { group: 'ops', name: 'Admin: sources, purge with reason and confirm (data lead)', url: 'admin.plansy.app/sources' }, () => aPage('admin-sources', 'Sources and switches', SSUB, `${srcTable('', 'Wambui')}${srcSide()}`, 'grid-template-columns:1fr 320px;gap:16px', { who: 'Wambui', overlay: `<div class="o-scrim"><div class="o-dlg">
  <div class="t3">Purge 14 items from Kanzi Rooftop?</div>
  <div class="sb t-2 mt-2">From S6 Venue websites: hours, 2 menus and 11 events read from kanzirooftop.co.ke. They leave search, feeds and caches now, and S6 stops reading that site. This can't be undone.</div>
  <div class="stack-3 mt-4">${field({ label: 'Reason (logged with your name)', value: 'Opt-out request: “Never read my page”, takedown of 5 Dec', size: 'sm' })}${field({ label: 'Type PURGE 14 to confirm', value: 'PURGE 14', size: 'sm', focus: true })}</div>
  <div class="row gap-2 mt-5"><span class="grow"></span>${plain('Cancel', { go: 'admin-sources-lead' })}${btn('Purge 14 items', { kind: 'danger', size: 'md', full: false, icon: 'trash', go: 'admin-sources-lead' })}</div>
  <div class="cp mu mt-3">Only the data lead can purge. The takedown it came from closes its purge step by itself.</div></div></div>` }));
desk('admin-sources-loading', { group: 'ops', name: 'Admin: sources (loading)', url: 'admin.plansy.app/sources' }, () => aPage('admin-sources', 'Sources and switches', SSUB, `${skelTable(10, 'Sources')}${skelSide()}`, 'grid-template-columns:1fr 320px;gap:16px;align-items:start'));
desk('admin-sources-empty', { group: 'ops', name: 'Admin: sources, no match (empty)', url: 'admin.plansy.app/sources' }, () => aPage('admin-sources', 'Sources and switches', SSUB,
  `${flush(`${head('Sources', `<div style="width:220px">${searchField({ value: 'tiktok', clear: true })}</div>`, 'Each field stores its source, fetch date and licence class')}${emptyState({ icon: 'plugs', title: 'No source called “tiktok”', body: 'Adding a source needs a licence check and the founder\'s yes. Write it up in the sources sheet first.', action: ghost('Clear the filter', { go: 'admin-sources' }) })}`, 'align-self:start')}${srcSide()}`, 'grid-template-columns:1fr 320px;gap:16px'));
desk('admin-sources-error', { group: 'ops', name: 'Admin: sources, list failed (error)', url: 'admin.plansy.app/sources' }, () => aPage('admin-sources', 'Sources and switches', SSUB,
  `${errorCard({ title: "Couldn't load the sources", body: 'The switches still hold their last setting; nothing was turned on or off. Try again in a moment.' })}${srcSide()}`, 'grid-template-columns:1fr 320px;gap:16px'));
}
