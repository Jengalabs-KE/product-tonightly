/* Plansy prototype v2: the light venue page (web, venues.plansy.app) and the admin console (admin.plansy.app).
   Group 'ops'. Desktop at 1440. Specs: docs/product/10, 11 (V1 to V8, X1 to X11, flows F-10 and F-11), 08, 16, 06.
   Decisions used: #27 staff two-factor, #30 claim by replying from the listed number, #37 venues pay nothing, #40 nothing paid.
   All venues, staff and guests are made up. Phone numbers are masked placeholders. */
{ // block scope: these helpers stay private to this file
const oc = (t, k = '', icon = '') => `<span class="o-oc ${k}">${icon ? I(icon) : ''}${t}</span>`;
const ob = (t, { kind = '', icon = '', k = '', style = '' } = {}) => `<button class="btn ${kind}" style="${style}">${icon ? I(icon) : ''}${t}${k ? `<span class="o-kbd">${k}</span>` : ''}</button>`;
const card = (head, body, { style = '', bodyStyle = '', right = '' } = {}) => `<div class="o-card" style="${style}">${head ? `<div class="o-ch"><span class="o-tt">${head}</span><span class="grow"></span>${right}</div>` : ''}<div class="o-cb" style="${bodyStyle}">${body}</div></div>`;
const stars = (n) => `<span class="o-stars">${[1, 2, 3, 4, 5].map(i => IF('star', i <= n ? '' : 'off')).join('')}</span>`;
const src = (t, k = '') => `<span class="o-src ${k}">${I({ you: 'storefront', ai: 'sparkle', vend: 'warning-diamond', osm: 'globe-hemisphere-east', agent: 'robot', take: 'chat-circle-text' }[k] || 'database')}${t}</span>`;
const meter = (v, k = '') => `<span class="o-meter"><span class="o-bar ${k}"><span style="width:${Math.round(v * 100)}%"></span></span>${v.toFixed(2)}</span>`;
const cdown = (txt, frac, k) => `<div class="o-cd"><span class="o-tm ${k === 'er' ? 'er' : k === 'wn' ? 'wn' : ''}">${I('timer')}${txt}</span><span class="o-bar ${k}"><span style="width:${Math.round(frac * 100)}%"></span></span></div>`;

/* ---------- venue page shell ---------- */
const VNAV = [['listing', 'storefront', 'Listing'], ['menu', 'book-open-text', 'Menu and allergens'], ['bookings', 'calendar-check', 'Bookings from Plansy'], ['reviews', 'chat-circle-text', 'Reviews'], ['remove', 'flag', 'Remove or correct']];
const vSide = (on, counts = {}) => `<aside class="o-side">
  <div class="o-brand">${wordmark(24)}<span class="o-for">for venues</span></div>
  <div class="o-venue">${ph('saffron', { w: 40, h: 40, cls: '' })}<div class="grow"><div class="lb ell">Saffron Yard</div><div class="row gap4" style="margin-top:2px">${oc('Claimed', 'ok', 'seal-check')}</div></div>${I('caret-up-down', 'mu')}</div>
  ${VNAV.map(([k, ic, l]) => `<div class="o-it ${on === k ? 'on' : ''}">${on === k ? IF(ic) : I(ic)}${l}${counts[k] ? `<span class="o-n ${counts[k].hot ? 'hot' : ''}">${counts[k].n}</span>` : ''}</div>`).join('')}
  <div class="o-sec">Help</div>
  <div class="o-it">${I('whatsapp-logo')}Talk to our venue team</div>
  <div class="o-it">${I('scroll')}Venue terms</div>
  <div class="o-foot"><div class="row gap6" style="color:var(--text-2);font-weight:600">${I('hand-heart')}Free for every venue</div><div style="margin-top:3px">Plansy charges venues nothing: no fees, no tiers, no deposits.</div><div class="row gap8" style="margin-top:12px">${av('Ravi', 26)}<div><div class="fn semi" style="color:var(--text)">Ravi</div><div class="cp">Owner · signed in by WhatsApp</div></div></div></div>
</aside>`;
const VCOUNTS = { menu: { n: 6, hot: true }, bookings: { n: 1 }, reviews: { n: 6 } };
const topBar = (h, s, right = '') => `<div class="o-top"><div><div class="o-h">${h}</div>${s ? `<div class="o-s">${s}</div>` : ''}</div><span class="grow"></span>${right}</div>`;

/* ---------- admin shell ---------- */
const ANAV = [
  ['Verify', [['queue', 'check-square-offset', 'Verification queue', { n: 38, hot: true }], ['places', 'map-pin-area', 'Places and merges'], ['events', 'calendar-star', 'Events'], ['claims', 'seal-check', 'Venue claims', { n: 6 }]]],
  ['Trust', [['takedowns', 'flag', 'Takedowns', { n: 5, hot: true }], ['moderation', 'shield-warning', 'Moderation', { n: 11 }]]],
  ['Run', [['desk', 'headset', 'Bookings desk', { n: 4, hot: true }], ['agents', 'robot', 'Agents and pauses'], ['sources', 'plugs-connected', 'Sources and switches'], ['quality', 'chart-line-up', 'Data quality'], ['costs', 'coins', 'Costs and caps']]],
];
const aSide = (on) => `<aside class="o-side">
  <div class="o-brand">${wordmark(24)}<span class="o-for">Ops</span></div>
  ${ANAV.map(([sec, items]) => `<div class="o-sec">${sec}</div>${items.map(([k, ic, l, c]) => `<div class="o-it ${on === k ? 'on' : ''}">${on === k ? IF(ic) : I(ic)}${l}${c ? `<span class="o-n ${c.hot ? 'hot' : ''}">${c.n}</span>` : ''}</div>`).join('')}`).join('')}
  <div class="o-foot"><div class="row gap6" style="color:var(--text-2);font-weight:600">${I('clock')}Day shift · 08:00–17:00</div><div style="margin-top:3px">Evening cover Thu–Sat till 23:00. Nairobi time.</div></div>
</aside>`;
const staff = () => `<div class="row gap8"><span class="o-oc ok">${IF('shield-check')}Two-factor on</span>${av('Faith', 32)}<div><div class="fn semi">Faith</div><div class="cp mu">Verifier · signed in 08:04</div></div></div>`;
const aTop = (h, s, mid = '') => topBar(h, s, `${mid}<div class="o-in-f" style="width:200px">${I('magnifying-glass')}Search<span class="grow"></span><span class="o-kbd">/</span></div>${staff()}`);

/* =====================================================================
   V1 + V2 + V3: claim landing. Claim by replying from the listed number (#30).
   ===================================================================== */
desk('venue-claim', { group: 'ops', name: 'Venue: claim your page (V1 to V3)', url: 'venues.plansy.app/claim/saffron-yard' }, () => `<div class="ops solo">
<div class="o-ctop">${wordmark(26)}<span class="o-for fn semi mu" style="padding-top:3px">for venues</span><span class="grow"></span><span class="fn mu">Free for every venue</span>${ob('Help on WhatsApp', { kind: 'ghost', icon: 'whatsapp-logo' })}</div>
<div class="o-cwrap">
  <div style="display:grid;grid-template-columns:1fr 470px;gap:40px;align-items:start">
    <div>
      <div class="fn semi pt">You're on Plansy</div>
      <div class="lt" style="margin-top:2px">Is this Saffron Yard?</div>
      <div class="co mu" style="margin-top:4px">People in Nairobi already find, plan and book your place on Plansy. Claim the page to keep it right. It's free.</div>
      <div class="o-card" style="margin-top:18px;overflow:hidden;display:grid;grid-template-columns:220px 1fr">
        ${ph('saffron', { w: 220, h: 236, cls: '', style: 'height:100%;min-height:236px' })}
        <div style="padding:16px 18px">
          <div class="row gap8"><span class="t3 bold">Saffron Yard</span>${oc('Not claimed yet', '', 'seal-question')}</div>
          <div class="sb mu" style="margin-top:2px">Indian grill · KSh 2,400 a head</div>
          <div class="col gap6" style="margin-top:12px">
            <div class="row gap8 fn">${I('map-pin', 'mu')}Woodvale Grove, Westlands, Nairobi</div>
            <div class="row gap8 fn">${I('whatsapp-logo', 'mu')}<span class="tnum">+254 7•• ••• 412</span><span class="mu">· the number on your listing</span></div>
            <div class="row gap8 fn">${I('clock', 'mu')}Hours 12:00–23:00 <span class="wn semi">· 34 days since checked</span></div>
            <div class="row gap8 fn">${I('book-open-text', 'mu')}No menu yet · allergy info not confirmed</div>
          </div>
          <div class="o-hr"></div>
          <div class="row" style="gap:20px">
            <div><div class="hl tnum">1,240</div><div class="cp mu">saw your page in Nov</div></div>
            <div><div class="hl tnum">38</div><div class="cp mu">group plans picked you</div></div>
            <div><div class="hl tnum">14</div><div class="cp mu">booking requests</div></div>
          </div>
          <div class="cp mu" style="margin-top:10px">Facts from OpenStreetMap, Overture Maps and a data partner. Checked 28 Oct.</div>
        </div>
      </div>
      <div class="row between" style="margin-top:8px"><span class="fn mu">Not your place?</span><span class="fn pt semi">Find your venue ${I('arrow-right')}</span></div>
      <div class="hl" style="margin-top:16px">What you get, free</div>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:8px">
        ${[['seal-check', 'Claimed badge', 'Guests see the facts come from you.'], ['pencil-simple-line', 'Fix it yourself', 'Hours, booking method, photos, menu, allergens.'], ['calendar-check', 'See Plansy bookings', 'Every request we send you, in one list.'], ['chat-circle-text', 'Reply to reviews', 'One public reply per review.']].map(([ic, t, s]) => `<div class="o-card" style="padding:12px"><span class="pt" style="font-size:20px">${I(ic)}</span><div class="lb" style="margin-top:4px">${t}</div><div class="cp mu" style="margin-top:2px">${s}</div></div>`).join('')}
      </div>
    </div>
    <div class="o-card" style="padding:20px 22px;box-shadow:var(--shadow-lg),0 0 0 .5px var(--hair)">
      <div class="t3 bold">Claim it in one reply</div>
      <div class="sb mu" style="margin-top:2px">No password, no forms. We check it's you by WhatsApp.</div>
      <div class="col gap12" style="margin-top:16px">
        <div class="o-step"><span class="o-no">1</span><div class="sb">We send a WhatsApp to <b class="tnum">+254 7•• ••• 412</b>, the number already on your listing.</div></div>
        <div class="o-step"><span class="o-no">2</span><div class="sb">Reply <b>YES</b> from that phone.</div></div>
        <div class="o-step"><span class="o-no">3</span><div class="sb">The page is yours. This browser is signed in, and the Claimed badge goes live.</div></div>
      </div>
      <div class="o-wa" style="margin-top:14px">
        <div class="o-b"><div class="o-who">Plansy</div>Hi from Plansy. Someone asked to manage <b>Saffron Yard</b> on Plansy. Reply YES to claim it, or NO if this wasn't you.<span class="o-tm">14:02</span></div>
        <div class="o-b me">YES<span class="o-tm">14:03 ✓✓</span></div>
      </div>
      <div class="row" style="gap:10px;margin-top:14px;align-items:flex-start"><span class="o-cbx">${IB('check')}</span><div class="fn"><b>Plansy may send booking requests to this WhatsApp number.</b><div class="mu">Your staff reply yes, no or another time. You can stop this any time.</div></div></div>
      <div style="margin-top:16px">${ob('Send the WhatsApp to ••• 412', { icon: 'whatsapp-logo', style: 'width:100%;height:48px;border-radius:12px;font:var(--t-headline)' })}</div>
      <div class="o-hr"></div>
      <div class="fn semi">Number changed, or no WhatsApp?</div>
      <div class="col gap6" style="margin-top:6px">
        <div class="row gap8 fn">${I('instagram-logo', 'mu')}Add a link to your Instagram bio or website<span class="grow"></span><span class="mu">minutes</span></div>
        <div class="row gap8 fn">${I('file-text', 'mu')}Upload a business permit or liquor licence<span class="grow"></span><span class="mu">1 working day</span></div>
      </div>
    </div>
  </div>
  <div class="o-terms" style="margin-top:20px">
    <span class="o-big">Ads never change reviews.</span>
    <div class="fn t-2 grow" style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px 22px">
      <span>${I('check', 'pt')} You may ask guests for reviews, never reward them for one.</span>
      <span>${I('check', 'pt')} Listing facts must be true. False hours or deals lose the badge.</span>
      <span>${I('check', 'pt')} Guest details from bookings are used only for that booking.</span>
    </div>
    <span class="fn pt semi" style="white-space:nowrap">Read the terms</span>
  </div>
</div></div>`);

/* =====================================================================
   V4: listing editor with checklist and per-field source and last-checked.
   ===================================================================== */
const LFIELDS = [
  ['Name', 'Saffron Yard', src('You', 'you'), '28 Nov', ''],
  ['Address', 'Woodvale Grove, Westlands, Nairobi · pin checked', src('OpenStreetMap, confirmed by you', 'osm'), '28 Nov', ''],
  ['Opening hours', 'Mon–Thu 12:00–23:00 · Fri–Sat 12:00–00:30 · Sun 12:00–22:00', src('You', 'you'), 'Today 14:06', 'new'],
  ['Special hours', 'Closed 25 Dec · 31 Dec open till 02:00', src('You', 'you'), 'Today 14:06', 'new'],
  ['WhatsApp and phone', '<span class="tnum">+254 7•• ••• 412</span> · booking requests on', src('You (claim reply)', 'you'), '28 Nov', ''],
  ['Booking method', 'WhatsApp request · walk-ins welcome · groups over 10 call', src('You', 'you'), '28 Nov', ''],
  ['Price per head', 'KSh 2,000–2,800', src('Plansy takes (212)', 'take'), '1 Dec', ''],
  ['Tags', 'Indian grill · Groups · Halal options · Garden seating', src('AI from your menu', 'ai'), '29 Nov', 'check'],
  ['Instagram and website', '@saffronyard.nbi · saffronyard.co.ke', src('Overture Maps', 'osm'), '3 Nov', ''],
  ['Parking and security', 'No details yet', src('Data partner', 'vend'), '28 Oct', 'stale'],
];
desk('venue-listing', { group: 'ops', name: 'Venue: listing editor (V4)', url: 'venues.plansy.app/saffron-yard/listing' }, () => `<div class="ops">${vSide('listing', VCOUNTS)}
<div class="o-mainc">${topBar('Listing', 'Every edit goes live at once, is logged, and resets the “checked” date guests see.', `<span class="fn mu">${I('check-circle', 'ok')} Saved 2 min ago</span>${ob('View public page', { kind: 'ghost', icon: 'arrow-square-out' })}`)}
<div class="o-body" style="display:grid;grid-template-columns:1fr 330px;gap:20px">
  <div class="o-card" style="overflow:hidden;align-self:start">
    <div class="o-ch"><span class="o-tt">Your facts</span><span class="fn mu">Source and last check for every field</span><span class="grow"></span>${oc('1 out of date', 'wn', 'clock-countdown')}${oc('1 to check', 'ti', 'sparkle')}</div>
    <table class="o-otb">
      <thead><tr><th>Field</th><th>What guests see</th><th>Source</th><th>Last checked</th><th></th></tr></thead>
      <tbody>${LFIELDS.map(([f, v, s, d, k]) => `<tr class="${k === 'stale' ? 'flag' : ''}"><td class="semi" style="white-space:nowrap">${f}</td><td style="max-width:330px">${v}${k === 'check' ? `<div class="o-subl o-at">Suggested from your menu. Keep or change.</div>` : ''}</td><td style="white-space:nowrap">${s}</td><td style="white-space:nowrap" class="${k === 'stale' ? 'wn semi' : k === 'new' ? 'ok semi' : 'mu'}">${d}${k === 'stale' ? '<div class="o-subl">35 days</div>' : ''}</td><td style="text-align:right">${k === 'stale' ? ob('Add', { kind: 'tinted' }) : k === 'check' ? ob('Review', { kind: 'tinted' }) : `<span class="fn pt semi">Edit</span>`}</td></tr>`).join('')}</tbody>
    </table>
    <div class="row" style="padding:12px 16px;border-top:.5px solid var(--hair);gap:14px">
      <span class="fn semi">Photos</span>
      ${['saffron', 'saffronFood', 'saffronDish', 'saffronRoom'].map(p => ph(p, { w: 64, h: 48, cls: '', style: 'width:64px;height:48px;border-radius:8px' })).join('')}
      <div style="width:64px;height:48px;border-radius:8px;box-shadow:inset 0 0 0 1.5px var(--fill-2);display:grid;place-items:center" class="mu">${I('plus')}</div>
      <span class="cp mu grow">4 of 6 suggested · yours, uploaded 28 Nov. We never use Google photos.</span>
    </div>
  </div>
  <div class="col gap16">
    ${card('Get your page ready', `
      <div class="row between"><span class="sb"><b>3 of 5</b> done</span><span class="fn mu">About 10 minutes left</span></div>
      <div class="o-bar ok" style="margin:8px 0 6px"><span style="width:60%"></span></div>
      <div class="o-ck done"><span class="o-bx">${IB('check')}</span><div class="grow sb">Hours<div class="cp mu">Checked today</div></div></div>
      <div class="o-ck done"><span class="o-bx">${IB('check')}</span><div class="grow sb">Booking method<div class="cp mu">WhatsApp request</div></div></div>
      <div class="o-ck done"><span class="o-bx">${IB('check')}</span><div class="grow sb">Photos<div class="cp mu">4 uploaded</div></div></div>
      <div class="o-ck part"><span class="o-bx">${IB('minus')}</span><div class="grow sb">Menu<div class="cp mu">42 dishes found · 6 to check</div></div><span class="fn pt semi">Check</span></div>
      <div class="o-ck"><span class="o-bx"></span><div class="grow sb">Allergens<div class="cp mu">0 of 42 dishes confirmed</div></div><span class="fn pt semi">Start</span></div>`)}
    ${card('How guests see you', `
      <div class="row gap12">${ph('saffron', { w: 64, h: 64, cls: '', style: 'width:64px;height:64px;border-radius:12px' })}<div class="grow"><div class="hl">Saffron Yard ${seal()}</div><div class="fn mu">Indian grill · Westlands · KSh 2,400</div><div class="row gap6" style="margin-top:4px">${oc('Claimed', 'in', 'seal-check')}<span class="cp mu">Hours checked today</span></div></div></div>
      <div class="o-note" style="margin-top:12px">${I('info')}<span>The badge shows once you claim. It goes if facts are found false more than once.</span></div>`)}
    <div class="o-muted-box fn"><div class="semi">Temporarily closed?</div><div class="mu" style="margin-top:2px">Set it here and we stop sending bookings until the date you choose.</div><div class="pt semi" style="margin-top:6px">Set a closure</div></div>
  </div>
</div></div></div>`);

/* =====================================================================
   V5: menu and allergens. AI-extracted dishes, venue confirms allergens.
   ===================================================================== */
// allergens: c = contains (confirmed), s = AI suggests (not confirmed), n = none
const DISHES = [
  ['Lamb chops, tandoori', 'Grill', '1,850', 'n n n c n n n', 'Halal', .97, 'ok'],
  ['Chicken malai kebab', 'Grill', '1,450', 'n s n c n n n', 'Halal', .93, 'sel'],
  ['Paneer tikka', 'Grill', '1,200', 'n n n c n n n', 'Veg · Jain', .95, 'ok'],
  ['Prawn koliwada', 'Grill', '1,900', 'n n s n n c n', '', .88, 'todo'],
  ['Butter chicken', 'Curries', '1,600', 'n s n c n n n', 'Halal', .91, 'todo'],
  ['Dal makhani', 'Curries', '950', 'n n n c n n n', 'Veg', .96, 'todo'],
  ['Kashmiri korma', 'Curries', '1,500', 'n c n c n n n', 'Halal', .74, 'low'],
  ['Garlic naan', 'Breads', '250', 'n n c c n n n', 'Veg', .98, 'todo'],
  ['Samosa chaat', 'Small plates', '550', 'n n c c n n s', 'Veg', .81, 'todo'],
  ['Pistachio kulfi', 'Dessert', '600', 'n c n c n n n', 'Veg', .69, 'low'],
];
const ALG = ['Peanut', 'Tree nut', 'Gluten', 'Dairy', 'Egg', 'Shellfish', 'Sesame'];
desk('venue-menu', { group: 'ops', name: 'Venue: menu and allergens (V5)', url: 'venues.plansy.app/saffron-yard/menu' }, () => `<div class="ops">${vSide('menu', VCOUNTS)}
<div class="o-mainc">${topBar('Menu and allergens', 'Only allergens you confirm show as facts. Anything else shows “not confirmed” to guests.', `${ob('Upload a new menu', { kind: 'ghost', icon: 'upload-simple' })}`)}
<div class="o-body" style="display:grid;grid-template-columns:300px 1fr;gap:20px">
  <div class="col gap12">
    <div class="o-card" style="padding:12px">
      <div class="row gap8">${I('file-pdf', 'er')}<div class="grow"><div class="fn semi ell">Saffron-Yard-menu-Nov.pdf</div><div class="cp mu">4 pages · uploaded 28 Nov by Ravi</div></div></div>
      <div class="o-menu-pg" style="margin-top:10px">
        <div class="o-mh">Saffron Yard</div><div class="o-ms2">from the tandoor and the grill</div>
        <div class="o-sec2">Grill</div>
        <div class="o-di"><span>Lamb chops, tandoori</span><span>1850</span></div><div class="o-dd">yoghurt, Kashmiri chilli, ginger</div>
        <div class="o-di hit"><span>Chicken malai kebab</span><span>1450</span></div><div class="o-dd">cream, cheese, cashew paste, cardamom</div>
        <div class="o-di"><span>Paneer tikka</span><span>1200</span></div><div class="o-dd">paneer, peppers, mint chutney</div>
        <div class="o-di"><span>Prawn koliwada</span><span>1900</span></div><div class="o-dd">gram flour, carom, lime</div>
        <div class="o-sec2">Curries</div>
        <div class="o-di"><span>Butter chicken</span><span>1600</span></div>
        <div class="o-di"><span>Dal makhani</span><span>950</span></div>
      </div>
      <div class="row between" style="margin-top:10px"><div class="o-pgs"><span class="on">1</span><span>2</span><span>3</span><span>4</span></div><span class="cp mu">Page 1 of 4</span></div>
    </div>
    ${card('', `<div class="row gap8"><span class="tilly" style="width:28px;height:28px;font-size:28px">${IF('sparkle')}</span><div class="grow fn"><b>42 dishes found</b> · 36 sure, 6 to check</div></div>
      <div class="o-bar" style="margin:10px 0 6px"><span style="width:86%;background:var(--accent)"></span></div>
      <div class="cp mu">Read from your PDF on 28 Nov. Allergens are only a suggestion until you tick them.</div>`, { bodyStyle: 'padding:12px' })}
  </div>
  <div class="o-card" style="overflow:hidden;align-self:start">
    <div class="o-ch">
      <span class="o-fchip on">All <b>42</b></span><span class="o-fchip">To check <b>6</b></span><span class="o-fchip">Allergens not confirmed <b>42</b></span><span class="o-fchip">Confirmed <b>0</b></span>
      <span class="grow"></span>
      <span class="row gap6 cp mu o-legend"><span class="o-alg c">✓</span>Confirmed</span>
      <span class="row gap6 cp mu o-legend"><span class="o-alg s">?</span>Suggested</span>
    </div>
    <table class="o-otb">
      <thead><tr><th style="width:28px"></th><th>Dish</th><th class="o-num">KSh</th>${ALG.map(a => `<th class="o-ctr" style="padding:9px 4px">${a}</th>`).join('')}<th>Diet</th><th>Read</th></tr></thead>
      <tbody>${DISHES.map(([n, sec, p, al, diet, conf, st]) => `<tr class="${st === 'sel' ? 'sel' : st === 'low' ? 'flag' : ''}">
        <td><span class="o-cbx" style="${st === 'sel' || st === 'ok' ? '' : 'background:transparent;box-shadow:inset 0 0 0 1.5px var(--fill-2);color:transparent'}">${IB('check')}</span></td>
        <td><div class="o-mn">${n}</div><div class="o-subl">${sec}${st === 'low' ? ` · <span class="er semi">${n.startsWith('Kashmiri') ? 'Price unclear on page 2' : 'Ingredients not on the menu'}</span>` : ''}</div></td>
        <td class="o-num">${p}</td>
        ${al.split(' ').map(a => `<td class="o-ctr" style="padding:9px 4px">${a === 'n' ? '<span class="o-alg n">–</span>' : a === 'c' ? (st === 'ok' || st === 'sel' ? '<span class="o-alg c">✓</span>' : '<span class="o-alg s">?</span>') : '<span class="o-alg s">?</span>'}</td>`).join('')}
        <td>${diet ? diet.split(' · ').map(d => oc(d)).join(' ') : '<span class="mu">–</span>'}</td>
        <td>${meter(conf, conf < .8 ? 'er' : conf < .9 ? 'wn' : 'ok')}</td></tr>`).join('')}</tbody>
    </table>
    <div class="row" style="padding:12px 16px;border-top:.5px solid var(--hair)">
      <span class="fn mu grow">Showing 10 of 42 · 3 ticked. Ticking a row confirms its allergens and diet labels as true.</span>
      ${ob('Edit dish', { kind: 'ghost', icon: 'pencil-simple' })}${ob('Confirm 3 dishes', { icon: 'check' })}
    </div>
  </div>
</div></div></div>`);

/* =====================================================================
   V6: bookings from Plansy. Read-only. Staff reply on WhatsApp.
   ===================================================================== */
const BKS = [
  ['Fri 5 Dec', '8:00pm', 5, 'Amani K.', 'Birthday · 1 peanut allergy', 'Tilly, WhatsApp', 'Waiting for you', 'wn', 'Sent 12 min ago', 'sel'],
  ['Fri 5 Dec', '7:30pm', 2, 'Zara M.', 'Window table if free', 'Tilly, WhatsApp', 'Confirmed', 'ok', 'Replied in 9 min'],
  ['Sat 6 Dec', '1:00pm', 8, 'Otieno W.', 'Team lunch · 2 vegetarian', 'Tilly, WhatsApp', 'Another time offered', 'in', '1:30pm offered · accepted'],
  ['Sat 6 Dec', '8:30pm', 4, 'Halima A.', 'Halal only', "Guest's own WhatsApp", 'Confirmed', 'ok', 'Replied in 22 min'],
  ['Sat 6 Dec', '9:00pm', 12, 'Dev P.', 'Office party', 'Tilly, WhatsApp', 'Declined', 'er', '“Full that night”'],
  ['Sun 7 Dec', '12:30pm', 3, 'Nia O.', 'High chair', 'Tilly, WhatsApp', 'Confirmed', 'ok', 'Replied in 4 min'],
  ['Thu 4 Dec', '8:00pm', 6, 'Kamau N.', '–', 'Tilly, WhatsApp', 'Cancelled by guest', '', '3 hours before'],
  ['Wed 3 Dec', '7:00pm', 2, 'Imani T.', 'Anniversary', "Guest's own WhatsApp", 'Confirmed', 'ok', 'Replied in 15 min'],
];
desk('venue-bookings', { group: 'ops', name: 'Venue: bookings from Plansy (V6)', url: 'venues.plansy.app/saffron-yard/bookings' }, () => `<div class="ops">${vSide('bookings', VCOUNTS)}
<div class="o-mainc">${topBar('Bookings from Plansy', 'Read-only. Your staff reply on WhatsApp as they do today. Nothing to install.', `<span class="o-oc in">${I('whatsapp-logo')}Requests go to +254 7•• ••• 412</span>`)}
<div class="o-body" style="display:grid;grid-template-columns:1fr 360px;gap:20px">
  <div class="col gap16" style="min-width:0">
    <div class="o-stats" style="grid-template-columns:repeat(4,1fr)">
      ${[['Requests this week', '14', '+5 on last week'], ['Confirmed', '11', '2 declined · 1 waiting'], ['Typical reply time', '14 min', 'Guests are told “about 20 min”'], ['Guests from Plansy', '52', 'Since you claimed, 28 Nov']].map(([k, v, d]) => `<div class="o-card o-stat"><div class="o-k">${k}</div><div class="o-v">${v}</div><div class="o-d">${d}</div></div>`).join('')}
    </div>
    <div class="o-card" style="overflow:hidden">
      <div class="o-ch"><span class="o-fchip on">Upcoming <b>6</b></span><span class="o-fchip">Past <b>31</b></span><span class="o-fchip">Waiting for you <b>1</b></span><span class="grow"></span><span class="fn mu">${I('download-simple')} Export CSV</span></div>
      <table class="o-otb">
        <thead><tr><th>When</th><th class="o-num">Party</th><th>Name</th><th>Notes</th><th>How it came</th><th>Status</th></tr></thead>
        <tbody>${BKS.map(([d, t, p, n, note, how, st, k, rep, sel]) => `<tr class="${sel || ''}"><td><div class="o-mn tnum">${t}</div><div class="o-subl">${d}</div></td><td class="o-num semi">${p}</td><td>${n}</td><td class="${note === '–' ? 'mu' : ''}" style="max-width:190px">${note}</td><td><span class="o-src">${I(how.startsWith('Tilly') ? 'whatsapp-logo' : 'user')}${how}</span></td><td>${oc(st, k, k === 'wn' ? 'hourglass-medium' : '')}<div class="o-subl">${rep}</div></td></tr>`).join('')}</tbody>
      </table>
    </div>
  </div>
  <div class="o-card" style="align-self:start;overflow:hidden">
    <div class="o-ch"><span class="o-tt">Fri 5 Dec, 8pm · 5 people</span><span class="grow"></span>${oc('Waiting for you', 'wn')}</div>
    <div class="o-cb">
      <div class="fn mu">The request your WhatsApp received</div>
      <div class="o-wa" style="margin-top:8px">
        <div class="o-b"><div class="o-who">Plansy bookings</div>New booking request from Plansy.<br><b>Fri 5 Dec, 8:00pm, 5 people.</b> Name: Amani.<br>Notes: birthday, one guest has a peanut allergy.<br>Reply <b>YES</b>, <b>NO</b> or another time, like “8:30”.<span class="o-tm">13:54</span></div>
        <div class="o-b"><div class="o-who">Plansy bookings</div>Reminder: Amani's group is waiting for your reply.<span class="o-tm">14:04</span></div>
      </div>
      <div class="col gap8" style="margin-top:14px">
        <div class="row gap8 fn">${I('users', 'mu')}<span>Amani's crew · picked you in a group vote, 4 of 5</span></div>
        <div class="row gap8 fn">${I('warning-circle', 'mu')}<span>Peanut allergy: 18 of your dishes are not yet confirmed nut-free</span></div>
        <div class="row gap8 fn">${I('hand-coins', 'mu')}<span>No deposit. Plansy charges you nothing.</span></div>
      </div>
      <div class="o-hr"></div>
      <div class="o-note">${I('lock-simple')}<span>Guest details are used only for this booking and leave this page 90 days after the visit.</span></div>
      <div style="margin-top:12px">${ob('Open in WhatsApp', { icon: 'whatsapp-logo', style: 'width:100%' })}</div>
    </div>
  </div>
</div></div></div>`);

/* =====================================================================
   V7: reviews. Takes with verified-visit badges, one public reply each.
   ===================================================================== */
const TAKES = [
  ['Wanjiru', 'Wanjiru M.', 5, 'Booked with Plansy', 'ok', 'calendar-check', '2 days ago', 'Lamb chops were unreal and they sorted a cake for Kamau without fuss. Service slowed down after 9 but the staff kept checking on us.', 'Food 5 · Service 4 · Vibe 5 · Value 4', null, 9],
  ['Halima', 'Halima A.', 3, 'Verified receipt', 'ok', 'receipt', '3 days ago', 'Food was good but we waited 40 minutes for mains on a Thursday. Asked twice about halal chicken and got two different answers.', 'Food 4 · Service 2 · Vibe 3 · Value 3', 'sel', 4],
  ['Dev', 'Dev P.', 4, 'Visited', 'in', 'map-pin', '5 days ago', 'Great garden seating for a group of 8. Pricey cocktails, but the naan basket is worth the trip.', 'Food 4 · Service 4 · Vibe 5 · Value 3', 'Thank you Dev! Come back for our Sunday thali, KSh 1,400 a head. Ravi, Saffron Yard', 6],
];
desk('venue-reviews', { group: 'ops', name: 'Venue: reviews and replies (V7)', url: 'venues.plansy.app/saffron-yard/reviews' }, () => `<div class="ops">${vSide('reviews', VCOUNTS)}
<div class="o-mainc">${topBar('Reviews', 'Takes from Plansy guests. You can post one public reply per review.', `<span class="fn mu">Google 4.5 (1,180) is shown on its own, never mixed into these</span>`)}
<div class="o-body" style="display:grid;grid-template-columns:1fr 320px;gap:20px">
  <div class="o-card" style="overflow:hidden;align-self:start">
    <div class="o-ch"><span class="o-fchip">All <b>212</b></span><span class="o-fchip on">Needs a reply <b>6</b></span><span class="o-fchip">Verified visits <b>148</b></span><span class="o-fchip">3 stars or less <b>19</b></span><span class="grow"></span><span class="fn mu">Newest first ${I('caret-down')}</span></div>
    ${TAKES.map(([p, nm, s, badge, bk, bi, when, tx, crit, rep, help]) => `<div class="o-rv ${rep === 'sel' ? 'sel' : ''}">
      <div class="row gap8">${av(p, 34)}<div class="grow"><div class="row gap8"><span class="lb">${nm}</span>${stars(s)}${oc(badge, bk, bi)}</div><div class="cp mu">${when} · ${crit}</div></div><span class="cp mu">${help} found helpful</span></div>
      <div class="o-tx">${tx}</div>
      ${rep === 'sel' ? `<div style="margin-top:12px"><div class="row between" style="margin-bottom:6px"><span class="fn semi">Your public reply</span><span class="cp o-at">${IF('sparkle')} Tilly drafted this. Edit it before posting.</span></div>
        <textarea class="o-ta">Thank you Halima, and sorry about the wait. Thursday was short-staffed in the kitchen. All our chicken is halal, and we have now briefed every waiter so you get one clear answer. Ravi, Saffron Yard</textarea>
        <div class="row" style="margin-top:8px"><span class="cp mu grow">Public, under your venue name. You can edit it for 48 hours. Halima may update her take after you reply.</span>${ob('Not now', { kind: 'plain' })}${ob('Post reply')}</div></div>`
        : rep ? `<div class="o-rp"><div class="semi" style="margin-bottom:2px">${I('storefront')} Your reply · 4 days ago</div>${rep}</div>` : `<div style="margin-top:8px"><span class="fn pt semi">${I('arrow-bend-up-left')} Reply</span></div>`}
    </div>`).join('')}
  </div>
  <div class="col gap16">
    ${card('Your Plansy rating', `<div class="row gap12"><div class="dsp tnum" style="font-size:40px;line-height:44px">4.4</div><div>${stars(4)}<div class="cp mu">212 takes · 148 verified visits</div></div></div>
      <div class="col gap8" style="margin-top:12px">${[['Food', 4.6], ['Service', 4.1], ['Vibe', 4.5], ['Value', 4.0]].map(([k, v]) => `<div class="row gap8 fn"><span style="width:56px">${k}</span><span class="o-bar grow"><span style="width:${v / 5 * 100}%"></span></span><span class="semi tnum">${v.toFixed(1)}</span></div>`).join('')}</div>
      <div class="cp mu" style="margin-top:10px">Verified visits count up to 3 times more than unverified ones.</div>`)}
    ${card('What the badges mean', `<div class="col gap8 fn">
      <div class="row gap8">${oc('Visited', 'in', 'map-pin')}<span class="mu">Phone was here, with consent</span></div>
      <div class="row gap8">${oc('Booked with Plansy', 'ok', 'calendar-check')}<span class="mu">A confirmed booking</span></div>
      <div class="row gap8">${oc('Verified receipt', 'ok', 'receipt')}<span class="mu">M-Pesa or receipt matched</span></div></div>`)}
    <div class="o-muted-box fn"><div class="semi">${I('scales')} The rule</div><div class="mu" style="margin-top:2px">You can ask guests for a review. You can't offer anything for one, or for a star level. Breaking this removes the reviews and the Claimed badge.</div></div>
  </div>
</div></div></div>`);

/* =====================================================================
   X1: verification queue. Urgency first, source left, fields right.
   ===================================================================== */
const QUEUE = [
  ['Afro House Sundowner', 'Event · Lantern House · Sat 6 Dec', 'Claimed venue Instagram', .78, '1h 12m', 'er', 'sel'],
  ['Comedy Night: Laugh Lab', 'Event · Kanzi Rooftop · Fri 5 Dec', 'Poster on WhatsApp', .71, '1h 40m', 'er'],
  ['Jazz on the Terrace', 'Event · Mercato Verde · Fri 5 Dec', 'Ticketing page', .84, '2h 05m', 'wn'],
  ['Salsa social', 'Event · Ember & Ash · Sat 6 Dec', 'Venue website', .66, '3h 30m', 'wn'],
  ['Kiko’s Kitchen closing?', 'Closure · always human', 'Data partner + user report', .62, 'Today', ''],
  ['Bean & Bloom, Karen', 'New venue · always human', 'Overture + Instagram', .74, 'Today', ''],
  ['Nairobi Fintech Summit', 'Business event · new domain', 'Web search', .61, 'Today', ''],
  ['Ember & Ash new menu', 'Venue change', 'Venue website', .88, 'Today', ''],
];
desk('admin-queue', { group: 'ops', name: 'Admin: verification queue (X1)', url: 'admin.plansy.app/queue' }, () => `<div class="ops">${aSide('queue')}
<div class="o-mainc">${aTop('Verification queue', '38 waiting · events in the next 48 hours first · target 2 hours')}
<div class="o-body" style="display:grid;grid-template-columns:290px 1fr 440px;gap:16px;padding:16px 20px">
  <div class="o-card" style="overflow:hidden;display:flex;flex-direction:column;min-height:0">
    <div style="padding:12px 14px;border-bottom:.5px solid var(--hair)">
      <div class="row gap6" style="flex-wrap:wrap"><span class="o-fchip on">All <b>38</b></span><span class="o-fchip">Next 48h <b>9</b></span><span class="o-fchip">New venues <b>7</b></span><span class="o-fchip">Closures <b>4</b></span><span class="o-fchip">Business <b>3</b></span></div>
      <div class="row" style="margin-top:10px"><span class="fn mu grow">Sort: urgency</span><span class="fn mu">Category: all ${I('caret-down')}</span></div>
    </div>
    ${QUEUE.map(([t, m, s, c, due, k, sel]) => `<div class="o-qi ${sel || ''}"><div class="o-t">${t}</div><div class="o-due ${k}">${due}</div><div class="o-m">${m}</div><div class="cp mu tnum" style="text-align:right">${c.toFixed(2)}</div><div class="o-m" style="grid-column:1/3">${I('link-simple')} ${s}</div></div>`).join('')}
  </div>
  <div class="o-card" style="overflow:hidden;display:flex;flex-direction:column;min-height:0">
    <div class="o-ch"><span class="o-tt">Source</span>${oc('S2 · Claimed venue Instagram', 'wn')}<span class="grow"></span><span class="fn pt semi">${I('arrow-square-out')} Open original</span></div>
    <div class="o-cb" style="flex:1;overflow:hidden">
      <div class="row gap8"><span class="av-i" style="width:32px;height:32px;font-size:13px">L</span><div class="grow"><div class="fn semi">lanternhouse.nbi</div><div class="cp mu">Claimed venue · shared through the venue portal · today 14:12</div></div></div>
      ${ph('sundowner', { w: 520, h: 300, cls: '', style: 'height:250px;border-radius:10px;margin-top:10px' })}
      <div class="sb" style="margin-top:12px;line-height:22px"><mark class="o-ev">AFRO HOUSE SUNDOWNER<sup>1</sup></mark> is back 🌅 This <mark class="o-ev">Saturday 6th Dec<sup>2</sup></mark>, rooftop from <mark class="o-ev">4pm<sup>3</sup></mark> <mark class="o-ev low">till late<sup>4</sup></mark> with DJ Kali and friends. <mark class="o-ev">Early bird 1,500 / gate 2,000<sup>5</sup></mark>. Tickets: <mark class="o-ev">link in bio (Quicket)<sup>6</sup></mark>. Tag your sundowner crew 🔥</div>
      <div class="o-hr"></div>
      <div class="fn semi">Also seen on</div>
      <div class="row gap8" style="margin-top:6px;flex-wrap:wrap">${oc('S5 · Quicket page · 0.90', 'ok', 'ticket')}${oc('S11 · 3 users asked about it', '', 'users')}</div>
      <div class="o-note" style="margin-top:10px">${I('copyright')}<span>We store facts and the link, not the photo or caption. Credit: Lantern House on Instagram.</span></div>
    </div>
  </div>
  <div class="o-card" style="overflow:hidden;display:flex;flex-direction:column;min-height:0">
    <div class="o-ch"><span class="o-tt">What we extracted</span><span class="grow"></span><span class="cp mu">Overall</span>${meter(.78, 'wn')}</div>
    <div class="o-cb" style="flex:1">
      ${[['Title', 'Afro House Sundowner', 1, .96], ['Venue', `Lantern House ${seal()} <span class="mu">matched</span>`, '', .99], ['Date', 'Sat 6 Dec 2026', 2, .95], ['Starts', '16:00', 3, .93], ['Ends', 'Not stated: “till late”', 4, .41], ['Price', 'KSh 1,500 early · 2,000 gate', 5, .90], ['Tickets', 'quicket.co.ke/events/afro-house…', 6, .92], ['Category', 'Music · Afro house · 18+', '', .82]].map(([l, v, e, c]) => `<div class="o-fld ${c < .6 ? 'low' : ''}"><span class="o-lab">${l}</span><span class="o-val"><span class="ell">${v}</span>${e ? `<span class="grow"></span><span class="o-evn">${e}</span>` : ''}</span>${meter(c, c < .6 ? 'er' : c < .9 ? 'wn' : 'ok')}</div>`).join('')}
      <div class="o-muted-box" style="margin-top:10px;display:flex;gap:10px;align-items:center"><span class="wn" style="font-size:18px">${I('copy')}</span><div class="grow fn"><b>Possible series:</b> Afro House Sundowner, Sat 29 Nov, same venue. <span class="mu">Merge into the series?</span></div></div>
      <div class="o-note" style="margin-top:10px">${I('info')}<span>Human check because overall is 0.60–0.90 and the end time is weak. Set an end time or leave it “till late”.</span></div>
    </div>
    <div style="padding:12px 16px;border-top:.5px solid var(--hair)">
      <div class="row gap8">${ob('Approve', { icon: 'check', k: 'A' })}<span class="grow"></span>${ob('Edit', { kind: 'tinted' })}${ob('Merge', { kind: 'tinted' })}${ob('Reject', { kind: 'danger' })}</div>
      <div class="row" style="margin-top:6px"><span class="cp mu grow">Keys A, E, M, R. Reject asks for a reason. Each call trains the source's reliability.</span>${ob('Message organiser', { kind: 'plain', icon: 'whatsapp-logo' })}</div>
    </div>
  </div>
</div></div></div>`);

/* =====================================================================
   X6: takedowns with a visible 24-hour countdown each.
   ===================================================================== */
const TDS = [
  ['Remove my review text', 'Google Maps reviewer · email', 'Review excerpt on Ember & Ash', 'S7 · data vendor', '21h 48m ago', ['2h 12m left', 2.2 / 24, 'er'], 'Mercy', 'In progress', 'sel'],
  ['“This isn’t our photo”', 'Kiko’s Kitchen owner · WhatsApp', 'Cover photo on Kiko’s Kitchen', 'S6 · venue website', '17h 20m ago', ['6h 40m left', 6.7 / 24, 'wn'], 'Faith', 'New'],
  ['Never read my page', 'Kanzi Rooftop · email', 'Source opt-out: 14 items', 'S6 · Venue websites', '9h 05m ago', ['14h 55m left', 14.9 / 24, 'ok'], 'Joseph', 'New'],
  ['Event cancelled, take it down', 'Promoter · Remove link', 'Jazz on the Terrace, 12 Dec', 'S5 · ticketing page', '3h 30m ago', ['20h 30m left', 20.5 / 24, 'ok'], '–', 'New'],
  ['Legal notice: listings use', 'Ticketing platform · email', '62 events from their pages', 'S5 · ticketing pages', '1h 10m ago', ['22h 50m left', 22.8 / 24, 'ok'], 'Founder', 'Sent to Nilay'],
];
desk('admin-takedowns', { group: 'ops', name: 'Admin: takedowns, 24-hour clock (X6)', url: 'admin.plansy.app/takedowns' }, () => `<div class="ops">${aSide('takedowns')}
<div class="o-mainc">${aTop('Takedowns', 'Every request is removed or corrected within 24 hours, logged, and answered.')}
<div class="o-body col gap16">
  <div class="o-stats" style="grid-template-columns:repeat(5,1fr)">
    ${[['Open', '5', '1 legal notice'], ['Due in under 4 hours', '1', 'Ember & Ash review', 'er'], ['Closed this week', '11', 'Median 3h 40m'], ['Missed 24 hours', '0', 'Since launch of beta', 'ok'], ['Turned into claims', '3', 'Offered a free page each time']].map(([k, v, d, c]) => `<div class="o-card o-stat"><div class="o-k">${k}</div><div class="o-v ${c || ''}">${v}</div><div class="o-d">${d}</div></div>`).join('')}
  </div>
  <div style="display:grid;grid-template-columns:1fr 360px;gap:16px;min-height:0">
    <div class="o-card" style="overflow:hidden;align-self:start">
      <div class="o-ch"><span class="o-fchip on">Open <b>5</b></span><span class="o-fchip">Closed <b>48</b></span><span class="o-fchip">Opt-outs <b>9</b></span><span class="grow"></span><span class="fn mu">Sort: time left</span></div>
      <table class="o-otb">
        <thead><tr><th>Request</th><th>Item</th><th>Source</th><th>Time left</th><th>Status</th></tr></thead>
        <tbody>${TDS.map(([r, from, item, s, got, [left, frac, k], own, st, sel]) => `<tr class="${sel || ''}"><td style="min-width:200px"><div class="o-mn">${r}</div><div class="o-subl">${from}</div><div class="o-subl">${got}</div></td><td style="max-width:170px">${item}</td><td style="white-space:nowrap">${src(s, s.includes('vendor') ? 'vend' : '')}</td><td>${cdown(left, frac, k)}</td><td>${oc(st, st === 'In progress' ? 'in' : st.startsWith('Sent') ? 'ti' : '')}<div class="o-subl" style="margin-top:3px">${own === '–' ? 'Unassigned' : own}</div></td></tr>`).join('')}</tbody>
      </table>
    </div>
    <div class="o-card" style="overflow:hidden;align-self:start">
      <div class="o-ch"><span class="o-tt">Remove my review text</span><span class="grow"></span>${cdown('2h 12m left', 2.2 / 24, 'er')}</div>
      <div class="o-cb">
        <div class="o-muted-box fn"><div class="mu cp" style="margin-bottom:2px">From the request, received 16:24 yesterday</div>“A review I wrote on Google Maps shows on your app under Ember & Ash. I didn't agree to this. Please remove it.”</div>
        <div class="fn semi" style="margin-top:12px">The item</div>
        <div class="row gap8 fn" style="margin-top:4px">${ph('ember', { w: 40, h: 40, cls: '', style: 'width:40px;height:40px;border-radius:8px' })}<div class="grow">Ember & Ash · 1 excerpt from “A Google Maps reviewer”<div class="cp mu">Vendor pull of 1 Nov · review text on in closed beta</div></div></div>
        <div class="fn semi" style="margin-top:14px">Steps</div>
        ${[['done', 'Hide the excerpt now', 'Mercy · 10:02'], ['done', 'Remove from search, feeds and cache', 'Done by the purge job · 10:04'], ['', 'Block this review ID from future vendor pulls', ''], ['', 'Reply to the requester', 'Template: “Removed within 24 hours”'], ['', 'Close and log', '']].map(([d, t, s]) => `<div class="o-ck ${d}"><span class="o-bx">${IB('check')}</span><div class="grow fn">${t}${s ? `<div class="cp mu">${s}</div>` : ''}</div></div>`).join('')}
        <div class="row gap8" style="margin-top:12px">${ob('Finish and reply', { icon: 'paper-plane-tilt', style: 'flex:1' })}${ob('Escalate', { kind: 'ghost' })}</div>
        <div class="o-note" style="margin-top:10px">${I('info')}<span>Legal notices go to Nilay the same day. A source-wide purge is ready within 24 hours.</span></div>
      </div>
    </div>
  </div>
</div></div></div>`);

/* =====================================================================
   X8: bookings desk. Stuck bookings, venue not replying, call script, hand to a human.
   ===================================================================== */
const STUCK = [
  ['Kanzi Rooftop', 'Tonight 8:00pm · 6 people · Achieng', 'No reply for 47 min', 'er', 'sel'],
  ['Ember & Ash', 'Tonight 7:30pm · 4 people · Brian', '2 reminders, no reply', 'er'],
  ['Mercato Verde', 'Sat 1:00pm · 9 people · Otieno', 'Declined, no other time', 'wn'],
  ['Bean & Bloom', 'Sun 10:30am · 3 people · Zara', 'WhatsApp number not on WhatsApp', 'wn'],
];
desk('admin-desk', { group: 'ops', name: 'Admin: bookings desk (X8)', url: 'admin.plansy.app/desk' }, () => `<div class="ops">${aSide('desk')}
<div class="o-mainc">${aTop('Bookings desk', 'Bookings Tilly could not finish. A person takes over, calls the venue, and keeps the group told.')}
<div class="o-body" style="display:grid;grid-template-columns:280px 1fr 300px;gap:16px;padding:16px 20px">
  <div class="col gap12" style="min-height:0">
    <div class="o-stats" style="grid-template-columns:1fr 1fr">${[['Stuck now', '4', '2 for tonight'], ['Sent today', '63', '57 confirmed by venues']].map(([k, v, d]) => `<div class="o-card o-stat"><div class="o-k">${k}</div><div class="o-v">${v}</div><div class="o-d">${d}</div></div>`).join('')}</div>
    <div class="o-card" style="overflow:hidden">
      <div class="o-ch"><span class="o-tt">Stuck bookings</span><span class="grow"></span><span class="cp mu">Oldest first</span></div>
      ${STUCK.map(([v, m, why, k, sel]) => `<div class="o-qi ${sel || ''}"><div class="o-t">${v}</div><div class="o-due ${k}">${oc(k === 'er' ? 'Tonight' : 'Soon', k)}</div><div class="o-m" style="grid-column:1/3">${m}</div><div class="o-m ${k}" style="grid-column:1/3;font-weight:600">${why}</div></div>`).join('')}
    </div>
    <div class="o-muted-box cp mu">A booking lands here when a venue hasn't replied in 30 minutes, says no without a time, or the number fails.</div>
  </div>
  <div class="o-card" style="overflow:hidden;display:flex;flex-direction:column">
    <div class="o-ch">${ph('kanzi', { w: 36, h: 36, cls: '', style: 'width:36px;height:36px;border-radius:8px' })}<div><div class="o-tt">Kanzi Rooftop · tonight 8:00pm · 6 people</div><div class="cp mu">For Achieng's group · picked by vote · notes: 2 vegetarian, terrace if possible</div></div><span class="grow"></span><div class="col" style="align-items:flex-end;gap:2px">${oc('Tilly paused', 'ti', 'pause')}<span class="cp pt semi">Give back to Tilly</span></div></div>
    <div class="o-cb" style="display:grid;grid-template-columns:1fr 1fr;gap:16px;flex:1">
      <div>
        <div class="fn semi" style="margin-bottom:8px">What happened</div>
        <div class="o-tl2">
          ${[['18:58', 'in', 'Group vote closed: Kanzi Rooftop, 5 of 6'], ['19:02', 'in', 'Tilly sent the request on WhatsApp'], ['19:17', 'wn', 'Reminder sent. Delivered, not read'], ['19:32', 'wn', 'Group told “still waiting on Kanzi”'], ['19:49', 'er', 'No reply after 47 min · moved to the desk'], ['19:50', 'ok', 'Faith took it over · Tilly paused on this booking']].map(([t, k, s]) => `<div class="o-e ${k}"><span class="o-at">${t}</span><span class="o-pt2"></span><span>${s}</span></div>`).join('')}
        </div>
        <div class="fn semi" style="margin:6px 0 8px">Venue contact</div>
        <div class="col gap6 fn">
          <div class="row gap8">${I('phone', 'mu')}<span class="tnum" style="white-space:nowrap">+254 7•• ••• 208</span>${oc('Checked 12 Nov', 'ok')}</div>
          <div class="row gap8">${I('phone', 'mu')}<span class="tnum" style="white-space:nowrap">+254 2•• ••• 650</span><span class="mu">front desk</span></div>
          <div class="row gap8">${I('chart-bar', 'mu')}<span class="mu">Usually replies in 25 min · 92% of 41 requests answered</span></div>
        </div>
      </div>
      <div>
        <div class="row between" style="margin-bottom:8px"><span class="fn semi">Call script</span><span class="cp mu">About 1 minute</span></div>
        <div class="o-script">
          <p class="o-say" style="font:var(--t-footnote);font-size:14px;line-height:19px">“Hello, this is Faith from Plansy. We sent you a WhatsApp booking for <b>6 people tonight at 8pm</b>, name <b>Achieng</b>. Can you take them?”</p>
          <p><span class="o-if">If yes:</span> ask for the table or area, note any terrace seat, then tap Mark confirmed.</p>
          <p><span class="o-if">If full:</span> ask for the nearest time today (7:30–9:30pm) and tap Offer a new time.</p>
          <p><span class="o-if">If they ask about money:</span> “Plansy charges you nothing. No deposit.”</p>
          <p style="margin:0"><span class="o-if">No answer twice:</span> offer the group their second pick.</p>
        </div>
      </div>
    </div>
    <div class="row gap8" style="padding:12px 16px;border-top:.5px solid var(--hair)">${ob('Call venue', { icon: 'phone-call' })}${ob('Mark confirmed', { kind: 'tinted', icon: 'check' })}${ob('Offer a new time', { kind: 'tinted' })}<span class="grow"></span></div>
  </div>
  <div class="col gap12">
    ${card("Achieng's group", `<div class="row gap8">${avStack(['Achieng', 'Imani', 'Nia', 'Liam', 'Sami'], 28)}<span class="fn mu">+1 guest</span></div>
      <div class="fn mu" style="margin-top:8px">Last told 19:32. Next update due by 20:05.</div>
      <div class="o-wa" style="margin-top:10px"><div class="o-b me"><div class="o-who">Plansy, to the group</div>Kanzi hasn't replied yet, so a person from our team is calling them now. You'll hear by 20:05.<span class="o-tm">draft</span></div></div>
      <div style="margin-top:10px">${ob('Send update to group', { icon: 'paper-plane-tilt', style: 'width:100%' })}</div>`)}
    ${card('If Kanzi says no', `<div class="col gap8">${[['lantern', 'Lantern House', '2nd in the vote · 4 of 6 · replies in 10 min'], ['skyline', 'Skyline Terrace', 'Fits 6 at 8pm · walk-in table likely']].map(([p, n, m]) => `<div class="row gap8">${ph(p, { w: 40, h: 40, cls: '', style: 'width:40px;height:40px;border-radius:8px' })}<div class="grow"><div class="fn semi">${n}</div><div class="cp mu">${m}</div></div><span class="fn pt semi">Ask</span></div>`).join('')}</div>`)}
    <div class="o-muted-box fn"><div class="semi">${I('user-switch')} Hand to a senior</div><div class="cp mu" style="margin-top:2px">For angry guests or a venue dispute. Joseph is on until 23:00.</div></div>
  </div>
</div></div></div>`);

/* =====================================================================
   X11: sources and switches. Licence class, risk, reliability, opt-outs, vendor and review-text switches.
   ===================================================================== */
const SRCS = [
  ['S1', 'Submissions|Promoters, venues, posters', 'Consented|Sent to us', 'Low', 'ok', 1.0, '1,204', 0, 'Live', true],
  ['S2', 'Claimed venues|Portal and their Instagram', 'Consented|Venue terms', 'Low', 'ok', 1.0, '312', 0, 'Live', true],
  ['S4', 'Event markup|Venue and ticket pages', 'Facts only|robots.txt kept', 'Low–med', 'in', .9, '486', 1, '2h ago', true],
  ['S5', 'Ticketing pages|Quicket, Mookh, Luma…', 'Facts and link|robots.txt kept', 'Medium', 'wn', .9, '742', 2, '40 min', true],
  ['S6', 'Venue websites|Hours, menus, events', 'Facts only|robots.txt kept', 'Medium', 'wn', .73, '2,960', 3, '1h ago', true],
  ['OV', 'Overture Maps|Places, 18 Nov release', 'Open data|CDLA 2.0', 'Low', 'ok', .82, '9,812', 0, '18 Nov', true],
  ['OSM', 'OpenStreetMap|Kenya, daily diff', 'Open data|ODbL, credit shown', 'Low', 'ok', .80, '6,430', 0, '04:00', true],
  ['S7', 'Google Maps via vendor|Places, ratings, reviews', "Not licensed|Founder's risk", 'Med–high', 'er', .78, '0', 0, 'Never', false],
  ['S8', 'Social pages via vendor|Instagram, Facebook', "Not licensed|Founder's risk", 'High', 'er', .71, '0', 3, 'Never', false],
  ['S10', 'Web search|Brave, gaps only', 'Facts only|Link back', 'Low–med', 'in', .5, '118', 0, '6h ago', true],
  ['S11', 'User signals|Mentions, check-ins', 'Consented|In-app', 'Low', 'ok', .4, '204', 0, 'Live', true],
];
desk('admin-sources', { group: 'ops', name: 'Admin: sources and switches (X11)', url: 'admin.plansy.app/sources' }, () => `<div class="ops">${aSide('sources')}
<div class="o-mainc">${aTop('Sources and switches', 'Where every fact comes from, what we may keep, and one-step off switches.')}
<div class="o-body" style="display:grid;grid-template-columns:1fr 340px;gap:16px;padding:16px 20px">
  <div class="o-card" style="overflow:hidden;align-self:start">
    <div class="o-ch"><span class="o-tt">Sources</span><span class="fn mu">Each field stores its source, fetch date and licence class</span><span class="grow"></span>${ob('Purge a source', { kind: 'danger', icon: 'trash' })}</div>
    <table class="o-otb">
      <thead><tr><th>Source</th><th>Licence class</th><th>Risk</th><th>Reliability</th><th class="o-num">Live</th><th class="o-num">Opt-outs</th><th>Last run</th><th>On</th></tr></thead>
      <tbody>${SRCS.map(([id, n, lic, risk, rk, rel, items, opt, last, on]) => `<tr class="${on ? '' : 'flag'}"><td style="white-space:nowrap"><div class="o-mn" style="font-size:14px">${n.split('|')[0]}</div><div class="o-subl"><b>${id}</b> · ${n.split('|')[1]}</div></td><td style="white-space:nowrap"><div class="${rk === 'er' ? 'er semi' : 'semi'}">${lic.split('|')[0]}</div><div class="o-subl">${lic.split('|')[1]}</div></td><td>${oc(risk, rk)}</td><td>${meter(rel, rel >= .85 ? 'ok' : rel >= .65 ? 'wn' : '')}</td><td class="o-num">${items}</td><td class="o-num ${opt ? 'semi' : 'mu'}">${opt}</td><td class="${on ? 'mu' : 'er semi'}" style="white-space:nowrap">${last}</td><td><span class="o-osw ${on ? 'on' : ''}"></span></td></tr>`).join('')}</tbody>
    </table>
    <div class="row" style="padding:10px 16px;border-top:.5px solid var(--hair)"><span class="cp mu grow">Reliability starts from the source type (claimed venue 1.0 to user mention 0.4) and moves with each verifier's corrections. We never bypass logins, CAPTCHAs or rate limits.</span></div>
  </div>
  <div class="col gap12">
    ${card('Paid data vendors', `<div class="col" style="gap:10px">
      <div class="row gap8"><div class="grow"><div class="fn semi">Google Maps places and ratings (S7)</div><div class="cp mu">Adapter: Apify · swap to DataForSEO or Outscraper</div></div><span class="o-osw"></span></div>
      <div class="row gap8"><div class="grow"><div class="fn semi">Public social pages (S8)</div><div class="cp mu">Adapter: Apify · 412 accounts listed</div></div><span class="o-osw"></span></div></div>
      <div class="o-muted-box cp" style="margin-top:12px"><div class="semi" style="color:var(--text)">${I('lock-simple')} Off by default</div><span class="mu">Turning one on spends money and needs Nilay's yes. Nothing paid while Plansy is not live (decision 40).</span></div>`, { right: oc('Off', '', 'power') })}
    ${card('Review text, per market', `<div class="cp mu" style="margin-bottom:8px">When off we keep only rating, count and dates. Reviewer names and photos are never stored.</div>
      ${[['Kenya', 'Founder decides · off at public launch', false, false], ['Kenya closed beta', 'Recommended on for beta only', false, false], ['EU and UK', 'Off, locked', false, true], ['United States', 'Off, locked', false, true]].map(([m, s, on, lock]) => `<div class="row gap8" style="padding:7px 0;border-top:.5px solid var(--hair)"><div class="grow"><div class="fn semi">${m}</div><div class="cp mu">${s}</div></div>${lock ? I('lock-simple', 'mu') : ''}<span class="o-osw ${on ? 'on' : ''} ${lock ? 'lock' : ''}"></span></div>`).join('')}`)}
    ${card('Recent opt-outs', `<div class="col gap8 fn">${[['Kanzi Rooftop', 'Instagram · “never read my page”', 'Today'], ['Thornhill Gardens', 'Website · robots.txt added', '28 Nov'], ['A promoter', 'Ticket pages · by email', '26 Nov']].map(([n, s, d]) => `<div class="row gap8"><span class="er">${I('prohibit')}</span><div class="grow"><div class="semi">${n}</div><div class="cp mu">${s}</div></div><span class="cp mu">${d}</span></div>`).join('')}</div>`)}
  </div>
</div></div></div>`);
}
