/* Tonightly app screens (iPhone 16 Pro, 393 x 852). Content is made up. */
const SCREENS = [];
function screen(id, meta, fn) { SCREENS.push({ id, ...meta, fn, kind: 'phone' }); }

/* ================= 1. First open and onboarding ================= */
screen('splash', { flow: 'start', name: 'Splash (first open only)', next: 'welcome' }, () => `
<div style="position:absolute;inset:0;background:var(--nightg)"></div>
${sb(true)}
<div class="main" data-go="welcome" style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:26px;padding-bottom:80px">
  <div class="rise" style="filter:drop-shadow(0 18px 40px #FF8A4C55)">${mark(150, '#C7B4FF', .24)}</div>
  <div class="pop" style="animation-delay:.4s">${wordmark(46, true)}</div>
  <div class="blg" style="color:#E9E3FF;opacity:.9;margin-top:-8px">Tonight, sorted.</div>
</div>
<div class="cap" style="position:absolute;bottom:44px;width:100%;text-align:center;color:#C7B4FF">Nairobi</div>
${hb(true)}`);

screen('welcome', { flow: 'start', name: 'Welcome and sign in', next: 'persona' }, () => `
<div style="position:absolute;inset:0 0 auto 0;height:470px;background:var(--nightg)"></div>
${sb(true)}
<div class="main" style="display:flex;flex-direction:column">
  <div style="display:flex;justify-content:center;padding-top:6px;position:relative">${crewArt(353, 300)}</div>
  <div style="flex:1;background:var(--bg);border-radius:32px 32px 0 0;margin-top:-6px;padding:28px 24px 0;position:relative">
    <div class="dsp">Tonight, sorted.</div>
    <div class="blg tx2" style="margin-top:8px">Suggest a spot, vote with your crew, and we'll book it.</div>
    <div class="col" style="gap:10px;margin-top:24px">
      <button class="btn full" data-go="persona">${I('device-mobile')}Continue with phone number</button>
      <div class="row" style="gap:10px"><button class="btn ghost" style="flex:1" data-go="persona">${IF('apple-logo')}Apple</button><button class="btn ghost" style="flex:1" data-go="persona">${IB('google-logo')}Google</button></div>
      <div class="lbl" style="text-align:center;margin-top:6px"><span class="link" data-go="home">Just look around first</span></div>
    </div>
  </div>
</div>${hb()}`);

const obHead = (n, back) => `<div class="hdr" style="padding-top:2px"><div class="ibtn" data-go="${back}">${I('caret-left')}</div><div class="steps grow" style="padding:0 18px">${[1, 2, 3, 4].map(i => `<span class="${i <= n ? 'on' : ''}"></span>`).join('')}</div><span class="lbl mu" data-go="home" style="width:40px">Skip</span></div>`;

screen('persona', { flow: 'start', name: 'Persona (tap 1 of 3)', next: 'diet' }, () => {
  const P = [['student', 'graduation-cap', 'Student', 'Cheap eats, late nights, campus crews', '#FFB54F', '#221C2B'], ['briefcase', 'briefcase', 'Professional', 'After-work drinks, dinners, business events', '#5B2EDB', '#fff', true], ['family', 'baby-carriage', 'Family', 'Kid-friendly brunches, weekends, staycations', '#FF4F8B', '#221C2B'], ['visitor', 'airplane-tilt', 'Visiting Nairobi', 'The best of the city, safely sorted', '#0E7A50', '#fff']];
  return `${sb()}${obHead(1, 'welcome')}
<div class="main pad">
  <div class="t1" style="margin-top:10px">First, who's going out?</div>
  <div class="b tx2" style="margin-top:6px">Pick one. It sets your first picks, and you can change it any time.</div>
  <div class="col" style="gap:12px;margin-top:24px">
  ${P.map(([k, ic, t, d, bg, fg, on]) => `<div class="card flat row" data-go="diet" style="padding:16px;gap:14px;${on ? 'box-shadow:inset 0 0 0 2px var(--pr);background:var(--pr-soft)' : ''}">
    <div style="width:56px;height:56px;border-radius:18px;background:${bg};color:${fg};display:grid;place-items:center;font-size:28px">${IF(ic)}</div>
    <div class="grow"><div class="t3">${t}</div><div class="cap mu" style="margin-top:2px">${d}</div></div>
    <div style="width:26px;height:26px;border-radius:13px;${on ? 'background:var(--pr);color:var(--on-pr)' : 'box-shadow:inset 0 0 0 2px var(--line)'};display:grid;place-items:center;font-size:15px">${on ? IB('check') : ''}</div></div>`).join('')}
  </div>
</div>
<div class="sticky-bot"><button class="btn full" data-go="diet">Next</button></div>${hb()}`;
});

screen('diet', { flow: 'start', name: 'Diet, faith and allergies', next: 'budget' }, () => {
  const D = [['Halal', 1], ['Vegetarian'], ['Vegan'], ['Jain'], ['Hindu vegetarian'], ['Pescatarian'], ['No pork', 1], ['No alcohol'], ['Kosher']];
  const A = [['Peanuts', 'circles-three', 1], ['Tree nuts', 'tree'], ['Gluten', 'grains'], ['Dairy', 'drop'], ['Shellfish', 'shrimp'], ['Eggs', 'egg', 0], ['Soy', 'plant'], ['Sesame', 'grains-slash'], ['Fish', 'fish']];
  return `${sb()}${obHead(2, 'persona')}
<div class="main pad" style="padding-bottom:120px">
  <div class="t1" style="margin-top:10px">What do you never eat?</div>
  <div class="b tx2" style="margin-top:6px">Allergies and no-gos, so we never suggest the wrong place.</div>
  <div class="ov mu" style="margin:22px 0 10px">Diet and faith</div>
  <div class="chips wrap" style="padding:0">${D.map(([t, on]) => chip(t, on, on ? 'check' : '')).join('')}</div>
  <div class="ov mu" style="margin:22px 0 10px">Allergies</div>
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
  ${A.map(([t, ic, on]) => `<div class="col" style="align-items:center;gap:6px;padding:14px 4px 12px;border-radius:18px;${on ? 'background:var(--er-bg);box-shadow:inset 0 0 0 2px var(--er)' : 'background:var(--sf);box-shadow:inset 0 0 0 1px var(--line)'}"><span style="font-size:28px;color:${on ? 'var(--er)' : 'var(--tx2)'}">${on ? IF(ic) : I(ic)}</span><span class="lbl" style="font-size:13px">${t}</span></div>`).join('')}
  </div>
  <div class="notice n-plain" style="margin-top:16px">${I('lock-simple')}<span>Only you see this. In a group plan, Tilly just filters places. It never names who has which allergy.</span></div>
</div>
<div class="sticky-bot"><button class="btn full" data-go="budget">Next</button></div>${hb()}`;
});

screen('budget', { flow: 'start', name: 'Budget and areas', next: 'consent' }, () => {
  const Ar = [['Westlands', 1], ['Kilimani', 1], ['Lavington'], ['Karen'], ['CBD'], ['Kileleshwa'], ['Parklands'], ['Gigiri'], ['Upper Hill'], ['Runda']];
  return `${sb()}${obHead(3, 'diet')}
<div class="main pad" style="padding-bottom:120px">
  <div class="t1" style="margin-top:10px">Your usual night out</div>
  <div class="b tx2" style="margin-top:6px">Roughly what you spend a head, and where you like to go.</div>
  <div class="card flat" style="padding:18px;margin-top:22px">
    <div class="row between"><span class="lbl">Spend a head</span><span class="badge b-dusk">${I('lock-simple')}Private</span></div>
    <div class="disp" style="font-size:34px;font-weight:800;margin:12px 0 4px;letter-spacing:-.6px">KSh 1,500 – 3,000</div>
    <div style="position:relative;height:28px;margin-top:10px"><div style="position:absolute;top:12px;left:0;right:0;height:5px;border-radius:3px;background:var(--line)"></div><div style="position:absolute;top:12px;left:22%;right:44%;height:5px;border-radius:3px;background:var(--pr)"></div>
      ${[22, 56].map(x => `<div style="position:absolute;top:2px;left:calc(${x}% - 12px);width:24px;height:24px;border-radius:12px;background:#fff;box-shadow:0 2px 6px #2A214040,0 0 0 2px var(--pr)"></div>`).join('')}</div>
    <div class="row between cap mu"><span>KSh 500</span><span>KSh 8,000+</span></div>
    <div class="cap mu" style="margin-top:10px">Crews only see "fits budget". Never your number.</div>
  </div>
  <div class="ov mu" style="margin:24px 0 10px">Areas you go out in</div>
  <div class="chips wrap" style="padding:0">${Ar.map(([t, on]) => chip(t, on, on ? 'map-pin' : '')).join('')}</div>
</div>
<div class="sticky-bot"><button class="btn full" data-go="consent">Next</button></div>${hb()}`;
});

screen('consent', { flow: 'start', name: 'Location and contacts consent (Kenya DPA)', next: 'home' }, () => `
${sb()}${obHead(4, 'budget')}
<div class="main pad" style="padding-bottom:110px">
  <div class="t1" style="margin-top:10px">Two quick asks</div>
  <div class="b tx2" style="margin-top:6px">Both are optional. Say no and the app still works.</div>
  <div class="card flat" style="padding:18px;margin-top:20px">
    <div class="row"><div style="width:44px;height:44px;border-radius:14px;background:var(--pr-soft);color:var(--pr-tx);display:grid;place-items:center;font-size:24px">${IF('navigation-arrow')}</div><div class="t3">Where are you tonight?</div></div>
    <div class="b tx2" style="margin-top:10px">We use your location to show what's open near you. Only while you're using the app. We never sell it.</div>
    <div class="row" style="margin-top:14px;gap:8px"><button class="btn sm" style="flex:1">Allow while using</button><button class="btn sm ghost" style="flex:1">Not now</button></div>
  </div>
  <div class="card flat" style="padding:18px;margin-top:12px">
    <div class="row"><div style="width:44px;height:44px;border-radius:14px;background:var(--flare-bg);color:var(--ac-tx);display:grid;place-items:center;font-size:24px">${IF('address-book')}</div><div class="t3">Find your crew</div></div>
    <div class="b tx2" style="margin-top:10px">We check your contacts to find friends already here. Numbers are scrambled on your phone first, and we don't keep the ones that don't match.</div>
    <div class="row" style="margin-top:14px;gap:8px"><button class="btn sm" style="flex:1">Find my crew</button><button class="btn sm ghost" style="flex:1">Invite by link</button></div>
  </div>
  <div class="notice n-dusk" style="margin-top:14px">${I('shield-check')}<span><b>Your rights under Kenya's Data Protection Act 2019:</b> you can say no, change your mind in Settings, get a copy of your data, or delete it at any time.</span></div>
</div>
<div class="sticky-bot"><button class="btn full" data-go="home">Show me tonight</button></div>${hb()}`);

/* ================= 2. Tonight, Ask and discovery ================= */
const EV = [
  { name: 'Afro House Sundowner', where: 'Lantern House rooftop · Westlands', when: 'Tonight · 5pm – 11pm', price: 'KSh 1,500', art: 'music', badge: badge('Live tonight', 'b-live'), fresh: 'Checked 2h ago' },
  { name: 'Laugh Lab: open mic', where: 'The Copper Pot · Lavington', when: 'Tonight · 8pm', price: 'KSh 800', art: 'comedy', badge: badge('Almost full', 'b-wn'), fresh: 'Checked 4h ago', go: 'event' },
  { name: 'Jazz on the Terrace', where: 'Mercato Verde · Kilimani', when: 'Tonight · 7:30pm', price: 'Free entry', art: 'music', v: 1, fresh: 'Checked today' },
];
screen('home', { flow: 'tonight', name: 'Tonight (home)', dark: true, next: 'ask' }, () => `
${sb()}
<div class="main" style="padding-bottom:20px">
  <div class="row pad" style="padding-top:4px">
    <div class="grow"><div class="cap mu row" style="gap:4px">${IF('map-pin')}<b style="color:var(--tx)">Westlands</b>${I('caret-down')}</div><div class="t1" style="margin-top:2px">Good evening, Amani</div></div>
    <div class="ibtn" data-go="notifs">${I('bell')}<span class="ndot"></span></div>
  </div>
  <div class="pad" style="margin-top:16px"><div class="ask" data-go="ask">${IF('sparkle', 'spark')}<div class="q">Ask for anything: "rooftop for 6, halal, under 2k"</div><div class="mic">${IF('microphone')}</div></div></div>
  <div class="chips" style="margin-top:12px">${['Dinner for 6 in Kilimani', 'Live music under 1.5k', 'Walk in within the hour', 'Sunday brunch with kids'].map(t => `<span class="chip tilly sm" data-go="ask">${IF('sparkle')}${t}</span>`).join('')}</div>

  <div class="pad" style="margin-top:20px"><div class="card" data-go="huddle" style="padding:16px;background:var(--nightg);box-shadow:var(--sh-lg);color:#fff">
    <div class="row between"><span class="badge b-glow">${IF('timer')}Huddle closes 6pm</span><span class="cap" style="color:#E9E3FF">Amani's crew</span></div>
    <div class="t2" style="margin-top:12px">Friday dinner: 4 spots pitched</div>
    <div class="row" style="margin-top:12px"><span class="avs">${['Wanjiru', 'Kamau', 'Brian', 'Achieng', 'Zara'].map((n, i) => av(n, 30)).join('')}</span><span class="cap grow" style="color:#E9E3FF">3 of 5 voted. You haven't yet.</span><button class="btn xs glow" data-go="huddle">Vote</button></div>
  </div></div>

  <div class="sec-h"><span class="t3">${IF('confetti', 'act')}Events tonight</span><span class="link">See all</span></div>
  <div class="hscroll">${EV.map(e => eventCard(e, 250)).join('')}</div>

  <div class="sec-h"><span class="t3">${IF('lightning', 'glt')}Right now</span><span class="cap mu">Walk in within the hour</span></div>
  <div class="pad"><div class="card flat" style="padding:4px 14px">
  ${[['Kiko\'s Kitchen', 'Street food · 8 min walk', 'Space now', 'b-ok', 'grill', 0, 'waitlist'], ['Bean & Bloom', 'Café, open till 11pm · 6 min', 'Quiet', 'b-ok', 'cafe', 0, 'place'], ['Ember & Ash', 'Grill house · 14 min drive', '~15 min wait', 'b-wn', 'grill', 1, 'place']].map(([n, m, b, k, a, v, go]) => `<div class="list-row" data-go="${go}">${artBox(a, v, 'width:52px;height:52px;border-radius:14px;flex:none')}<div class="grow"><div class="lbl">${n}</div><div class="cap mu">${m}</div></div>${badge(b, k)}</div>`).join('')}
  </div></div>

  <div class="sec-h"><span class="t3">${IF('star-four', 'act')}New this week</span><span class="link" data-go="explore">See all</span></div>
  <div class="hscroll">${[{ name: 'Saffron Yard', meta: 'Modern Indian grill · Westlands', art: 'dinner', badge: badge('New', 'b-new'), foot: fresh('Opened 3 days ago') }, { name: 'Kanzi Rooftop', meta: 'Cocktails · Kilimani', art: 'rooftop', v: 1, badge: badge('New', 'b-new'), foot: fresh('Checked today') }, { name: 'Thornhill Garden Brunch', meta: 'Hotel brunch · Karen', art: 'brunch', go: 'deal', badge: badge('Deal', 'b-glow'), foot: fresh('Ends 21 Dec', 'old') }].map(p => placeCard(p, 200)).join('')}</div>

  <div class="sec-h"><span class="t3">${IF('eyes', 'prt')}Seen by friends</span><span class="link" data-go="seen">Feed</span></div>
  <div class="hscroll">${[['Wanjiru', 'Lantern House', '4.5'], ['Brian', 'Kiko\'s Kitchen', '5'], ['Achieng', 'Mercato Verde', '4'], ['Kamau', 'Ember & Ash', '4.5']].map(([n, p, r]) => `<div class="col" data-go="seen" style="align-items:center;width:78px;flex:none;text-align:center;gap:6px"><span style="padding:3px;border-radius:50%;background:var(--moon)">${av(n, 56)}</span><span class="cap" style="font-weight:700;line-height:14px">${p}</span><span class="cap mu" style="margin-top:-4px">${n} · ${r}★</span></div>`).join('')}</div>
</div>
${tabbar('tonight')}${hb()}`);

screen('ask', { flow: 'tonight', name: 'Ask results (Tilly answer)', next: 'place' }, () => `
${sb()}
<div class="hdr"><div class="ibtn" data-go="home">${I('caret-left')}</div><div class="field ln grow" style="height:44px;border-radius:14px;font-size:14px;color:var(--tx)">${IF('sparkle', 'prt')}<span class="ell">Rooftop for 6 on Friday, halal, under 2k</span></div></div>
<div class="main" style="padding-bottom:110px">
  <div class="pad" style="margin-top:6px">${tillySays(`I found <b>3 rooftops</b> with room for 6 on Friday. My pick: <b>Lantern House</b>. Halal grill menu, about KSh 1,800 a head, and Wanjiru loved it.`)}
  <div class="cap mu" style="margin:10px 0 0 42px">${I('magnifying-glass')} Searched our places, 2 venue sites and 1 Instagram page · 4s</div></div>

  <div class="pad" style="margin-top:16px"><div class="card" style="overflow:hidden">
    ${artBox('rooftop', 0, 'height:150px', `<div class="ov-tl">${badge('My pick', 'b-glow', 'sparkle')}${badge('Seen by 2 friends', 'b-glass')}</div>`)}
    <div style="padding:14px 16px 16px">
      <div class="row between"><div class="t3">Lantern House</div><span class="lbl">${IF('star', 'glt')} 4.6</span></div>
      <div class="cap mu" style="margin-top:2px">Rooftop bar and grill · Westlands · KSh 1,800 a head</div>
      <div class="row" style="gap:6px;margin-top:10px;flex-wrap:wrap">${badge('Halal grill', 'b-ok', 'check')}${badge('Table for 6', 'b-dusk')}${badge('Sunset views', 'b-dusk')}</div>
      <div class="row" style="margin-top:12px;gap:14px;flex-wrap:wrap">${vmark()}${fresh('Hours checked 2 days ago')}</div>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn sm" style="flex:1" data-go="plan-new">${I('users-three')}Plan this</button><button class="btn sm ghost" data-go="place">Details</button><div class="ibtn" style="width:38px;height:38px">${I('bookmark-simple')}</div></div>
    </div></div></div>

  ${[['Kanzi Rooftop', 'Cocktails and small plates · Kilimani · KSh 2,000', 'rooftop', 1, badge('Unconfirmed', 'b-wn', 'warning'), `<span class="cap mu">Found on their Instagram, 1 day ago. Check the link before you go.</span>`], ['Skyline Terrace', 'Grill and shisha · Westlands · KSh 1,600', 'dinner', 2, badge('Halal certified', 'b-ok', 'check'), fresh('Menu checked by venue last week')]].map(([n, m, a, v, b, f]) => `<div class="pad" style="margin-top:12px"><div class="card flat row" style="padding:12px;gap:12px;align-items:flex-start" data-go="place">${artBox(a, v, 'width:84px;height:84px;border-radius:14px;flex:none')}<div class="grow"><div class="lbl" style="font-size:15px">${n}</div><div class="cap mu" style="margin-top:2px">${m}</div><div style="margin-top:6px">${b}</div><div style="margin-top:6px">${f}</div></div></div></div>`).join('')}
  <div class="pad cap mu" style="margin-top:14px;text-align:center">Left out 2 places that don't serve halal. <span class="link">Wrong or missing? Tell us</span></div>
</div>
<div class="sticky-bot"><button class="btn full glow" data-go="plan-new">${IF('users-three')}Start a plan with these 3</button></div>${hb()}`);

screen('explore', { flow: 'tonight', name: 'Explore map and list', next: 'place' }, () => `
<div style="position:absolute;inset:0">${mapArt(false)}</div>
${sb()}
<div style="position:relative;z-index:5;padding:0 16px"><div class="ask" style="height:52px;border-radius:16px">${I('magnifying-glass', 'spark')}<div class="q">Search places, events, areas</div><div class="ibtn" style="width:38px;height:38px;border-radius:12px">${I('sliders-horizontal')}</div></div></div>
<div class="chips" style="position:relative;z-index:5;margin-top:10px;padding:0 16px">${[['All', 1, 'squares-four'], ['Food', 0, 'fork-knife'], ['Drinks', 0, 'martini'], ['Nightlife', 0, 'disco-ball'], ['Events', 0, 'ticket'], ['Brunch & stays', 0, 'sun-horizon'], ['Business', 0, 'briefcase']].map(([t, on, ic]) => `<span class="chip ${on ? 'on' : ''}" style="${on ? '' : 'box-shadow:var(--sh-md),inset 0 0 0 1px var(--line)'}">${I(ic)}${t}</span>`).join('')}</div>
<div class="main" style="position:relative">
  ${[[70, 160, 'KSh 1.8k', 'on', 'fork-knife'], [190, 110, 'Jazz 7:30', 'ev', 'music-notes'], [300, 200, 'KSh 2.4k', '', 'fork-knife'], [130, 280, 'KSh 900', '', 'coffee'], [260, 330, 'Tonight', 'ev', 'ticket'], [330, 100, 'KSh 3k', '', 'martini']].map(([x, y, t, k, ic]) => `<div class="pin ${k}" style="left:${x}px;top:${y}px" data-go="${k === 'ev' ? 'event' : 'place'}"><div class="pb">${I(ic)}${t}</div></div>`).join('')}
  <div style="position:absolute;left:180px;top:228px;width:18px;height:18px;border-radius:9px;background:var(--pr);box-shadow:0 0 0 6px #5B2EDB33,0 0 0 3px #fff inset"></div>
</div>
<div style="position:absolute;left:0;right:0;bottom:84px;z-index:15;background:var(--bg);border-radius:28px 28px 0 0;box-shadow:0 -10px 30px -10px #2A214040;padding:10px 0 14px">
  <div style="width:40px;height:5px;border-radius:3px;background:var(--line);margin:0 auto 12px"></div>
  <div class="row between pad"><span class="t3">38 open near you</span><span class="lbl prt row" style="gap:4px">${I('list-bullets')}List</span></div>
  <div class="hscroll" style="margin-top:12px">${[{ name: 'Lantern House', meta: 'Rooftop · KSh 1,800 · 6 min', art: 'rooftop', foot: vmark() }, { name: 'Saffron Yard', meta: 'Indian grill · KSh 2,400 · 9 min', art: 'dinner', badge: badge('New', 'b-new'), foot: fresh('Checked 2 days ago') }].map(p => placeCard(p, 230)).join('')}</div>
</div>
${tabbar('explore')}${hb()}`);

/* ================= 3. Detail pages ================= */
screen('place', { flow: 'detail', name: 'Place page (restaurant)', dark: true, next: 'plan-new' }, () => `
<div class="main" style="padding-bottom:120px">
  ${artBox('dinner', 0, 'height:330px', `<div style="position:absolute;inset:0;background:linear-gradient(180deg,#1C1A2166,transparent 30%,transparent 70%,#1C1A2199)"></div>`)}
  <div style="position:absolute;top:0;left:0;right:0;z-index:5">${sb(true)}<div class="row between" style="padding:0 16px"><div class="ibtn glass" data-go="home">${I('caret-left')}</div><div class="row" style="gap:8px"><div class="ibtn glass">${I('export')}</div><div class="ibtn glass">${I('heart')}</div></div></div></div>
  <div style="position:absolute;top:286px;left:20px;z-index:5" class="row">${badge('New this week', 'b-new')}${badge('1 / 24 photos', 'b-glass')}</div>
  <div class="pad" style="margin-top:16px">
    <div class="t1">Saffron Yard</div>
    <div class="b tx2" style="margin-top:4px">Modern Indian grill · Westlands · KSh 2,400 a head</div>
    <div class="row" style="margin-top:10px;gap:12px;flex-wrap:wrap">${vmark('Verified by venue', 'pill')}${fresh('Hours checked 2 days ago', 'pill')}</div>
    <div class="row" style="margin-top:16px;gap:8px">
      ${[['Friends', '4.6', '4 friends'], ['Tonightly', '4.4', '212 takes'], ['Google', '4.5', 'live']].map(([s, r, n], i) => `<div class="soft grow" style="padding:10px 12px"><div class="cap mu">${s}</div><div class="row" style="gap:4px;margin-top:2px"><span class="disp" style="font-size:22px;font-weight:800">${r}</span>${IF('star', 'glt')}</div><div class="cap mu">${n}</div></div>`).join('')}
    </div>
    <div class="chips wrap" style="padding:0;margin-top:14px">${['Date night', 'Big groups', 'Halal options', 'Jain menu', 'Live band Fri'].map(t => `<span class="chip sm soft">${t}</span>`).join('')}</div>
    <div class="notice n-wn" style="margin-top:16px">${IF('warning-circle')}<span><b>Peanuts:</b> 6 dishes contain nuts. 18 are nut-free. Allergy info from the venue, 24 Nov. <span class="link">See safe dishes</span></span></div>
    <div class="row" style="margin-top:16px">${avs(['Wanjiru', 'Brian', 'Kamau'], 30)}<span class="cap tx2 grow"><b>Wanjiru, Brian</b> and 2 friends have been. "The lamb chops are unreal."</span></div>
    <div class="row between" style="margin-top:22px"><span class="t3">Menu</span><span class="link lbl">Full menu</span></div>
    <div class="card flat" style="padding:2px 14px;margin-top:10px">
      ${[['Tandoori lamb chops', 'KSh 1,950', 'Popular', 'fire'], ['Paneer tikka platter', 'KSh 1,200', 'Veg · Jain option', 'leaf'], ['Saffron kulfi', 'KSh 550', 'Contains nuts', 'warning']].map(([n, p, t, ic], i) => `<div class="list-row"><div class="grow"><div class="lbl">${n}</div><div class="cap ${i === 2 ? 'wnt' : 'mu'} row" style="gap:4px">${I(ic)}${t}</div></div><span class="lbl">${p}</span></div>`).join('')}
    </div>
    <div class="row cap mu" style="margin-top:14px;gap:6px">${I('whatsapp-logo')}Books by WhatsApp. Usually replies in 20 min.</div>
  </div>
</div>
<div class="sticky-bot"><button class="btn glow" style="flex:1" data-go="pitch">${IF('hand-pointing')}Pitch to Friday</button><button class="btn" style="flex:1" data-go="book-ask">${I('calendar-check')}Book</button></div>${hb()}`);

screen('event', { flow: 'detail', name: 'Event page (ticket link-out)', next: 'plan-new' }, () => `
<div class="main" style="padding-bottom:120px">
  ${artBox('music', 0, 'height:300px')}
  <div style="position:absolute;top:0;left:0;right:0;z-index:5">${sb(true)}<div class="row between" style="padding:0 16px"><div class="ibtn glass" data-go="home">${I('caret-left')}</div><div class="row" style="gap:8px"><div class="ibtn glass">${I('export')}</div><div class="ibtn glass">${I('heart')}</div></div></div></div>
  <div class="pad" style="margin-top:-46px;position:relative;z-index:4">
    <div class="row" style="gap:12px;align-items:flex-end">
      <div style="width:76px;border-radius:16px;background:var(--sf);box-shadow:var(--sh-lg),inset 0 0 0 1px var(--line);text-align:center;overflow:hidden;flex:none"><div class="ov" style="background:var(--ac);color:var(--on-ac);padding:5px 0">Sat</div><div class="disp" style="font-size:30px;font-weight:800;line-height:36px">6</div><div class="cap mu" style="padding-bottom:6px">Dec</div></div>
      <div style="padding-bottom:4px">${badge('18+', 'b-dusk')} ${badge('Selling fast', 'b-wn')}</div>
    </div>
    <div class="t1" style="margin-top:14px">Afro House Sundowner</div>
    <div class="b tx2" style="margin-top:4px">Lantern House rooftop, Westlands · 4pm – 11pm</div>
    <div class="soft" style="padding:12px 14px;margin-top:14px"><div class="row between"><span class="lbl">Tickets</span><span class="lbl">KSh 1,500 – 2,500</span></div><div class="cap mu" style="margin-top:2px">Early bird sold out · Regular KSh 1,500 · VIP table for 6 KSh 15,000</div></div>
    <div class="row" style="margin-top:14px;gap:10px">${avs(['Achieng', 'Zara', 'Nia'], 28)}<span class="cap tx2"><b>3 friends</b> are interested</span></div>
    <div class="t3" style="margin-top:20px">Line-up</div>
    <div class="col" style="gap:8px;margin-top:10px">${[['4:00pm', 'DJ Nyota (warm-up)'], ['6:30pm', 'Sunset set: Kofi & The Tide'], ['9:00pm', 'Headliner: Malaika Sound']].map(([t, n]) => `<div class="row"><span class="cap mu" style="width:56px">${t}</span><span class="lbl">${n}</span></div>`).join('')}</div>
    <div class="notice n-plain" style="margin-top:18px">${I('info')}<span>Found on the promoter's Instagram and ticket page. ${fresh('Checked 3h ago')}. Tickets are sold by the organiser; we may earn a small referral fee.</span></div>
  </div>
</div>
<div class="sticky-bot"><button class="btn ghost" data-go="plan-new">${I('users-three')}Plan</button><button class="btn" style="flex:1">${I('ticket')}Get tickets ${I('arrow-up-right')}</button></div>${hb()}`);

screen('deal', { flow: 'detail', name: 'Hotel brunch deal page', next: 'plan-new' }, () => `
<div class="main" style="padding-bottom:120px">
  ${artBox('pool', 0, 'height:290px')}
  <div style="position:absolute;top:0;left:0;right:0;z-index:5">${sb()}<div class="row between" style="padding:0 16px"><div class="ibtn glass" data-go="home">${I('caret-left')}</div><div class="ibtn glass">${I('heart')}</div></div></div>
  <div style="position:absolute;top:248px;left:20px;z-index:5" class="row">${badge('Partner offer', 'b-white', 'handshake')}${badge('Ends 21 Dec', 'b-glow', 'clock')}</div>
  <div class="pad" style="margin-top:16px">
    <div class="ov glt">Thornhill Gardens Hotel · Karen</div>
    <div class="t1" style="margin-top:4px">Sunday garden brunch + pool day</div>
    <div class="row" style="margin-top:14px;gap:10px">
      <div class="soft grow" style="padding:12px"><div class="cap mu">Adults</div><div class="t3" style="font-size:16px;white-space:nowrap">KSh 4,500</div></div>
      <div class="soft grow" style="padding:12px"><div class="cap mu">Kids 6–12</div><div class="t3" style="font-size:16px;white-space:nowrap">KSh 2,000</div></div>
      <div class="soft grow" style="padding:12px"><div class="cap mu">Under 6</div><div class="t3 okt">Free</div></div>
    </div>
    <div class="t3" style="margin-top:20px">What's included</div>
    <div class="col" style="gap:10px;margin-top:10px">${['Buffet brunch, 11am – 3pm', 'Pool and garden access till 6pm', 'Kids\' corner with a sitter', 'One mocktail or mimosa each'].map(t => `<div class="row b">${IF('check-circle', 'okt')}${t}</div>`).join('')}</div>
    <div class="chips wrap" style="padding:0;margin-top:16px">${['Family friendly', 'Halal kitchen', 'Vegetarian buffet', 'Parking'].map(t => `<span class="chip sm soft">${t}</span>`).join('')}</div>
    <div class="row" style="margin-top:16px;gap:12px;flex-wrap:wrap">${vmark('Offer confirmed by hotel')}${fresh('Checked yesterday')}</div>
  </div>
</div>
<div class="sticky-bot"><button class="btn ghost" data-go="plan-new">${I('users-three')}Plan</button><button class="btn" style="flex:1">Book on hotel site ${I('arrow-up-right')}</button></div>${hb()}`);

screen('expo', { flow: 'detail', name: 'Business expo page', next: 'plan-new' }, () => `
${sb()}${hdr('', { back: 'home', right: `<div class="ibtn">${I('export')}</div><div class="ibtn">${I('bookmark-simple')}</div>` })}
<div class="main" style="padding-bottom:120px">
  <div class="pad">${artBox('expo', 0, 'height:180px;border-radius:22px', `<div class="ov-tl">${badge('Business this month', 'b-white', 'briefcase')}</div>`)}
    <div class="row" style="gap:6px;margin-top:16px">${badge('Fintech', 'b-dusk')}${badge('Agritech', 'b-dusk')}${badge('Startups', 'b-dusk')}</div>
    <div class="t1" style="margin-top:10px">Savanna Tech &amp; Startups Expo</div>
    <div class="b tx2" style="margin-top:4px">Riverside Convention Centre, Upper Hill</div>
    <div class="row" style="margin-top:14px;gap:10px">
      <div class="soft grow" style="padding:12px"><div class="cap mu">When</div><div class="lbl">Wed 10 – Thu 11 Dec</div><div class="cap mu">8:30am – 6pm</div></div>
      <div class="soft grow" style="padding:12px"><div class="cap mu">Entry</div><div class="lbl">Free, register</div><div class="cap mu">Pitch stage KSh 3,000</div></div>
    </div>
    <div class="t3" style="margin-top:20px">Highlights</div>
    <div class="card flat" style="padding:2px 14px;margin-top:10px">${[['Wed 9:30am', 'Keynote: building for Africa\'s next 100m users'], ['Wed 2:00pm', 'Mobile money panel'], ['Thu 4:00pm', 'Startup pitch final + networking drinks']].map(([t, n]) => `<div class="list-row"><span class="cap mu" style="width:74px;flex:none">${t}</span><span class="lbl">${n}</span></div>`).join('')}</div>
    <div class="row" style="margin-top:14px;gap:10px">${avs(['Dev', 'Otieno'], 28)}<span class="cap tx2"><b>Dev and Otieno</b> are going</span></div>
    <div class="notice n-ok" style="margin-top:14px">${IF('seal-check')}<span>Organiser confirmed by our team. Registration is on the organiser's own site. ${fresh('Checked today')}</span></div>
  </div>
</div>
<div class="sticky-bot"><button class="btn ghost">${I('calendar-plus')}Add</button><button class="btn" style="flex:1">Register ${I('arrow-up-right')}</button></div>${hb()}`);

/* ================= 4. Group decision ================= */
screen('crews', { flow: 'decide', name: 'Plans and crews', next: 'plan-new' }, () => `
${sb()}
<div class="main" style="padding-bottom:20px">
  <div class="row between pad" style="padding-top:4px"><div class="t1">Plans</div><button class="btn sm glow" data-go="plan-new">${IB('plus')}Start a plan</button></div>
  <div class="pad" style="margin-top:14px"><div class="seg"><div class="on">Plans</div><div>Crews</div></div></div>
  <div class="ov mu pad" style="margin:22px 0 10px">Happening</div>
  <div class="pad col" style="gap:12px">
    <div class="card" style="padding:16px" data-go="huddle"><div class="row between"><span class="badge b-live">Voting</span><span class="cap wnt row" style="gap:4px">${I('timer')}Closes in 3h 12m</span></div>
      <div class="t3" style="margin-top:10px">Friday dinner</div><div class="cap mu">Amani's crew · Fri 5 Dec · 7:30 – 10pm</div>
      <div class="meter" style="margin-top:12px"><span style="width:60%;background:var(--ac)"></span></div>
      <div class="row between" style="margin-top:10px">${avs(['Amani', 'Wanjiru', 'Kamau', 'Brian', 'Achieng'], 26)}<span class="cap mu">3 of 5 voted · 4 spots</span></div></div>
    <div class="card" style="padding:16px" data-go="plan-day"><div class="row between"><span class="badge b-ok">${I('check')}It's on</span><span class="cap mu">Sun 7 Dec</span></div>
      <div class="row" style="margin-top:10px;gap:12px">${artBox('brunch', 0, 'width:52px;height:52px;border-radius:14px;flex:none')}<div class="grow"><div class="t3">Sunday brunch</div><div class="cap mu">Family Sundays · Thornhill Gardens · 11am</div></div></div></div>
  </div>
  <div class="ov mu pad" style="margin:24px 0 6px">Your crews</div>
  <div class="pad">${[['Amani\'s crew', ['Wanjiru', 'Kamau', 'Brian', 'Achieng'], '5 people · 14 plans · last: Lantern House'], ['Office lunch gang', ['Dev', 'Otieno', 'Halima'], '8 people · 6 plans · last: Bean & Bloom'], ['Family Sundays', ['Zara', 'Imani', 'Sami'], '6 people · 9 plans · last: Thornhill Gardens']].map(([n, p, m]) => `<div class="list-row" data-go="plan-new">${avs(p.slice(0, 3), 30)}<div class="grow"><div class="lbl">${n}</div><div class="cap mu ell">${m}</div></div>${I('caret-right', 'mu')}</div>`).join('')}</div>
</div>
${tabbar('plans')}${hb()}`);

screen('plan-new', { flow: 'decide', name: 'New plan (occasion, time range)', next: 'invite' }, () => `
${sb()}${hdr('New plan', { back: 'crews', close: true })}
<div class="main pad" style="padding-bottom:110px">
  <div class="card flat row" style="padding:12px 14px">${avs(['Wanjiru', 'Kamau', 'Brian', 'Achieng'], 30)}<div class="grow"><div class="lbl">Amani's crew</div><div class="cap mu">5 people</div></div><span class="link lbl">Change</span></div>
  <div class="ov mu" style="margin:20px 0 10px">What's the occasion?</div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px">${[['Dinner', 'fork-knife', 1], ['Drinks', 'martini'], ['Brunch', 'egg-crack'], ['Night out', 'disco-ball'], ['Event', 'ticket'], ['Birthday', 'cake'], ['Date', 'heart'], ['Team', 'briefcase']].map(([t, ic, on]) => `<div class="col" style="align-items:center;gap:4px;padding:12px 0 10px;border-radius:16px;${on ? 'background:var(--pr);color:var(--on-pr)' : 'background:var(--sf);box-shadow:inset 0 0 0 1px var(--line)'}"><span style="font-size:24px">${on ? IF(ic) : I(ic)}</span><span class="cap" style="font-weight:700">${t}</span></div>`).join('')}</div>
  <div class="ov mu" style="margin:20px 0 10px">When</div>
  <div class="row" style="gap:8px">${['Tonight', 'Tomorrow', 'Fri 5', 'Sat 6'].map((t, i) => `<span class="chip ${i === 2 ? 'on' : ''}" style="flex:1;justify-content:center">${t}</span>`).join('')}</div>
  <div class="card flat" style="padding:16px;margin-top:12px">
    <div class="row between"><span class="lbl">Time that works</span><span class="t3 prt">7:30 – 10pm</span></div>
    <div style="position:relative;height:30px;margin-top:14px"><div style="position:absolute;top:12px;left:0;right:0;height:6px;border-radius:3px;background:var(--line)"></div><div style="position:absolute;top:12px;left:31%;right:37%;height:6px;border-radius:3px;background:var(--pr)"></div>${[31, 63].map(x => `<div style="position:absolute;top:1px;left:calc(${x}% - 14px);width:28px;height:28px;border-radius:14px;background:#fff;box-shadow:0 2px 6px #2A214040,0 0 0 2px var(--pr)"></div>`).join('')}</div>
    <div class="row between cap mu"><span>5pm</span><span>8pm</span><span>11pm</span><span>1am</span></div>
    <div class="row" style="gap:2px;margin-top:12px">${[1, 1, 2, 3, 4, 5, 5, 5, 4, 3, 2, 1].map(n => `<span style="flex:1;height:${8 + n * 3}px;border-radius:3px;align-self:flex-end;background:var(--ac);opacity:${.2 + n * .16}"></span>`).join('')}</div>
    <div class="cap mu" style="margin-top:6px">Everyone slides their own times. Most of you are free 8 – 10pm.</div>
  </div>
  <div class="card flat" style="padding:4px 16px;margin-top:12px">
    <div class="list-row"><span class="grow lbl">Pitches each</span><span class="row" style="gap:10px"><span class="ibtn" style="width:32px;height:32px;font-size:16px">${I('minus')}</span><b>2</b><span class="ibtn" style="width:32px;height:32px;font-size:16px">${I('plus')}</span></span></div>
    <div class="list-row"><span class="grow lbl">Huddle closes</span><span class="lbl prt">Fri, 6pm</span></div>
    <div class="list-row"><div class="grow"><div class="lbl">Tilly adds picks</div><div class="cap mu">Up to 3, from your crew's taste</div></div><span class="toggle on"></span></div>
  </div>
</div>
<div class="sticky-bot"><button class="btn full" data-go="invite">Next: invite</button></div>${hb()}`);

screen('invite', { flow: 'decide', name: 'Invite (WhatsApp link, no app needed)', next: 'pitch' }, () => `
${sb()}${hdr('Invite your crew', { back: 'plan-new' })}
<div class="main pad" style="padding-bottom:110px">
  <div class="b tx2">Friends without the app can still vote from the link.</div>
  <div class="card" style="margin-top:16px;overflow:hidden">
    <div class="row" style="padding:10px 14px;gap:8px;background:var(--sf2)">${IF('whatsapp-logo', 'okt')}<span class="cap" style="font-weight:700">Preview in WhatsApp</span></div>
    <div style="padding:14px">
      <div class="b">Hey, does <b>Dinner on Friday 7:30 – 10pm</b> work for you? Pitch a spot and vote 👇</div>
      <div class="row" style="margin-top:12px;gap:12px;padding:10px;border-radius:14px;background:var(--sf2)">${appIcon(48)}<div class="grow"><div class="lbl">Friday dinner · Amani's crew</div><div class="cap mu">tonightly.app/p/fri-dinner</div></div></div>
    </div>
  </div>
  <div class="row" style="gap:8px;margin-top:12px"><button class="btn wa" style="flex:1">${IF('whatsapp-logo')}Share on WhatsApp</button><div class="ibtn" style="width:52px;height:52px;border-radius:26px">${I('link')}</div><div class="ibtn" style="width:52px;height:52px;border-radius:26px">${I('qr-code')}</div></div>
  <div class="ov mu" style="margin:22px 0 4px">In the plan</div>
  ${[['Wanjiru', 'Works for me', 'okt'], ['Kamau', 'Works for me', 'okt'], ['Brian', 'Suggested 8pm instead', 'wnt'], ['Achieng', 'Invited by link', 'mu']].map(([n, s, c]) => `<div class="list-row">${av(n, 38)}<div class="grow"><div class="lbl">${n}</div><div class="cap ${c}">${s}</div></div></div>`).join('')}
  <div class="list-row"><div class="ibtn" style="width:38px;height:38px">${I('address-book')}</div><div class="grow"><div class="lbl">Add from contacts</div><div class="cap mu">Asks first. Only matched friends are kept.</div></div>${I('caret-right', 'mu')}</div>
</div>
<div class="sticky-bot"><button class="btn full" data-go="pitch">Open the plan</button></div>${hb()}`);

screen('pitch', { flow: 'decide', name: 'Pitch (with limit counter)', next: 'huddle' }, () => `
${sb()}${hdr('Friday dinner', { back: 'crews', sub: 'Amani\'s crew', right: `<span class="badge b-wn">${I('timer')}3h 12m</span>` })}
<div class="main" style="padding-bottom:110px">
  <div class="pad"><div class="card flat row" style="padding:14px 16px;gap:14px">
    <div class="row" style="gap:6px">${[1, 0].map(f => `<span style="width:30px;height:30px;border-radius:15px;display:grid;place-items:center;${f ? 'background:var(--moon);color:var(--ink)' : 'box-shadow:inset 0 0 0 2px var(--line);color:var(--mu)'}">${f ? IB('check') : IB('plus')}</span>`).join('')}</div>
    <div class="grow"><div class="lbl">1 pitch left</div><div class="cap mu">Everyone gets 2. Make it count.</div></div>
  </div></div>
  <div class="pad" style="margin-top:12px"><div class="field">${I('magnifying-glass')}Search a place to pitch</div></div>
  <div class="sec-h" style="margin-top:20px"><span class="t3">${tillyAv(24)}Tilly's picks for your crew</span></div>
  <div class="pad cap mu" style="margin-top:-6px;margin-bottom:10px">Merged taste: grill, halal-friendly, under KSh 2,500, 20 min or less for everyone.</div>
  <div class="hscroll">${[['Ember & Ash', 'Grill · Karen side · KSh 2,200', 'grill', 1, 'Fits all 5'], ['Skyline Terrace', 'Grill · Westlands · KSh 1,600', 'rooftop', 1, 'Halal certified']].map(([n, m, a, v, w]) => `<div class="card" style="width:250px;flex:none;overflow:hidden">${artBox(a, v, 'height:110px', `<div class="ov-tl">${badge(w, 'b-white', 'check')}</div>`)}<div style="padding:12px 14px" class="row"><div class="grow"><div class="lbl">${n}</div><div class="cap mu ell">${m}</div></div><button class="btn xs sec">${IB('plus')}Pitch</button></div></div>`).join('')}</div>
  <div class="ov mu pad" style="margin:24px 0 4px">Pitched so far · 4</div>
  <div class="pad">${[['Saffron Yard', 'You', 'Amani', 'dinner', 0], ['Kiko\'s Kitchen', 'Wanjiru', 'Wanjiru', 'grill', 0], ['Mercato Verde', 'Brian', 'Brian', 'dinner', 2], ['Lantern House', 'Tilly', null, 'rooftop', 0]].map(([n, by, a, art_, v]) => `<div class="list-row">${artBox(art_, v, 'width:48px;height:48px;border-radius:12px;flex:none')}<div class="grow"><div class="lbl">${n}</div><div class="cap mu row" style="gap:5px">${a ? av(a, 16) : tillyAv(16)}Pitched by ${by}</div></div>${by === 'You' ? `<span class="cap act" style="font-weight:700">Undo</span>` : ''}</div>`).join('')}</div>
</div>
<div class="sticky-bot"><button class="btn full" data-go="huddle">${IF('hand-fist')}Go to the Huddle</button></div>${hb()}`);

screen('huddle', { flow: 'decide', name: 'Huddle vote (In / Maybe / Pass)', dark: true, next: 'swipe' }, () => {
  const P = [['Saffron Yard', 'Amani', 'dinner', 0, 'Fits everyone\'s diet · 9–22 min for all', 'in'], ['Lantern House', null, 'rooftop', 0, 'Halal grill · sunset · 2 friends loved it', 'maybe'], ['Kiko\'s Kitchen', 'Wanjiru', 'grill', 0, 'Cheapest · walk-in only, no booking', ''], ['Mercato Verde', 'Brian', 'dinner', 2, 'Longest trip for Kamau (35 min)', 'pass']];
  return `${sb()}${hdr('Huddle', { back: 'pitch', sub: 'Friday dinner', right: `<div class="ibtn" data-go="swipe">${I('cards')}</div>` })}
<div class="main" style="padding-bottom:110px">
  <div class="pad"><div class="card flat" style="padding:14px 16px"><div class="row between"><span class="lbl">3 of 5 voted</span><span class="cap wnt row" style="gap:4px">${I('timer')}Closes 6pm</span></div>
  <div class="row" style="margin-top:10px;gap:8px">${['Amani', 'Wanjiru', 'Kamau'].map(n => av(n, 30, `<span class="st" style="background:var(--succ)">${IB('check')}</span>`)).join('')}${['Brian', 'Achieng'].map(n => `<span style="opacity:.4">${av(n, 30)}</span>`).join('')}<span class="grow"></span><span class="cap link">Nudge</span></div></div></div>
  <div class="pad col" style="gap:12px;margin-top:12px">
  ${P.map(([n, by, a, v, why, on]) => `<div class="card" style="padding:12px">
    <div class="row" style="gap:12px;align-items:flex-start">${artBox(a, v, 'width:64px;height:64px;border-radius:14px;flex:none')}<div class="grow"><div class="row between"><span class="lbl" style="font-size:15px">${n}</span><span class="cap mu row" style="gap:4px">${by ? av(by, 16) : tillyAv(16)}</span></div><div class="cap mu" style="margin-top:3px">${why}</div></div></div>
    <div class="hud" style="margin-top:12px"><div class="in ${on === 'in' ? 'on' : ''}">${on === 'in' ? IF('heart') : I('heart')}In</div><div class="maybe ${on === 'maybe' ? 'on' : ''}">${I('hand-palm')}Maybe</div><div class="pass ${on === 'pass' ? 'on' : ''}">${I('x')}Pass</div></div>
  </div>`).join('')}
  </div>
  <div class="pad" style="margin-top:16px;text-align:center"><span class="lbl mu row" style="justify-content:center;gap:6px">${I('calendar-x')}Can't make it? <span class="link">Let the crew know</span></span></div>
</div>
<div class="sticky-bot"><button class="btn full" data-go="its-on">Lock my votes</button></div>${hb()}`;
});

screen('swipe', { flow: 'decide', name: 'Huddle swipe', next: 'its-on' }, () => `
${sb()}${hdr('Huddle', { back: 'huddle', sub: 'Friday dinner · 2 of 4', right: `<div class="ibtn" data-go="huddle">${I('list-bullets')}</div>` })}
<div class="main" style="display:flex;flex-direction:column;align-items:center;padding:6px 20px 0">
  <div style="position:relative;width:353px;height:500px">
    <div class="card" style="position:absolute;inset:18px 18px auto;height:470px;transform:rotate(-4deg);opacity:.5"></div>
    <div class="card" style="position:absolute;inset:8px 8px auto;height:480px;transform:rotate(3deg);opacity:.8"></div>
    <div class="card" style="position:absolute;inset:0;overflow:hidden;transform:rotate(-1.5deg);box-shadow:var(--sh-lg)">
      ${artBox('rooftop', 0, 'height:300px', `<div class="ov-tl">${badge('Tilly\'s pick', 'b-glow', 'sparkle')}</div><div style="position:absolute;left:18px;top:24px;transform:rotate(-12deg);border:3px solid #FF7AA8;color:#FF7AA8;border-radius:12px;padding:4px 12px;font:800 24px/1 var(--f-d);z-index:3;display:none">IN</div>`)}
      <div style="padding:16px 18px">
        <div class="row between"><span class="t2">Lantern House</span><span class="lbl">${IF('star', 'glt')} 4.6</span></div>
        <div class="cap mu" style="margin-top:2px">Rooftop grill · Westlands · KSh 1,800 a head</div>
        <div class="col" style="gap:6px;margin-top:12px">${[['check-circle', 'Halal grill. Works for everyone\'s diet', 'okt'], ['car-simple', '9 – 22 min for all of you', 'okt'], ['users', 'Wanjiru and Brian have been', 'prt']].map(([ic, t, c]) => `<div class="row cap" style="gap:6px;font-size:13px">${IF(ic, c)}${t}</div>`).join('')}</div>
      </div>
    </div>
  </div>
  <div class="row" style="gap:22px;margin-top:22px;align-items:center">
    <div class="roundb" style="color:var(--tx2)">${IB('x')}</div>
    <div class="roundb" style="color:var(--glow-tx);width:56px;height:56px;font-size:24px">${IB('hand-palm')}</div>
    <div class="roundb big" data-go="its-on" style="background:var(--ac);color:var(--on-ac);box-shadow:0 10px 26px -6px #FF4F8B88">${IF('heart')}</div>
  </div>
  <div class="row cap mu" style="gap:34px;margin-top:8px"><span>Pass</span><span>Maybe</span><span>In</span></div>
  <div class="lbl mu" style="margin-top:14px">${I('calendar-x')} <span class="link">Can't make it</span></div>
</div>${hb()}`);

screen('its-on', { flow: 'decide', name: 'Result: It\'s on', dark: true, next: 'book-ask' }, () => `
<div style="position:absolute;inset:0;background:var(--nightg)"></div>
${sb(true)}
<div class="main" style="color:#fff;display:flex;flex-direction:column;align-items:center;padding:0 24px">
  <div class="rise" style="margin-top:16px;position:relative;filter:drop-shadow(0 20px 50px #FF8A4C66)">${mark(170, '#C7B4FF', .24)}</div>
  <div class="ov" style="color:var(--glow-300);margin-top:8px">Everyone's in</div>
  <div class="dxl pop" style="margin-top:6px">It's on.</div>
  <div class="card" style="width:100%;margin-top:22px;overflow:hidden;color:var(--tx);box-shadow:0 20px 50px -14px #0008">
    ${artBox('dinner', 0, 'height:110px')}
    <div style="padding:14px 16px">
      <div class="t2">Saffron Yard</div>
      <div class="b tx2">Friday 5 Dec · 8:00pm · Westlands</div>
      <div class="row between" style="margin-top:12px">${avs(['Amani', 'Wanjiru', 'Kamau', 'Brian', 'Achieng'], 28)}<span class="cap mu">4 In · 1 Maybe</span></div>
    </div>
  </div>
  <div style="width:100%;margin-top:16px" class="tb">${tillyAv(34)}<div class="bub" style="background:#ffffff1a;box-shadow:none;color:#fff;border-radius:6px 20px 20px 20px;padding:12px 14px;font:500 15px/22px var(--f-b)">Want me to ask Saffron Yard for a table for 5 at 8pm? They reply on WhatsApp in about 20 min. No deposit.</div></div>
</div>
<div class="sticky-bot" style="background:none;flex-direction:column;gap:8px"><button class="btn full glow" data-go="book-ask">${IF('sparkle')}Book it, Tilly</button><button class="btn full" style="background:#ffffff1f;color:#fff">I'll book myself</button></div>${hb(true)}`);

/* ================= 5. Tilly books it ================= */
const bookHead = (back) => `${sb()}${hdr('Booking', { back, sub: 'Friday dinner · Saffron Yard' })}`;
const sumCard = () => `<div class="card flat" style="padding:14px 16px"><div class="row" style="gap:12px">${artBox('dinner', 0, 'width:48px;height:48px;border-radius:12px;flex:none')}<div class="grow"><div class="lbl">Saffron Yard, Westlands</div><div class="cap mu">Fri 5 Dec · 8:00pm · Table for 5</div></div></div></div>`;
screen('book-ask', { flow: 'book', name: 'Before I book (exact details)', next: 'book-wait' }, () => `
${bookHead('its-on')}
<div class="main pad" style="padding-bottom:120px">
  ${tillySays('Before I book: <b>5 people, Friday 8pm, Saffron Yard</b>. No deposit. I\'ll send them this on WhatsApp:', { tint: true })}
  <div class="card" style="margin-top:16px;overflow:hidden">
    <div class="row" style="padding:10px 14px;gap:8px;background:var(--sf2)">${IF('whatsapp-logo', 'okt')}<span class="cap" style="font-weight:700">To Saffron Yard (verified number)</span></div>
    <div style="padding:14px"><div style="background:var(--succ-bg);border-radius:6px 16px 16px 16px;padding:12px 14px" class="b">Hello, this is Tonightly's booking assistant. Could you hold a table for <b>5</b> on <b>Friday 5 Dec at 8:00pm</b> under the name <b>Amani</b>? Please reply YES, NO, or another time.</div></div>
  </div>
  <div class="card flat" style="padding:4px 16px;margin-top:12px">
    ${[['Party size', '5 people'], ['Time', '8:00pm (window 7:30 – 10pm)'], ['Deposit', 'None'], ['Name on booking', 'Amani']].map(([k, v]) => `<div class="list-row"><span class="grow cap mu">${k}</span><span class="lbl">${v}</span></div>`).join('')}
  </div>
  <div class="notice n-plain" style="margin-top:12px">${I('arrow-counter-clockwise')}<span>You can cancel any time before they confirm. Nothing is charged.</span></div>
</div>
<div class="sticky-bot"><button class="btn ghost" data-go="its-on">Edit</button><button class="btn" style="flex:1" data-go="book-wait">${IF('paper-plane-tilt')}Send request</button></div>${hb()}`);

screen('book-wait', { flow: 'book', name: 'Waiting for the venue', next: 'book-done' }, () => `
${bookHead('book-ask')}
<div class="main pad" style="padding-bottom:120px">
  ${sumCard()}
  <div class="card flat" style="padding:18px 16px 6px;margin-top:12px"><div class="timeline">
    <div class="tl done"><span class="tdotx">${IB('check')}</span><div class="lbl">Request sent on WhatsApp</div><div class="cap mu">6:04pm</div></div>
    <div class="tl done"><span class="tdotx">${IB('check')}</span><div class="lbl">Seen by Saffron Yard</div><div class="cap mu">6:07pm</div></div>
    <div class="tl now"><span class="tdotx">${IF('hourglass-medium')}</span><div class="row" style="gap:8px"><span class="lbl">Waiting for their reply</span><span class="spin"></span></div><div class="cap mu">Usually 20 min. If no reply by 6:35pm I'll ask you before calling them.</div></div>
    <div class="tl"><span class="tdotx"></span><div class="lbl mu">Confirmed to your crew</div></div>
  </div></div>
  <div class="notice n-ok" style="margin-top:12px">${IF('shield-check')}<span>You haven't been charged. Your crew sees "Booking in progress".</span></div>
  <div class="row cap" style="gap:16px;margin-top:20px;justify-content:center"><span class="link" data-go="book-full">Preview: venue full</span><span class="link" data-go="book-done">Preview: confirmed</span></div>
</div>
<div class="sticky-bot"><button class="btn ghost" style="flex:1">${I('phone')}Call them myself</button><button class="btn danger" style="flex:1">Cancel request</button></div>${hb()}`);

screen('book-done', { flow: 'book', name: 'Booked (confirmation)', dark: true, next: 'plan-day' }, () => `
${sb()}
<div class="main pad" style="padding-bottom:20px">
  <div class="row between" style="margin-top:4px"><div class="ibtn" data-go="book-wait">${I('x')}</div><span class="badge b-ok">${IF('check-circle')}Confirmed</span></div>
  <div style="display:flex;justify-content:center;margin-top:10px" class="rise">${mark(110)}</div>
  <div class="dsp" style="text-align:center;margin-top:6px">You're booked.</div>
  <div class="card" style="padding:18px;margin-top:20px">
    <div class="t3">Saffron Yard, Westlands</div>
    <div class="b tx2" style="margin-top:2px">Friday 5 Dec, 8:00pm · Table for 5</div>
    <div class="sep" style="margin:14px 0"></div>
    ${[['Booked by', 'Tilly for Amani\'s crew'], ['Deposit', 'None'], ['Free cancellation', 'Until 4pm Friday'], ['Booking code', '<span class="disp" style="font-size:18px;letter-spacing:1px">TNL-48K2</span>']].map(([k, v]) => `<div class="row between" style="padding:5px 0"><span class="cap mu">${k}</span><span class="lbl">${v}</span></div>`).join('')}
  </div>
  <div style="margin-top:14px">${tillySays('Done. I\'ve added it to everyone\'s calendar and I\'ll remind you at 7.', { size: 30 })}</div>
  <div class="col" style="gap:8px;margin-top:16px">
    <div class="row" style="gap:8px"><button class="btn sec" style="flex:1">${I('calendar-plus')}Calendar</button><button class="btn sec" style="flex:1" data-go="plan-day">${I('share-network')}Share</button></div>
    <button class="btn danger full sm">Cancel booking</button>
  </div>
</div>${hb()}`);

screen('book-full', { flow: 'book', name: 'Venue full: 3 alternatives', next: 'book-waitlist' }, () => `
${bookHead('book-wait')}
<div class="main pad" style="padding-bottom:30px">
  <div class="notice n-wn">${IF('calendar-x')}<span><b>Saffron Yard is full at 8pm.</b> You haven't been charged.</span></div>
  <div style="margin-top:14px">${tillySays('They can do <b>8:45pm</b>. Or these 3 have a table for 5 at 8, all inside your crew\'s taste and budget. Which one?')}</div>
  <div class="card" style="padding:14px 16px;margin-top:14px;box-shadow:inset 0 0 0 2px var(--pr)"><div class="row"><div class="grow"><div class="lbl">Saffron Yard at 8:45pm</div><div class="cap mu">Same place, 45 min later. Inside your window.</div></div><button class="btn xs" data-go="book-done">Take it</button></div></div>
  <div class="col" style="gap:10px;margin-top:12px">${[['Ember & Ash', 'Grill · 8:00pm · KSh 2,200', 'grill', 1, 'Instant booking'], ['Skyline Terrace', 'Grill · 8:00pm · KSh 1,600', 'rooftop', 1, 'Replies in ~10 min'], ['Mercato Verde', 'Italian · 8:15pm · KSh 2,000', 'dinner', 2, 'Was 2nd in your Huddle']].map(([n, m, a, v, b]) => `<div class="card flat row" style="padding:12px;gap:12px">${artBox(a, v, 'width:56px;height:56px;border-radius:14px;flex:none')}<div class="grow"><div class="lbl">${n}</div><div class="cap mu">${m}</div><div style="margin-top:4px">${badge(b, 'b-dusk')}</div></div><button class="btn xs sec" data-go="book-done">Book</button></div>`).join('')}</div>
  <div class="row" style="gap:8px;margin-top:16px"><button class="btn ghost sm" style="flex:1" data-go="huddle">${I('arrows-clockwise')}Quick re-vote</button><button class="btn ghost sm" style="flex:1" data-go="book-waitlist">${I('queue')}Join a waitlist</button></div>
</div>${hb()}`);

screen('book-waitlist', { flow: 'book', name: 'Waitlist (walk-in venue)', next: 'plan-day' }, () => `
${sb()}${hdr('Waitlist', { back: 'book-full', sub: 'Kiko\'s Kitchen · Westlands' })}
<div class="main pad" style="padding-bottom:120px;text-align:center">
  <div style="position:relative;width:220px;height:220px;margin:20px auto 0">
    <svg width="220" height="220" viewBox="0 0 220 220"><circle cx="110" cy="110" r="96" stroke="var(--sf2)" stroke-width="16" fill="none"/><circle cx="110" cy="110" r="96" stroke="var(--pr)" stroke-width="16" fill="none" stroke-linecap="round" stroke-dasharray="603" stroke-dashoffset="230" transform="rotate(-90 110 110)"/></svg>
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center"><div class="cap mu">You're</div><div class="disp" style="font-size:64px;font-weight:800;line-height:64px">4th</div><div class="lbl mu">in line</div></div>
  </div>
  <div class="t2" style="margin-top:18px">About 25 min</div>
  <div class="b tx2" style="margin-top:4px">Table for 5. Quoted by the venue at 6:52pm.</div>
  <div class="card flat" style="padding:4px 16px;margin-top:20px;text-align:left">
    <div class="list-row">${IF('bell-ringing', 'prt')}<span class="grow b">We'll message you 10 min before your table is ready.</span></div>
    <div class="list-row">${IF('users-three', 'prt')}<span class="grow b">Your crew sees your place in line.</span></div>
    <div class="list-row">${IF('martini', 'prt')}<span class="grow b">Bar next door: <b>The Copper Pot</b>, 2 min walk.</span></div>
  </div>
</div>
<div class="sticky-bot"><button class="btn danger" style="flex:1">Leave waitlist</button><button class="btn" style="flex:1" data-go="plan-day">${I('share-network')}Tell the crew</button></div>${hb()}`);

/* ================= 6. On the night and after ================= */
screen('plan-day', { flow: 'night', name: 'Plan day view', dark: true, next: 'square' }, () => `
${sb()}
<div class="main" style="padding-bottom:20px">
  <div class="row between pad" style="padding-top:4px"><div class="ibtn" data-go="crews">${I('caret-left')}</div><span class="badge b-ok">${IF('check-circle')}Booked · TNL-48K2</span><div class="ibtn">${I('dots-three')}</div></div>
  <div class="pad" style="margin-top:12px"><div class="card" style="overflow:hidden;background:var(--nightg);color:#fff;box-shadow:var(--sh-lg)">
    <div style="padding:18px">
      <div class="ov" style="color:var(--glow-300)">Tonight · Friday dinner</div>
      <div class="t1" style="margin-top:6px">Saffron Yard</div>
      <div class="b" style="color:#E9E3FF">8:00pm · Table for 5 · Westlands</div>
      <div class="row" style="margin-top:16px;gap:12px;padding:12px;border-radius:16px;background:#ffffff1a"><span style="font-size:26px;color:var(--glow-300)">${IF('car-profile')}</span><div class="grow"><div class="lbl">Leave in 25 min</div><div class="cap" style="color:#E9E3FF">Traffic's heavy on Waiyaki Way · 22 min drive</div></div></div>
    </div>
  </div></div>
  <div class="row pad" style="gap:8px;margin-top:12px">${[['navigation-arrow', 'Directions'], ['car', 'Ride'], ['clock-countdown', 'Running late'], ['share-fat', 'Share']].map(([ic, t]) => `<div class="col soft grow" style="align-items:center;gap:4px;padding:12px 0;border-radius:16px"><span style="font-size:22px" class="prt">${IF(ic)}</span><span class="cap" style="font-weight:700">${t}</span></div>`).join('')}</div>
  <div class="sec-h" style="margin-top:22px"><span class="t3">Who's coming</span><span class="cap mu">4 of 5</span></div>
  <div class="pad">${[['Amani', 'You · leaving at 7:35', 'mu', ''], ['Wanjiru', 'On the way · 12 min', 'okt', 'b-ok'], ['Kamau', 'Running 10 min late', 'wnt', 'b-wn'], ['Brian', 'Coming', 'mu', ''], ['Achieng', 'Can\'t make it. Table changed to 4.', 'act', 'b-er']].map(([n, s, c]) => `<div class="list-row">${av(n, 36)}<div class="grow"><div class="lbl">${n}</div><div class="cap ${c}">${s}</div></div></div>`).join('')}</div>
  <div class="sec-h"><span class="t3">Reminders</span></div>
  <div class="pad"><div class="timeline">
    <div class="tl done"><span class="tdotx">${IB('check')}</span><div class="lbl">Day-before reminder sent</div><div class="cap mu">Thu, 6pm · push and WhatsApp</div></div>
    <div class="tl now"><span class="tdotx">${IF('bell')}</span><div class="lbl">Leave-now nudge</div><div class="cap mu">7:35pm, based on traffic</div></div>
    <div class="tl"><span class="tdotx"></span><div class="lbl">Ride home and "home safe?" check</div><div class="cap mu">From 10pm</div></div>
  </div></div>
  <div class="pad" style="margin-top:6px"><button class="btn full ghost" data-go="square">${I('receipt')}Square up after dinner</button></div>
  <div class="pad" style="margin-top:12px;text-align:center"><span class="lbl mu">${I('calendar-x')} <span class="link">I can't make it</span></span></div>
</div>${hb()}`);

screen('square', { flow: 'night', name: 'Square up (M-Pesa split)', next: 'take' }, () => `
${sb()}${hdr('Square up', { back: 'plan-day', sub: 'Saffron Yard · Fri 5 Dec' })}
<div class="main pad" style="padding-bottom:150px">
  <div class="card flat" style="padding:18px;text-align:center"><div class="cap mu">Bill total</div><div class="disp" style="font-size:40px;font-weight:800;line-height:48px">KSh 11,680</div><div class="cap mu">Paid by Amani · incl. 10% service</div><div class="row" style="justify-content:center;margin-top:10px">${badge('Receipt scanned', 'b-ok', 'scan')}</div></div>
  <div class="seg" style="margin-top:14px"><div class="on">Even</div><div>By item</div><div>Custom</div></div>
  <div class="card flat" style="padding:4px 16px;margin-top:12px">${[['Amani', 'Paid the bill', 'KSh 2,920', 'b-dusk', 'Owed KSh 8,760'], ['Wanjiru', 'M-Pesa · 10:42pm', 'KSh 2,920', 'b-ok', 'Paid'], ['Kamau', 'Waiting for PIN', 'KSh 2,920', 'b-wn', 'Pending'], ['Brian (you)', 'Your share', 'KSh 2,920', '', '']].map(([n, s, a, k, b], i) => `<div class="list-row">${av(n.split(' ')[0], 36)}<div class="grow"><div class="lbl">${n}</div><div class="cap mu">${s}</div></div><div class="col" style="align-items:flex-end;gap:3px"><span class="lbl">${a}</span>${b ? badge(b, k) : ''}</div></div>`).join('')}</div>
  <div class="cap mu" style="margin-top:10px;text-align:center">Achieng couldn't make it, so she's not in the split.</div>
</div>
<div class="sticky-bot" style="flex-direction:column;gap:8px">
  <div class="card" style="padding:14px 16px;width:100%"><div class="row between"><span class="lbl">You pay Amani</span><span class="t2">KSh 2,920</span></div><div class="cap mu" style="margin-top:4px">M-Pesa will ask for your PIN on your phone. We never see it. No fee.</div></div>
  <button class="btn full" style="background:#1F8A4C;color:#fff" data-go="take">${IF('device-mobile')}Pay KSh 2,920 with M-Pesa</button>
</div>${hb()}`);

screen('take', { flow: 'night', name: 'Write a Take (stars, criteria, voice note)', next: 'seen' }, () => `
${sb()}${hdr('Your take', { back: 'square', close: true, right: `<span class="badge b-ok">${IF('seal-check')}Verified visit</span>` })}
<div class="main pad" style="padding-bottom:110px">
  <div class="row" style="gap:12px">${artBox('dinner', 0, 'width:52px;height:52px;border-radius:14px;flex:none')}<div><div class="t3">How was Saffron Yard?</div><div class="cap mu">Last night with Amani's crew</div></div></div>
  <div class="row" style="justify-content:center;gap:6px;margin-top:18px">${[1, 2, 3, 4, 5].map(i => `<span class="star ${i > 4 ? 'off' : ''}" style="font-size:40px">${IF('star')}</span>`).join('')}</div>
  <div class="lbl" style="text-align:center;margin-top:2px">Really good</div>
  <div class="card flat" style="padding:6px 16px;margin-top:16px">${[['Food', 5], ['Service', 3], ['Vibe', 5], ['Value', 4]].map(([k, n]) => `<div class="row between" style="padding:9px 0"><span class="lbl">${k}</span><span class="row" style="gap:6px">${[1, 2, 3, 4, 5].map(i => `<span style="width:22px;height:22px;border-radius:11px;background:${i <= n ? 'var(--pr)' : 'var(--sf2)'}"></span>`).join('')}</span></div>`).join('')}</div>
  <div class="chips wrap" style="padding:0;margin-top:14px">${[['Delicious', 1], ['Great music', 1], ['Big groups', 1], ['Slow service'], ['Pricey'], ['+ Add tag']].map(([t, on]) => `<span class="chip sm ${on ? 'soft' : ''}">${t}</span>`).join('')}</div>
  <div class="card" style="padding:14px;margin-top:14px">
    <div class="row" style="gap:12px"><div class="ibtn" style="background:var(--ac);color:var(--on-ac)">${IF('pause')}</div><div class="wave grow">${[8, 14, 22, 30, 18, 26, 12, 20, 28, 16, 24, 10, 18, 30, 22, 14, 26, 12, 8, 16, 22, 10].map(h => `<span style="height:${h}px"></span>`).join('')}</div><span class="cap mu">0:24</span></div>
    <div class="b" style="margin-top:12px">"The lamb chops were unreal. Service was slow at first, but the live band made the night."</div>
    <div class="row cap prt" style="gap:6px;margin-top:8px">${tillyAv(18)}Tilly tidied your voice note. Edit anything.</div>
  </div>
</div>
<div class="sticky-bot"><button class="btn full" data-go="seen">Post take</button></div>${hb()}`);

/* ================= 7. Seen, profile, Tilly, settings ================= */
screen('seen', { flow: 'social', name: 'Seen feed', next: 'profile' }, () => `
${sb()}
<div class="main" style="padding-bottom:20px">
  <div class="row between pad" style="padding-top:4px"><div class="t1">Seen</div><div class="ibtn">${I('user-plus')}</div></div>
  <div class="pad" style="margin-top:14px"><div class="seg"><div class="on">Friends</div><div>For you</div><div>Nearby</div></div></div>
  <div class="pad col" style="gap:14px;margin-top:16px">
    <div class="card" style="overflow:hidden">
      <div class="row" style="padding:14px 14px 10px">${av('Wanjiru', 38)}<div class="grow"><div class="lbl">Wanjiru <span class="mu" style="font-weight:500">wrote a take</span></div><div class="cap mu">Lantern House · 2h ago · with 3 friends</div></div>${badge('Verified visit', 'b-ok', 'seal-check')}</div>
      ${artBox('rooftop', 0, 'height:170px')}
      <div style="padding:12px 14px 14px"><div class="row between">${stars(4.5, 16)}<span class="cap mu">Drinks 5 · Vibe 5 · Value 4</span></div>
      <div class="b" style="margin-top:8px">Best sunset in Westlands, hands down. Get the lamb skewers and go before 6 for a rail seat.</div>
      <div class="row" style="gap:8px;margin-top:12px">${[['fork-knife', 'Yummy · 12'], ['thumbs-up', 'Helpful · 4'], ['bookmark-simple', 'I want to go']].map(([ic, t], i) => `<span class="chip sm ${i === 2 ? 'soft' : ''}">${I(ic)}${t}</span>`).join('')}</div></div>
    </div>
    <div class="card flat row" style="padding:14px;gap:12px">${av('Brian', 38)}<div class="grow"><div class="b"><b>Brian</b> went to <b>Kiko's Kitchen</b> with Kamau and Otieno</div><div class="cap mu">Last night · Street food · Westlands</div></div>${artBox('grill', 0, 'width:52px;height:52px;border-radius:12px;flex:none')}</div>
    <div class="card flat row" style="padding:14px;gap:12px"><div class="stamp st-glow" style="width:52px;height:52px;font-size:20px">${IF('moon-stars')}</div><div class="grow"><div class="b"><b>Achieng</b> earned the <b>Night owl</b> stamp</div><div class="cap mu">Out after midnight 5 times</div></div><span class="chip sm">Cheer</span></div>
  </div>
</div>
${tabbar('seen')}${hb()}`);

screen('profile', { flow: 'social', name: 'Profile with Stamps', next: 'notifs' }, () => `
${sb()}
<div class="main" style="padding-bottom:20px">
  <div class="row between pad" style="padding-top:4px"><span></span><div class="row" style="gap:8px"><div class="ibtn">${I('share-network')}</div><div class="ibtn" data-go="settings">${I('gear-six')}</div></div></div>
  <div class="col pad" style="align-items:center;text-align:center;margin-top:-6px"><span style="padding:4px;border-radius:50%;background:var(--moon)">${av('Amani', 88)}</span><div class="t1" style="margin-top:10px">Amani K.</div><div class="cap mu">Westlands · Professional · Joined Nov 2026</div>
    <div class="row" style="gap:28px;margin-top:14px">${[['48', 'Takes'], ['212', 'Followers'], ['14', 'Plans']].map(([n, l]) => `<div><div class="t2">${n}</div><div class="cap mu">${l}</div></div>`).join('')}</div></div>
  <div class="pad" style="margin-top:18px"><div class="card" style="padding:18px;background:var(--nightg);color:#fff;position:relative;overflow:hidden">
    <div style="position:absolute;right:-44px;top:-44px;opacity:.55">${mark(150, '#C7B4FF', .2)}</div>
    <div class="ov" style="color:var(--glow-300)">Coming 15 Dec</div><div class="t2" style="margin-top:6px;max-width:210px">Your 2026 in nights out</div>
    <div class="row" style="gap:18px;margin-top:12px">${[['37', 'plans'], ['21', 'new places'], ['1', 'top crew']].map(([n, l]) => `<div><div class="disp" style="font-size:26px;font-weight:800">${n}</div><div class="cap" style="color:#E9E3FF">${l}</div></div>`).join('')}</div>
  </div></div>
  <div class="sec-h"><span class="t3">Stamps</span><span class="cap mu">6 of 24</span></div>
  <div class="hscroll" style="gap:14px">${[['st-glow', 'pencil-simple-line', 'First take'], ['st-dusk', 'buildings', 'Nairobi'], ['st-flare', 'crown-simple', 'Crew captain'], ['st-dusk', 'moon-stars', 'Night owl'], ['st-ok', 'repeat', 'Regular'], ['st-lock', 'sun-horizon', 'Early bird']].map(([k, ic, t]) => `<div class="col" style="align-items:center;gap:6px;flex:none"><div class="stamp ${k}">${IF(ic)}</div><span class="cap" style="font-weight:700">${t}</span></div>`).join('')}</div>
  <div class="pad" style="margin-top:18px"><div class="seg"><div class="on">Takes</div><div>Spots</div><div>About</div></div></div>
  <div class="pad" style="margin-top:8px">${[['Saffron Yard', 5, 'Last night'], ['Bean & Bloom', 4, '3 days ago']].map(([n, r, t]) => `<div class="list-row">${artBox(n[0] === 'S' ? 'dinner' : 'cafe', 0, 'width:48px;height:48px;border-radius:12px;flex:none')}<div class="grow"><div class="lbl">${n}</div><div class="cap mu">${t}</div></div>${stars(r)}</div>`).join('')}</div>
</div>
${tabbar('me')}${hb()}`);

screen('notifs', { flow: 'social', name: 'Notifications', next: 'tilly' }, () => `
${sb()}${hdr('Notifications', { back: 'home', right: `<span class="link lbl">Mark read</span>` })}
<div class="main pad" style="padding-bottom:20px">
  <div class="ov mu" style="margin:4px 0 4px">Today</div>
  ${[[av('Wanjiru', 40), '<b>Wanjiru</b> pitched Kiko\'s Kitchen for Friday. You in? 🍝', '2m', 1, 'huddle'], [`<div class="ibtn" style="width:40px;height:40px;background:var(--wn-bg);color:var(--wn)">${IF('timer')}</div>`, '<b>3 of 5 voted.</b> Huddle closes at 6pm.', '1h', 1, 'huddle'], [tillyAv(40), '<b>It\'s on:</b> Friday, 8pm at Saffron Yard. Table for 5.', '3h', 0, 'its-on'], [`<div class="ibtn" style="width:40px;height:40px;background:var(--pr-soft);color:var(--pr-tx)">${IF('car-profile')}</div>`, '<b>Leave in 15 min</b> to make your 8pm. Traffic\'s heavy on Waiyaki Way.', '4h', 0, 'plan-day']].map(([a, t, w, u, go]) => `<div class="list-row" data-go="${go}" style="align-items:flex-start">${a}<div class="grow b" style="font-size:14px;line-height:20px">${t}<div class="cap mu" style="margin-top:2px">${w} ago</div></div>${u ? `<span style="width:9px;height:9px;border-radius:5px;background:var(--ac);margin-top:6px"></span>` : ''}</div>`).join('')}
  <div class="ov mu" style="margin:18px 0 4px">This week</div>
  ${[[`<div class="ibtn" style="width:40px;height:40px;background:#DDF5E9;color:var(--ok)">${IF('money')}</div>`, '<b>Squared up:</b> you owe Brian KSh 1,850. Pay now or later.', 'Tue', 'square'], [`<div class="ibtn" style="width:40px;height:40px;background:var(--glow-bg);color:var(--glow-tx)">${IF('star-four')}</div>`, '<b>New this week:</b> 6 new places opened in Westlands.', 'Mon', 'explore'], [`<div class="stamp st-glow" style="width:40px;height:40px;font-size:16px">${IF('pencil-simple-line')}</div>`, 'You earned the <b>First take</b> stamp.', 'Sun', 'profile']].map(([a, t, w, go]) => `<div class="list-row" data-go="${go}" style="align-items:flex-start">${a}<div class="grow b" style="font-size:14px;line-height:20px">${t}<div class="cap mu" style="margin-top:2px">${w}</div></div></div>`).join('')}
</div>${hb()}`);

screen('tilly', { flow: 'social', name: 'Tilly chat', dark: true, next: 'settings' }, () => `
${sb()}
<div class="hdr"><div class="ibtn" data-go="home">${I('caret-left')}</div>${tillyAv(40)}<div class="grow"><div class="t3">Tilly</div><div class="cap mu">Your going-out concierge</div></div><div class="ibtn">${I('dots-three')}</div></div>
<div class="main pad col" style="gap:14px;padding-top:6px;padding-bottom:150px">
  <div class="me-bub">Something fun on Saturday with my sister. She's vegan, nothing too loud, Kilimani-ish</div>
  ${tillySays('Two good fits for Saturday, both with proper vegan menus and quiet enough to talk:', { who: false, size: 30 })}
  <div class="col" style="gap:10px;margin-left:40px">${[['Bean & Bloom', 'Vegan brunch · Kilimani · KSh 1,200', 'cafe', 'Vegan menu, venue-checked'], ['Jazz on the Terrace', 'Mercato Verde · 7:30pm · free entry', 'music', 'Seated, soft jazz']].map(([n, m, a, b], i) => `<div class="card flat row" style="padding:10px;gap:10px" data-go="${i ? 'event' : 'place'}">${artBox(a, 1, 'width:54px;height:54px;border-radius:12px;flex:none')}<div class="grow"><div class="lbl">${n}</div><div class="cap mu ell">${m}</div><div class="cap okt" style="font-weight:700">${b}</div></div></div>`).join('')}</div>
  <div class="row" style="gap:8px;margin-left:40px;flex-wrap:wrap"><span class="chip sm soft" data-go="plan-new">${I('users-three')}Plan with her</span><span class="chip sm">Something else</span></div>
  <div class="me-bub">The jazz one. Can you save us seats?</div>
  ${tillySays('It\'s free entry, no booking. I can ask them on WhatsApp to hold a table for 2 at 7:30pm. Want me to?', { who: false, size: 30 })}
</div>
<div style="position:absolute;left:0;right:0;bottom:0;padding:10px 16px 34px;background:var(--bg);z-index:20;border-top:1px solid var(--line)">
  <div class="chips" style="padding:0;margin-bottom:10px"><span class="chip sm">Yes, ask them</span><span class="chip sm">What about parking?</span><span class="chip sm">${I('image')}Send a poster</span></div>
  <div class="row" style="gap:8px"><div class="field grow" style="border-radius:999px;height:48px">${I('plus-circle')}Ask Tilly</div><div class="ibtn" style="width:48px;height:48px;border-radius:24px;background:var(--pr);color:var(--on-pr)">${IF('microphone')}</div></div>
</div>${hb()}`);

screen('settings', { flow: 'social', name: 'Settings and privacy', next: 'home' }, () => `
${sb()}${hdr('Settings', { back: 'profile' })}
<div class="main pad" style="padding-bottom:30px">
  <div class="ov mu" style="margin:4px 0 6px">Privacy</div>
  <div class="card flat" style="padding:2px 16px">
    <div class="list-row"><div class="grow"><div class="lbl">Who sees my visits</div><div class="cap mu">Friends you follow back</div></div><span class="lbl prt">Friends ${I('caret-right')}</span></div>
    <div class="list-row"><div class="grow"><div class="lbl">Show me in friend suggestions</div></div><span class="toggle on"></span></div>
    <div class="list-row"><div class="grow"><div class="lbl">Private profile</div></div><span class="toggle"></span></div>
  </div>
  <div class="ov mu" style="margin:20px 0 6px">Permissions</div>
  <div class="card flat" style="padding:2px 16px">${[['navigation-arrow', 'Location', 'While using the app', 'b-ok'], ['address-book', 'Contacts', 'Not allowed', 'b-promo'], ['bell', 'Notifications', 'On', 'b-ok'], ['microphone', 'Microphone', 'Only for voice notes', 'b-ok']].map(([ic, t, s, k]) => `<div class="list-row"><span class="prt" style="font-size:22px">${I(ic)}</span><div class="grow lbl">${t}</div>${badge(s, k)}</div>`).join('')}</div>
  <div class="ov mu" style="margin:20px 0 6px">Food and budget</div>
  <div class="card flat" style="padding:2px 16px"><div class="list-row"><div class="grow"><div class="lbl">Diet and allergies</div><div class="cap mu">Halal, no pork · Peanuts</div></div>${I('caret-right', 'mu')}</div><div class="list-row"><div class="grow"><div class="lbl">Low-data mode</div><div class="cap mu">Smaller photos, offline plan card</div></div><span class="toggle"></span></div></div>
  <div class="ov mu" style="margin:20px 0 6px">Your data</div>
  <div class="card flat" style="padding:2px 16px">${[['download-simple', 'Download my data'], ['pencil-simple', 'Correct my details'], ['hand-palm', 'Withdraw a consent']].map(([ic, t]) => `<div class="list-row"><span style="font-size:20px" class="tx2">${I(ic)}</span><span class="grow lbl">${t}</span>${I('caret-right', 'mu')}</div>`).join('')}<div class="list-row"><span style="font-size:20px;color:var(--er)">${I('trash')}</span><span class="grow lbl" style="color:var(--er)">Delete my account</span></div></div>
  <div class="cap mu" style="margin-top:12px">We follow Kenya's Data Protection Act 2019. Questions: privacy@tonightly.app</div>
</div>${hb()}`);
