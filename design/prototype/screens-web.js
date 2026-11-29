/* Tonightly web screens (1440 wide): web app, guest vote, venue page, admin queue. Content is made up. */
function desk(id, meta, fn) { SCREENS.push({ id, ...meta, fn, kind: 'desk' }); }
const chromeBar = (url) => `<div class="chrome"><span class="d"></span><span class="d"></span><span class="d"></span><div class="url">${I('lock-simple')}${url}</div></div>`;
const webNav = (on = 'explore') => `<div class="dnav">${wordmark(34)}<div class="row" style="gap:26px;margin-left:16px">${[['explore', 'Explore'], ['events', 'Events'], ['plans', 'Plans'], ['seen', 'Seen']].map(([k, t]) => `<span class="nl ${on === k ? 'on' : ''}">${t}</span>`).join('')}</div><div class="grow"></div><div class="ask" style="height:46px;width:380px;border-radius:14px;box-shadow:inset 0 0 0 1.5px var(--line)">${IF('sparkle', 'spark')}<div class="q" style="font-size:14px">Ask Tilly anything</div></div><button class="btn sm sec">${I('device-mobile')}Get the app</button>${av('Amani', 38)}</div>`;

desk('web-home', { flow: 'web', name: 'Web: home and explore', next: 'web-place' }, () => `${chromeBar('tonightly.app/nairobi')}<div class="dmain">${webNav()}
<div style="background:var(--nightg);color:#fff;position:relative;overflow:hidden">
  <div style="position:absolute;right:120px;top:-40px;opacity:.95">${mark(360, '#C7B4FF', .18)}</div>
  <div class="dwrap" style="padding-top:56px;padding-bottom:56px;position:relative">
    <div class="ov" style="color:var(--glow-300)">Friday 5 Dec · Nairobi</div>
    <div class="dxl" style="margin-top:10px;font-size:60px;line-height:64px;max-width:640px">What's on tonight?</div>
    <div class="blg" style="color:#E9E3FF;margin-top:10px">4,820 places and 312 events, checked this week.</div>
    <div class="ask" style="margin-top:26px;width:720px;height:64px">${IF('sparkle', 'spark')}<div class="q" style="font-size:16px">Ask for anything: "quiet dinner for 4 in Karen, vegetarian, under 3k"</div><button class="btn sm">Ask Tilly</button></div>
    <div class="row" style="gap:8px;margin-top:14px">${['Dinner for 6 in Kilimani', 'Live music tonight', 'Sunday brunch with kids', 'Business events this month', 'Rooftops'].map(t => `<span class="chip sm" style="background:#ffffff1a;color:#fff;box-shadow:inset 0 0 0 1px #ffffff33">${t}</span>`).join('')}</div>
  </div>
</div>
<div class="dwrap" style="padding-top:36px;padding-bottom:40px">
  <div class="row between"><div class="t2">${IF('confetti', 'act')} Events tonight</div><span class="link">See all 46</span></div>
  <div class="grid4" style="margin-top:16px">${[...EV, { name: 'Salsa social', where: 'Casa Habana Club · Kilimani', when: 'Tonight · 9pm', price: 'KSh 500', art: 'music', v: 2, fresh: 'Checked 1h ago' }].map(e => eventCard(e, 'auto').replace('width:autopx', 'width:auto')).join('')}</div>
  <div class="row between" style="margin-top:36px"><div class="t2">Collections for every occasion</div></div>
  <div class="grid4" style="margin-top:16px;grid-template-columns:repeat(6,1fr)">${[['Date nights', 'dinner', 0], ['Big groups', 'grill', 0], ['Sunday brunch', 'brunch', 0], ['Late night eats', 'grill', 1], ['Rooftops', 'rooftop', 0], ['Business this month', 'expo', 0]].map(([t, a, v]) => artBox(a, v, 'height:150px;border-radius:18px', `<div style="position:absolute;inset:0;background:linear-gradient(180deg,transparent 40%,#1C1A21CC)"></div><div class="lbl" style="position:absolute;left:14px;bottom:12px;color:#fff;font-size:15px;z-index:2">${t}</div>`)).join('')}</div>
</div></div>`);

desk('web-place', { flow: 'web', name: 'Web: place page', next: 'web-guest' }, () => `${chromeBar('tonightly.app/nairobi/saffron-yard')}<div class="dmain">${webNav()}
<div class="dwrap" style="padding-top:28px">
  <div class="cap mu">Nairobi › Westlands › Restaurants</div>
  <div class="row between" style="margin-top:8px;align-items:flex-end"><div><div class="dsp">Saffron Yard</div><div class="blg tx2" style="margin-top:4px">Modern Indian grill · Westlands · KSh 2,400 a head</div></div><div class="row" style="gap:8px"><button class="btn sm ghost">${I('export')}Share</button><button class="btn sm ghost">${I('heart')}Save</button></div></div>
  <div style="display:grid;grid-template-columns:2fr 1fr 1fr;grid-template-rows:170px 170px;gap:10px;margin-top:20px;border-radius:22px;overflow:hidden">${artBox('dinner', 0, 'grid-row:span 2')}${artBox('grill', 0, '')}${artBox('dinner', 1, '')}${artBox('dinner', 2, '')}${artBox('music', 1, '')}</div>
  <div style="display:grid;grid-template-columns:1fr 400px;gap:40px;margin-top:28px">
    <div>
      <div class="row" style="gap:12px">${vmark('Verified by venue', 'pill')}${fresh('Hours checked 2 days ago', 'pill')}${badge('New this week', 'b-new')}</div>
      <div class="row" style="gap:12px;margin-top:20px">${[['Friends', '4.6', '4 friends'], ['Tonightly', '4.4', '212 takes'], ['Google', '4.5', 'live, 1.2k reviews']].map(([s, r, n]) => `<div class="soft grow" style="padding:14px 16px"><div class="cap mu">${s}</div><div class="row" style="gap:6px"><span class="disp" style="font-size:28px;font-weight:800">${r}</span>${IF('star', 'glt')}</div><div class="cap mu">${n}</div></div>`).join('')}</div>
      <div class="t3" style="margin-top:26px">What people say</div>
      <div class="b tx2" style="margin-top:6px">Takes love the tandoori lamb, the live band on Fridays and the big round tables for groups. A few say service is slow when it's full.</div>
      <div class="notice n-wn" style="margin-top:18px">${IF('warning-circle')}<span><b>Peanuts:</b> 6 dishes contain nuts; 18 are nut-free. Allergy info from the venue, 24 Nov.</span></div>
    </div>
    <div class="card" style="padding:22px;align-self:start">
      <div class="t3">Book a table</div><div class="cap mu" style="margin-top:2px">Books by WhatsApp · usually replies in 20 min</div>
      <div class="row" style="gap:8px;margin-top:16px"><div class="inp grow">${I('calendar')}Fri 5 Dec</div><div class="inp grow">${I('clock')}8:00pm</div><div class="inp" style="width:90px">${I('users')}5</div></div>
      <button class="btn full" style="margin-top:14px">Ask Tilly to book</button>
      <button class="btn full glow" style="margin-top:8px">${IF('users-three')}Start a plan with friends</button>
      <div class="cap mu" style="margin-top:12px;text-align:center">No deposit. Nothing is charged to request.</div>
    </div>
  </div>
</div></div>`);

desk('web-guest', { flow: 'web', name: 'Web: plan page for a guest (vote by link, no app)', next: 'venue-claim' }, () => `${chromeBar('tonightly.app/p/fri-dinner')}<div class="dmain" style="background:var(--bg)">
<div class="row between" style="padding:20px 48px">${wordmark(32)}<span class="cap mu">No app needed</span></div>
<div style="max-width:680px;margin:0 auto;padding:10px 24px 40px">
  <div class="card" style="padding:26px;background:var(--nightg);color:#fff">
    <div class="row" style="gap:12px">${av('Amani', 44)}<div><div class="lbl" style="color:#E9E3FF">Amani invited you to</div><div class="t1">Friday dinner</div></div></div>
    <div class="row" style="gap:18px;margin-top:16px;color:#E9E3FF" class="b">${I('calendar')} Fri 5 Dec · 7:30 – 10pm <span>${I('users')} 5 people</span><span>${I('timer')} Votes close 6pm</span></div>
  </div>
  <div class="card flat" style="padding:20px;margin-top:16px">
    <div class="t3">First, who are you?</div><div class="cap mu" style="margin-top:2px">So the crew knows your vote, and we can text you the plan. Your number is only used for this plan.</div>
    <div class="row" style="gap:10px;margin-top:14px"><div class="grow"><label class="flabel">First name</label><div class="inp">Imani</div></div><div class="grow"><label class="flabel">Phone (for a one-time code)</label><div class="inp">+254 7•• ••• •••</div></div><button class="btn sm" style="align-self:flex-end;height:44px">Send code</button></div>
  </div>
  <div class="t3" style="margin-top:24px">Vote on the spots</div>
  <div class="col" style="gap:12px;margin-top:12px">${[['Saffron Yard', 'Modern Indian grill · Westlands · KSh 2,400', 'dinner', 0, 'in'], ['Lantern House', 'Rooftop grill · Westlands · KSh 1,800', 'rooftop', 0, 'maybe'], ['Kiko\'s Kitchen', 'Street food · Westlands · KSh 900', 'grill', 0, '']].map(([n, m, a, v, on]) => `<div class="card flat row" style="padding:14px;gap:16px">${artBox(a, v, 'width:84px;height:84px;border-radius:16px;flex:none')}<div class="grow"><div class="t3">${n}</div><div class="cap mu">${m}</div></div><div class="hud" style="width:300px"><div class="in ${on === 'in' ? 'on' : ''}">${IF('heart')}In</div><div class="maybe ${on === 'maybe' ? 'on' : ''}">${I('hand-palm')}Maybe</div><div class="pass">${I('x')}Pass</div></div></div>`).join('')}</div>
  <div class="row between" style="margin-top:20px"><span class="lbl mu">${I('calendar-x')} <span class="link">I can't make it</span></span><button class="btn">Send my votes</button></div>
  <div class="notice n-dusk" style="margin-top:20px">${I('device-mobile')}<span>Get the app later and your votes and plans come with you.</span></div>
</div></div>`);

const venueSide = (on) => `<div class="side"><div style="padding:0 10px 18px">${wordmark(30)}<div class="cap mu" style="margin-top:4px">for venues</div></div>${[['storefront', 'Listing', 'listing'], ['book-open-text', 'Menu & allergens', 'menu'], ['calendar-check', 'Bookings', 'bookings', '3'], ['chat-circle-text', 'Takes', 'takes'], ['chart-line-up', 'Insights', 'insights']].map(([ic, t, k, c]) => `<div class="si ${on === k ? 'on' : ''}">${I(ic)}${t}${c ? `<span class="cnt">${c}</span>` : ''}</div>`).join('')}<div class="grow"></div><div class="soft" style="padding:14px"><div class="lbl">Free plan</div><div class="cap mu" style="margin-top:2px">Claim, fix and see bookings. Inbox and insights come with the paid plan.</div></div></div>`;

desk('venue-claim', { flow: 'web', name: 'Venue page: claim your listing', next: 'venue-dash' }, () => `${chromeBar('venues.tonightly.app/claim')}<div class="dmain" style="display:flex">${venueSide('listing')}
<div class="grow" style="padding:40px 56px;overflow:auto">
  <div class="ov prt">Claim your listing</div><div class="dsp" style="margin-top:8px">Is this your place?</div>
  <div class="blg tx2" style="margin-top:6px">Claim it free to fix your hours, menu, photos and allergy info, and to see bookings from Tonightly.</div>
  <div style="display:grid;grid-template-columns:1.1fr 1fr;gap:28px;margin-top:28px">
    <div class="card" style="overflow:hidden">${artBox('dinner', 0, 'height:180px')}<div style="padding:18px 20px"><div class="t2">Saffron Yard</div><div class="b tx2">Modern Indian grill · Woodvale Grove, Westlands</div>
      <div class="row" style="gap:10px;margin-top:12px">${badge('Not claimed', 'b-promo')}${fresh('Found by our team, 3 days ago', 'old')}</div>
      <div class="cap mu" style="margin-top:12px">Listed number: +254 7•• ••• 214 (from your Google profile)</div></div></div>
    <div class="col" style="gap:12px">
      ${[['1', 'Get a code', 'We send a 6-digit code to the listed WhatsApp or phone number.', 'done'], ['2', 'Enter the code', 'Or upload a business permit if the number has changed.', 'now'], ['3', 'Check your details', 'Hours, menu, photos and allergy info. Takes about 10 minutes.', '']].map(([n, t, d, s]) => `<div class="card flat row" style="padding:16px 18px;gap:14px;align-items:flex-start;${s === 'now' ? 'box-shadow:inset 0 0 0 2px var(--pr)' : ''}"><span style="width:32px;height:32px;border-radius:16px;display:grid;place-items:center;font-weight:800;flex:none;${s === 'done' ? 'background:var(--succ);color:#fff' : s === 'now' ? 'background:var(--pr);color:#fff' : 'background:var(--sf2);color:var(--mu)'}">${s === 'done' ? IB('check') : n}</span><div class="grow"><div class="lbl" style="font-size:15px">${t}</div><div class="cap mu" style="margin-top:2px">${d}</div>${s === 'now' ? `<div class="row" style="gap:8px;margin-top:12px">${[4, 8, 1, '', '', ''].map(d => `<div class="inp" style="width:44px;justify-content:center;font-size:18px;font-weight:800;${d === '' ? '' : 'box-shadow:inset 0 0 0 2px var(--pr)'}">${d}</div>`).join('')}<button class="btn sm" style="margin-left:8px;height:44px">Verify</button></div>` : ''}</div></div>`).join('')}
      <div class="cap mu">Not your place? <span class="link">Report it</span>. Want it removed? <span class="link">Ask us</span>, done within 24 hours.</div>
    </div>
  </div>
</div></div>`);

desk('venue-dash', { flow: 'web', name: 'Venue page: edit listing and bookings', next: 'admin' }, () => `${chromeBar('venues.tonightly.app/saffron-yard')}<div class="dmain" style="display:flex">${venueSide('bookings')}
<div class="grow" style="padding:32px 40px;overflow:auto">
  <div class="row between"><div><div class="row" style="gap:10px"><div class="t1">Saffron Yard</div>${vmark('Claimed and verified', 'pill')}</div><div class="cap mu" style="margin-top:4px">Last updated by you 2 days ago · Your page has 1,240 views this week</div></div><button class="btn sm ghost">${I('eye')}View public page</button></div>
  <div style="display:grid;grid-template-columns:1fr 1.25fr;gap:24px;margin-top:24px">
    <div class="col" style="gap:20px">
      <div class="card flat" style="padding:20px"><div class="row between"><div class="t3">Opening hours</div>${fresh('Confirmed 2 days ago')}</div>
        <div class="col" style="gap:8px;margin-top:14px">${[['Mon – Thu', '12:00pm', '10:30pm'], ['Fri – Sat', '12:00pm', '12:00am', 1], ['Sunday', '11:00am', '9:30pm']].map(([d, a, b, e]) => `<div class="row" style="gap:8px"><span class="lbl" style="width:90px">${d}</span><div class="inp grow">${a}</div><span class="mu">–</span><div class="inp grow ${e ? 'edited' : ''}">${b}</div></div>`).join('')}</div>
        <div class="row between" style="margin-top:14px"><span class="cap mu">${I('plus')} Add a holiday closure</span><button class="btn sm">Save hours</button></div></div>
      <div class="card flat" style="padding:20px"><div class="row between"><div class="t3">Allergens by dish</div><span class="cap prt" style="font-weight:700">18 of 24 done</span></div>
        <table class="tbl" style="margin-top:8px"><tr><th>Dish</th><th>Nuts</th><th>Gluten</th><th>Dairy</th><th>Veg</th></tr>${[['Tandoori lamb chops', 0, 0, 1, 0], ['Paneer tikka platter', 0, 0, 1, 1], ['Saffron kulfi', 1, 0, 1, 1]].map(([n, ...f]) => `<tr><td class="lbl">${n}</td>${f.map((x, i) => `<td>${x ? (i === 3 ? `<span class="okt">${IF('leaf')}</span>` : `<span class="wnt">${IF('warning-circle')}</span>`) : `<span class="mu">–</span>`}</td>`).join('')}</tr>`).join('')}</table>
        <div class="notice n-dusk" style="margin-top:12px">${IF('seal-check')}<span>Finish all 24 to earn the <b>Info verified</b> mark on your page.</span></div></div>
    </div>
    <div class="card flat" style="padding:20px">
      <div class="row between"><div class="t3">Bookings from Tonightly</div><div class="seg" style="width:240px"><div class="on">Upcoming</div><div>Past</div></div></div>
      <table class="tbl" style="margin-top:12px"><tr><th>When</th><th>Name</th><th>Party</th><th>How</th><th>Status</th></tr>
      ${[['Fri 5 Dec · 8:00pm', 'Amani', '5', 'WhatsApp', badge('Confirmed', 'b-ok')], ['Fri 5 Dec · 8:30pm', 'Halima', '8', 'WhatsApp', badge('New request', 'b-new')], ['Sat 6 Dec · 1:00pm', 'Dev', '4', 'Call', badge('Confirmed', 'b-ok')], ['Sat 6 Dec · 7:45pm', 'Otieno', '12', 'Human concierge', badge('Deposit asked', 'b-wn')], ['Sun 7 Dec · 12:30pm', 'Zara', '6', 'WhatsApp', badge('Confirmed', 'b-ok')]].map(([w, n, p, h, s], i) => `<tr class="${i === 1 ? 'sel' : ''}"><td class="lbl">${w}</td><td>${n}</td><td>${p}</td><td class="mu">${h}</td><td>${s}</td></tr>`).join('')}</table>
      <div class="card" style="padding:16px;margin-top:16px;box-shadow:inset 0 0 0 2px var(--pr)"><div class="lbl">Halima · table for 8 · Fri 8:30pm</div><div class="cap mu" style="margin-top:2px">Sent by Tonightly's booking assistant to your WhatsApp at 5:12pm. You can also reply there.</div><div class="row" style="gap:8px;margin-top:12px"><button class="btn sm">Accept</button><button class="btn sm sec">Offer another time</button><button class="btn sm danger">Decline</button></div></div>
    </div>
  </div>
</div></div>`);

desk('admin', { flow: 'web', name: 'Admin: verification queue', next: 'web-home' }, () => {
  const Q = [['Afro House Sundowner', 'Event', 'Instagram + ticket page', .86, 'wn'], ['Kanzi Rooftop', 'New venue', 'Grid scan + Instagram', .74, 'wn'], ['Bean & Bloom closing?', 'Closure', '1 user report', .52, 'er'], ['Savanna Tech Expo', 'Business event', 'Organiser site', .81, 'wn'], ['Thornhill brunch, Dec', 'Partner offer', 'Hotel email', .93, 'ok'], ['Laugh Lab open mic', 'Event', 'Poster forwarded', .68, 'wn']];
  const col = { ok: 'var(--succ)', wn: 'var(--warn-300)', er: 'var(--er)' };
  return `${chromeBar('admin.tonightly.app/queue')}<div class="dmain" style="display:flex">
<div class="side" style="width:220px"><div style="padding:0 10px 18px">${wordmark(28)}<div class="cap mu" style="margin-top:4px">Admin</div></div>${[['check-square-offset', 'Verify queue', 1, '24'], ['flag', 'Reports', 0, '6'], ['storefront', 'Claims', 0, '3'], ['robot', 'Agent log', 0], ['chart-bar', 'Data quality', 0], ['currency-circle-dollar', 'Cost', 0]].map(([ic, t, on, c]) => `<div class="si ${on ? 'on' : ''}">${I(ic)}${t}${c ? `<span class="cnt">${c}</span>` : ''}</div>`).join('')}</div>
<div style="width:560px;border-right:1px solid var(--line);padding:24px 20px;overflow:auto;flex:none">
  <div class="row between"><div class="t2">Verify queue</div><span class="cap mu">Target: within 2h for the next 48h</span></div>
  <div class="row" style="gap:6px;margin-top:12px">${chip('All 24', true)}${chip('Events 11')}${chip('New venues 5')}${chip('Closures 3')}${chip('Business 5')}</div>
  <table class="tbl" style="margin-top:12px"><tr><th>Item</th><th>Type</th><th>Confidence</th></tr>${Q.map(([n, t, s, c, k], i) => `<tr class="${i === 0 ? 'sel' : ''}"><td><div class="lbl">${n}</div><div class="cap mu">${s}</div></td><td><span class="badge b-promo">${t}</span></td><td><div class="conf"><span class="bar"><span style="width:${c * 100}%;background:${col[k]}"></span></span>${c.toFixed(2)}</div></td></tr>`).join('')}</table>
  <div class="cap mu" style="margin-top:12px">0.90+ publishes on its own (5% spot-checked). New venues, closures and new sources always come here.</div>
</div>
<div class="grow" style="padding:24px 28px;overflow:auto">
  <div class="row between"><div><div class="row" style="gap:8px">${badge('Event', 'b-dusk')}${badge('Human check: 18+', 'b-wn')}</div><div class="t1" style="margin-top:8px">Afro House Sundowner</div></div><div class="conf" style="font-size:22px"><span class="bar" style="width:120px;height:10px;border-radius:5px"><span style="width:86%;background:var(--warn-300)"></span></span>0.86</div></div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:18px">
    <div class="card flat" style="padding:16px"><div class="ov mu">Source · Instagram post, 2h ago</div>${artBox('music', 0, 'height:170px;border-radius:14px;margin-top:10px')}<div class="cap tx2" style="margin-top:10px">"SAT 6 DEC · AFRO HOUSE SUNDOWNER · Lantern House rooftop · 4PM till late · Early bird 1k · tickets link in bio"</div><div class="cap link" style="margin-top:8px">${I('arrow-square-out')} Open source</div></div>
    <div class="card flat" style="padding:16px"><div class="ov mu">Extracted fields</div>
      ${[['Name', 'Afro House Sundowner', .98], ['Date', 'Sat 6 Dec 2026', .97], ['Time', '4:00pm – 11:00pm', .71, 'End time guessed from "till late"'], ['Venue', 'Lantern House (matched)', .95], ['Price', 'KSh 1,500 – 2,500', .88], ['Ticket link', 'Promoter\'s ticket page', .9], ['Age', '18+', .8]].map(([k, v, c, n]) => `<div style="padding:7px 0;border-bottom:1px solid var(--line)"><div class="row between"><span class="cap mu">${k}</span><span class="cap" style="font-weight:800;color:${c < .8 ? 'var(--wn)' : 'var(--succ)'}">${c.toFixed(2)}</span></div><div class="inp ${c < .8 ? 'edited' : ''}" style="height:34px;margin-top:4px;box-shadow:${c < .8 ? 'inset 0 0 0 2px var(--warn-300)' : 'none'};padding:0">${v}</div>${n ? `<div class="cap wnt">${n}</div>` : ''}</div>`).join('')}
    </div>
  </div>
  <div class="row" style="gap:10px;margin-top:18px"><button class="btn sm" style="background:var(--succ);color:#fff">${IB('check')}Approve</button><button class="btn sm sec">${I('pencil-simple')}Edit</button><button class="btn sm ghost">${I('git-merge')}Merge</button><button class="btn sm ghost">${I('chat-circle')}Ask organiser</button><div class="grow"></div><button class="btn sm danger">${I('x')}Reject</button></div>
  <div class="cap mu" style="margin-top:10px">Second source found: promoter's ticket page (same date, price). Keyboard: A approve · E edit · R reject</div>
</div></div>`;
});
