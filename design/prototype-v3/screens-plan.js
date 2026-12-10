/* Row 3.3: the plan page. Time slots by kind of night, the big time picker, people and groups, Not tonight,
   Pitch a spot (going-out places only), list or swipe, Join and pitch, Simply decide with the second best, guests.
   (F12, F13, F16, F18, F20, T34 to T38). Decision rules (3.4) and Tilly booking (3.5) are entry points only. */
const planThumb = a => `<span class="art" style="width:44px;height:44px;border-radius:10px;flex:none">${artImg(a)}</span>`;
/* One pitch limit everywhere (F13): 3 each up to 4 people, 2 for 5 to 8, 1 for 9 or more. This plan has 6 people: 2 each.
   Five votes in each place: 5 of 6 have voted. Amani pitched Moto Choma Garden, so 1 of 2 pitches is left. */
const PIT = [
  { p: P.moto, by: 'Amani', y: 3, m: 1, n: 1 },
  { p: P.mlima, by: 'Zawadi', y: 3, m: 0, n: 2 },
  { p: P.sauti, by: 'Kip', y: 1, m: 2, n: 2 },
];
const PIT_YOU = { p: P.stage, by: 'you', y: 2, m: 1, n: 2 }; // the pitch made on pitch-search
const voteBar = (y, m, n) => `<div class="vote-bar"><i class="y" style="flex:${y}"></i><i class="m" style="flex:${m}"></i><i class="n" style="flex:${n || .001}"></i></div>`;
const planHead = (title, sub, back = 'plans', friend = false) => `${navBar('', { back, right: gb('share') + (friend || MODE !== '' ? '' : gb('dots', { go: 'plan-calloff-ask' })) })}<div class="pad"><h1 class="t1">${title}</h1><div class="sbd t-2 mt-1">${sub}</div></div>`;
const orgNote = () => `<div class="pad mt-4"><div class="note-pin"><span class="fn-em">${ic('edit', 'sm')} Note from Amani</span><br>Budget around 1,500 each. We start at 8 so everyone can make it.</div></div>`;

screen('plans', { t: 'Plans', row: '3.3', f: 'F12, F16', d: 'Your plans, newest first, then your saved groups. “+” starts a plan.' }, () => phone(`
  ${largeTitle('Plans', gb('plus', { go: 'new-plan' }))}
  <div class="pad col" style="gap:12px">
    <x-a class="card" data-go="plan-tonight"><div class="row" style="gap:12px">${planThumb('nyama-choma')}<span class="grow"><span class="hl">Friday choma night</span><br><span class="fn mu">Tonight · 8pm · Moto Choma Garden · 6 people</span></span>${tag('Tonight', 'ok')}</div></x-a>
    <x-a class="card" data-go="plan-3"><div class="row" style="gap:12px">${planThumb('brunch')}<span class="grow"><span class="hl">Work Friday lunch</span><br><span class="fn mu">Fri 12 Dec · 1pm · Join and pitch · 3 people</span></span>${tag('Pitching', 'pri')}</div></x-a>
    <x-a class="card" data-go="plan-join"><div class="row" style="gap:12px">${planThumb('nyama-choma')}<span class="grow"><span class="hl">Friday choma night</span><br><span class="fn mu">Fri 12 Dec · 8pm · Join and pitch</span></span>${tag('Pitching', 'pri')}</div><div class="row mt-3">${avs(PEOPLE.slice(0, 5), 1)}<span class="grow fn t-2" style="text-align:right">Closes 6pm · 5 of 6 joined</span></div></x-a>
    <x-a class="card" data-go="simply-sent"><div class="row" style="gap:12px">${planThumb('garden')}<span class="grow"><span class="hl">Date night</span><br><span class="fn mu">Sat 13 Dec · Simply decide · Leaf Garden</span></span>${tag('Waiting', '')}</div></x-a>
    <x-a class="card" data-go="decided"><div class="row" style="gap:12px">${planThumb('brunch')}<span class="grow"><span class="hl">Saturday brunch</span><br><span class="fn mu">Sat 13 Dec · Chai na Chapo · 4 going</span></span>${tag('It’s on', 'ok')}</div></x-a>
  </div>
  <div class="sec">${sh('Your groups', { see: 'groups' })}${grp([
    li({ t: 'Uni crew', s: 'Amani, Zawadi, Kip, Njeri, Baraka, Otieno', lead: avs(['Zawadi N', 'Kip R']), chev: true, go: 'new-plan' }),
    li({ t: 'Work Fridays', s: '3 people · last out 29 Nov', lead: avs(['Musa H', 'Lulu B']), chev: true, go: 'new-plan-3' }),
    li({ t: 'Choma Sundays', s: '12 people', lead: avs(['Tom G', 'Faith C']), chev: true, go: 'plan-12' })])}</div>
  <div class="pad mt-4 fn"><x-a class="pt" data-go="plans-empty">What a new person sees</x-a></div>`, { tab: 'plans' }));

screen('plans-empty', { t: 'Plans, empty', row: '3.3', f: 'F12', d: 'No plans yet: one clear start, and a plan for one is fine.' }, () => phone(`
  ${largeTitle('Plans', gb('plus', { go: 'new-plan' }))}
  ${empty('empty-plans', 'Nothing planned. Yet.', 'Start a plan, add friends, and decide together. Or just pick a place for yourself.', btn('Start a plan', { go: 'new-plan' }) + btn('Pick a place for yourself', { kind: 'plain', go: 'plan-solo' }))}`, { tab: 'plans' }));

screen('groups', { t: 'Groups', row: '3.3', f: 'F16', d: 'Saved, named groups; groups from past plans; suggested groups. Contacts only after consent.' }, () => phone(`
  ${navBar('Groups', { back: 'plans', right: btn('New', { kind: 'plain', size: 'sm', go: 'add-people' }) })}
  ${grp([li({ t: 'Uni crew', s: '6 people', chev: true, go: 'new-plan' }), li({ t: 'Work Fridays', s: '3 people', chev: true, go: 'new-plan-3' }), li({ t: 'Choma Sundays', s: '12 people', chev: true, go: 'plan-12' })], 'Saved')}
  <div class="sec">${grp([li({ t: 'Zawadi, Kip and Njeri', s: 'You planned 3 nights with them this month', lead: avs(['Zawadi N', 'Kip R', 'Njeri W']), right: btn('Save', { kind: 'tint', size: 'sm', go: 'groups' }) })], 'Suggested')}</div>
  <div class="sec">${grp([li({ t: 'Same people as “Choma night, 29 Nov”', s: '5 people', chev: true, go: 'add-people' })], 'From past plans')}</div>`));

const kinds = [['Brunch', '10am–1pm'], ['After work', '5–8pm'], ['Dinner', '7–10pm'], ['Late night', '10pm–late'], ['Day out', 'Pick hours'], ['Party', 'Pick hours']];
/* The plan opens with the group that was tapped (finding 2): the group of 6 or the group of 3. */
const G6 = { who: 'Uni crew · 6', plain: 'new-plan', vote: 'new-plan-vote', send: 'plan-join', pit: '2 for 6 people', name: 'Friday choma night', tp: 'time-picker', ap: 'add-people', sd: 'simply-decide', time: '8:00 pm', day: 'Fri 12' };
const G3 = { who: 'Work Fridays · 3', plain: 'new-plan-3', vote: 'new-plan-3-vote', send: 'plan-3', pit: '3 for 3 people', name: 'Work Friday lunch', tp: 'time-picker-3', ap: 'add-people-3', sd: 'simply-decide-3', time: '1:00 pm', day: 'Fri 12' };
/* Every tap on a new plan keeps its group and its way of deciding (pr3a-r2 finding 3): a slot, Time and Who go to screens for that group,
   and their Done comes back to the same plan screen. The vote forms have their own time picker and people list (…-vote). */
const newPlanBody = (vote, g = G6) => `
  ${navBar('New plan', { back: 'plans', close: true })}
  <div class="pad"><div class="field"><span class="grow hl">${g.name}</span>${ic('edit', 'sm')}</div></div>
  <div class="pad mt-6"><div class="fn-em mb-2">What kind of night?</div><div class="slots mt-2">${kinds.map(([k, t], i) => `<x-a class="slot ${i === 2 ? 'on' : ''}"${go(vote ? g.vote : g.plain)}><b>${k}</b><span>${t}</span></x-a>`).join('')}</div></div>
  <div class="mt-4">${chips(['Tonight', 'Tomorrow', 'Fri 12', 'Sat 13', 'Pick a day'].map((d, i) => chip(d, { on: i === 2, icon: i === 4 ? 'cal' : '' })))}</div>
  <div class="mt-4">${grp([li({ t: 'Time', val: `<b class="pt" style="font-weight:600">${g.time}</b>`, chev: true, go: g.tp + (vote ? '-vote' : '') }), li({ t: 'Who', val: g.who, chev: true, go: g.ap + (vote ? '-vote' : '') })])}</div>
  <div class="pad mt-6"><div class="fn-em">How do we decide?</div></div>
  <div class="pad mt-2 col" style="gap:8px">
    <x-a class="tile ${vote ? '' : 'on'} row" data-go="${g.plain}" style="gap:12px">${rad(!vote)}<span class="grow"><b class="hl">Simply decide</b><br><span class="fn mu">Plansy suggests strong options; you pick. If someone says no, the second best comes up.</span></span></x-a>
    <x-a class="tile ${vote ? 'on' : ''} row" data-go="${g.vote}" style="gap:12px">${rad(vote)}<span class="grow"><b class="hl">Join and pitch, then vote</b><br><span class="fn mu">Everyone joins and pitches by a time you set, then votes. Decides when all have voted or time is up.</span></span></x-a>
  </div>
  ${vote ? `<div class="mt-4">${grp([li({ t: 'Pitching closes', val: 'Fri 6:00 pm', chev: true, go: g.tp + '-vote' }), li({ t: 'Voting closes', val: 'Fri 7:00 pm', chev: true, go: g.tp + '-vote' }), li({ t: 'Pitches each', s: '3 up to 4 people · 2 for 5 to 8 · 1 for 9 or more', val: g.pit, chev: true }), li({ t: 'Most people', val: '8', chev: g === G6, go: g === G6 ? 'waitlist' : '' }), li({ t: 'Note from you', s: 'Pinned at the top of the plan', chev: true })], '', 'Places in play are going-out places only.')}</div>` : ''}`;
screen('new-plan', { t: 'New plan: Simply decide', row: '3.3', f: 'F12, F13', d: 'Time slots by kind of night, day chips, a big time, who, and the one choice that matters: Simply decide or Join and pitch.' }, () => phone(newPlanBody(false), { white: true, dock: btn('Show me strong options', { go: 'simply-decide' }) }));
screen('new-plan-vote', { t: 'New plan: Join and pitch', row: '3.3', f: 'F12, F13, F20, T36, T37', d: 'Join and pitch chosen: the organiser sets when pitching and voting close, pitches each (1 to 3 by group size), the most people, and a pinned note.' }, () => phone(newPlanBody(true), { white: true, scroll: 330, title: 'New plan', dock: btn('Send invites', { go: 'plan-join' }) }));
screen('new-plan-3', { t: 'New plan: group of 3', row: '3.3', f: 'F12, F13, F16', d: 'The plan opens with the group that was tapped: Work Fridays, 3 people. A slot, Time and Who keep the 3, and “Show me strong options” opens the options for 3.' }, () => phone(newPlanBody(false, G3), { white: true, dock: btn('Show me strong options', { go: 'simply-decide-3' }) }));
screen('new-plan-3-vote', { t: 'New plan: Join and pitch, group of 3', row: '3.3', f: 'F12, F13, F20', d: 'Join and pitch for 3 people: 3 pitches each (the limit is 3 each up to 4 people).' }, () => phone(newPlanBody(true, G3), { white: true, scroll: 330, title: 'New plan', dock: btn('Send invites', { go: 'plan-3' }) }));

/* The time picker and the people list each come in four forms: the group of 6 or of 3, Simply decide or Join and pitch.
   Done goes back to the same plan screen, so the group and the way of deciding never change (pr3a-r2 finding 3). */
const timePicker = (g, vote) => phone(newPlanBody(vote, g), {
  white: true, over: sheet(`<div class="pad row"><span class="t2 grow">Time</span>${btn('Done', { kind: 'plain', size: 'sm', go: vote ? g.vote : g.plain })}</div>
  <div class="mt-3">${chips((g === G3 ? ['12:00', '12:30', '1:00', '1:30', '2:00'] : ['7:00', '7:30', '8:00', '8:30', '9:00']).map((t, i) => chip(t + ' pm', { on: i === 2 })))}</div>
  <div class="wheel mt-2"><div class="hi"></div><div class="cl"><span>6</span><span class="n">7</span><span class="on">8</span><span class="n">9</span><span>10</span></div><div class="cl"><span>30</span><span class="n">45</span><span class="on">00</span><span class="n">15</span><span>30</span></div><div class="cl"><span></span><span class="n">am</span><span class="on">pm</span><span></span><span></span></div></div>
  <div class="pad fn mu center">${g === G3 ? 'Work Friday lunch · 3 people' : 'Dinner slot: 7pm to 10pm'}</div>`, { back: vote ? g.vote : g.plain })
});
screen('time-picker', { t: 'Big time picker', row: '3.3', f: 'F12', d: 'A big wheel with quick picks for the chosen kind of night. Done goes back to the group of 6, Simply decide.' }, () => timePicker(G6, false));
screen('time-picker-vote', { t: 'Big time picker (Join and pitch)', row: '3.3', f: 'F12, F20', d: 'The same picker for the group of 6 on Join and pitch: Done goes back to that form.' }, () => timePicker(G6, true));
screen('time-picker-3', { t: 'Big time picker: group of 3', row: '3.3', f: 'F12', d: 'The picker for Work Fridays, 3 people, Simply decide. Done keeps the 3.' }, () => timePicker(G3, false));
screen('time-picker-3-vote', { t: 'Big time picker: group of 3 (Join and pitch)', row: '3.3', f: 'F12, F20', d: 'The picker for Work Fridays, 3 people, Join and pitch. Done keeps the 3 and the vote.' }, () => timePicker(G3, true));

const addPeople = (g, vote, back, done) => phone(`
  ${navBar('Who’s coming?', { back, right: btn('Done', { kind: 'plain', size: 'sm', go: done }) })}
  <div class="pad"><div class="search">${ic('search', 'sm')}Name or number</div></div>
  <div class="mt-3">${chips((g === G3 ? ['Musa', 'Lulu'] : ['Zawadi', 'Kip', 'Njeri', 'Baraka', 'Otieno']).map(n => chip(n, { on: true, sm: true })))}</div>
  <div class="sec">${grp([g === G3 ? li({ t: 'Work Fridays', s: '3 people · all added', lead: avs(['Musa H', 'Lulu B']), tick: true }) : li({ t: 'Uni crew', s: '6 people · all added', lead: avs(['Zawadi N', 'Kip R']), tick: true }), g === G3 ? li({ t: 'Uni crew', s: '6 people', lead: avs(['Zawadi N', 'Kip R']) }) : li({ t: 'Work Fridays', s: '3 people', lead: avs(['Musa H', 'Lulu B']) })], 'Your groups')}</div>
  <div class="sec">${grp([li({ t: 'Same as “Choma night, 29 Nov”', s: '5 people', lead: avs(['Achieng A', 'Tom G']) }), li({ t: 'Zawadi, Kip and Njeri', s: 'Suggested: you often go out together', lead: avs(['Njeri W']) })], 'Reuse or suggested')}</div>
  <div class="sec">${grp([li({ t: 'Achieng A', lead: av('Achieng A'), right: ck(false) }), li({ t: 'Musa H', lead: av('Musa H'), right: ck(false) })], 'Recent')}</div>
  <div class="sec">${grp([li({ t: 'Find friends from contacts', s: 'Asks first. Numbers are matched, names never leave your phone.', lead: tile('primary-fill', 'phone'), chev: true, go: 'contacts-consent' + (done === 'plan-solo' ? '-solo' : done.replace('new-plan', '')) }), li({ t: 'Share a link instead', s: 'Works on WhatsApp; no app needed', lead: tile('switch-on', 'link'), chev: true, go: 'guest-join' })])}</div>
  <div class="sec">${grp([li({ t: 'Most people', val: '8', chev: g === G6 && done !== 'plan-solo', go: g === G6 && done !== 'plan-solo' ? 'waitlist' : '' }), li({ t: 'Save as a group', s: g === G3 ? 'Work Fridays is already saved' : 'Uni crew is already saved', sw: true })])}</div>`, { white: false });
screen('add-people-vote', { t: 'Add people (Join and pitch)', row: '3.3', f: 'F16, T36', d: 'The people list opened from the Join and pitch form for 6: Done goes back to that form.' }, () => addPeople(G6, true, 'new-plan-vote', 'new-plan-vote'));
screen('add-people-3', { t: 'Add people: group of 3', row: '3.3', f: 'F16, T36', d: 'The people list for Work Fridays, 3 people, Simply decide. Done keeps the 3.' }, () => addPeople(G3, false, 'new-plan-3', 'new-plan-3'));
screen('add-people-3-vote', { t: 'Add people: group of 3 (Join and pitch)', row: '3.3', f: 'F16, T36', d: 'The people list for Work Fridays, 3 people, Join and pitch. Done keeps the 3.' }, () => addPeople(G3, true, 'new-plan-3-vote', 'new-plan-3-vote'));
screen('add-people-solo', { t: 'Add people to a plan for one', row: '3.3', f: 'F12, F16', d: 'Invite people from a plan for one. Done goes back to that plan; it never moves it into the group of 6.' }, () => addPeople(G6, false, 'plan-solo', 'plan-solo'));

screen('add-people', { t: 'Add people', row: '3.3', f: 'F16, T36', d: 'Recents, saved groups, a past plan’s group, suggested groups; contacts only after consent; a cap on how many.' }, () => phone(`
  ${navBar('Who’s coming?', { back: 'new-plan', right: btn('Done', { kind: 'plain', size: 'sm', go: 'new-plan' }) })}
  <div class="pad"><div class="search">${ic('search', 'sm')}Name or number</div></div>
  <div class="mt-3">${chips(['Zawadi', 'Kip', 'Njeri', 'Baraka', 'Otieno'].map(n => chip(n, { on: true, sm: true })))}</div>
  <div class="sec">${grp([li({ t: 'Uni crew', s: '6 people · all added', lead: avs(['Zawadi N', 'Kip R']), tick: true }), li({ t: 'Work Fridays', s: '3 people', lead: avs(['Musa H', 'Lulu B']) })], 'Your groups')}</div>
  <div class="sec">${grp([li({ t: 'Same as “Choma night, 29 Nov”', s: '5 people', lead: avs(['Achieng A', 'Tom G']) }), li({ t: 'Zawadi, Kip and Njeri', s: 'Suggested: you often go out together', lead: avs(['Njeri W']) })], 'Reuse or suggested')}</div>
  <div class="sec">${grp([li({ t: 'Achieng A', lead: av('Achieng A'), right: ck(false) }), li({ t: 'Musa H', lead: av('Musa H'), right: ck(false) })], 'Recent')}</div>
  <div class="sec">${grp([li({ t: 'Find friends from contacts', s: 'Asks first. Numbers are matched, names never leave your phone.', lead: tile('primary-fill', 'phone'), chev: true, go: 'contacts-consent' }), li({ t: 'Share a link instead', s: 'Works on WhatsApp; no app needed', lead: tile('switch-on', 'link'), chev: true, go: 'guest-join' })])}</div>
  <div class="sec">${grp([li({ t: 'Most people', val: '8', chev: true, go: 'waitlist' }), li({ t: 'Save as a group', s: 'Uni crew is already saved', sw: true })])}</div>`, { white: false }));

const contactsConsent = back => phone(`
  ${navBar('', { back, close: true })}
  <div class="pad center"><div class="icon-tile" style="background:var(--primary-fill);width:64px;height:64px;border-radius:16px;margin:16px auto 0">${ic('users', 'lg')}</div><h1 class="t1 mt-4">Find friends on Plansy?</h1></div>
  <div class="pad mt-6 col" style="gap:14px">${[['phone', 'We check which numbers in your phone are on Plansy.'], ['lock', 'Names and other details never leave your phone.'], ['ban', 'We never message your contacts.'], ['refresh', 'Turn it off any time in Me, Privacy. We then delete the matches.']].map(([i, t]) => `<div class="row sbd" style="gap:12px;align-items:flex-start">${ic(i)}<span>${t}</span></div>`).join('')}</div>`,
  { dock: btn('Allow contacts', { go: back }) + btn('Not now', { kind: 'plain', go: back }) + '<div class="note">Kenya Data Protection Act 2019: your consent, your choice.</div>' });
/* The contacts ask goes back to the list it was opened from, so the group never changes on the way (pr3a-r2 finding 3). */
screen('contacts-consent', { t: 'Contacts consent', row: '3.3', f: 'F16, Kenya DPA', d: 'Contacts only with a clear yes. What we do, what we don’t, and how to turn it off.' }, () => contactsConsent('add-people'));
screen('contacts-consent-vote', { t: 'Contacts consent (Join and pitch)', row: '3.3', f: 'F16, Kenya DPA', d: 'The same ask, opened from the list for 6 on the Join and pitch form. Both buttons go back to that list.' }, () => contactsConsent('add-people-vote'));
screen('contacts-consent-3', { t: 'Contacts consent: group of 3', row: '3.3', f: 'F16, Kenya DPA', d: 'The same ask, opened from the list for Work Fridays, 3 people. Both buttons go back to that list.' }, () => contactsConsent('add-people-3'));
screen('contacts-consent-3-vote', { t: 'Contacts consent: group of 3 (Join and pitch)', row: '3.3', f: 'F16, Kenya DPA', d: 'The same ask for the 3, on the Join and pitch form. Both buttons go back to that list.' }, () => contactsConsent('add-people-3-vote'));
screen('contacts-consent-solo', { t: 'Contacts consent: plan for one', row: '3.3', f: 'F12, F16, Kenya DPA', d: 'The same ask, opened from Invite people on a plan for one. Both buttons go back to that list.' }, () => contactsConsent('add-people-solo'));

/* Simply decide */
const optCard = (p, i, o = {}) => `<x-a class="card ${o.sel ? 'tile on' : ''}" data-go="${o.go || 'simply-decide'}" style="display:block;padding:0;overflow:hidden"><div class="art" style="height:120px;border-radius:0">${artImg(p.art)}<span class="tl">${tag(i === 0 ? 'Best fit' : i === 1 ? 'Second best' : 'Also good', 'glass')}</span><span class="tr"><span class="match">${p.m}%</span></span></div><div style="padding:12px 14px" class="row"><span class="grow"><span class="hl">${p.n}</span><br><span class="fn mu">${p.k} · ${p.a} · ${p.price}</span><div class="reason">${o.why || p.why}</div></span>${rad(!!o.sel)}</div></x-a>`;
/* Any of the three options can be chosen (finding 3): the card you tap becomes the selected one and the main button names it. */
const SD = [[P.moto, 0, 'simply-decide', 'simply-sent', '<b>Fits everyone</b> · 2 of you love choma'], [P.mlima, 1, 'simply-decide-mlima', 'simply-sent-mlima', '<b>Fits everyone</b> · 3 of you saved it'], [P.stage, 2, 'simply-decide-stage', 'simply-sent-stage', '<b>Cheapest</b> · rising this week']];
const simplyBody = sel => phone(`
  ${navBar('Pick one', { back: 'new-plan' })}
  <div class="pad"><h1 class="t2">Strong options for 6, Friday 8pm</h1><x-a class="fn pt row mt-1" data-go="why-won" style="gap:4px">${ic('info', 'sm')}Why these</x-a></div>
  <div class="pad mt-2 fn t-2">Fits all 6: everyone’s spend, travel and food needs. Personal settings stay private. Tap an option to choose it.</div>
  <div class="pad mt-4 col" style="gap:12px">${SD.map(([p, i, me, , why], k) => optCard(p, i, { sel: k === sel, go: me, why })).join('')}</div>
  <div class="pad mt-3 fn"><x-a class="pt" data-go="pick-another">Search for another place</x-a></div>`, { dock: btn('Send ' + SD[sel][0].n, { go: SD[sel][3] }) });
const simplyDesc = 'Plansy suggests three strong options that fit everyone’s food needs, spend and travel. The organiser picks one. “Why these” is the entry to the rules (row 3.4).';
screen('simply-decide', { t: 'Simply decide: strong options', row: '3.3', f: 'F13, T23, T38', d: simplyDesc }, () => simplyBody(0));
screen('simply-decide-mlima', { t: 'Simply decide: Mlima Rooftop chosen', row: '3.3', f: 'F13', d: 'The organiser chose the second option. The main button names it.' }, () => simplyBody(1));
screen('simply-decide-stage', { t: 'Simply decide: Stage Nine Bar chosen', row: '3.3', f: 'F13', d: 'The organiser chose the third option. The main button names it.' }, () => simplyBody(2));

screen('simply-sent', { t: 'Simply decide: one said no', row: '3.3', f: 'F13, T34, T35', d: 'Answers come in. Baraka says no (too far), so the second best is ready. Nudge the one who hasn’t answered.' }, () => phone(`
  ${planHead('Friday choma night', 'Fri 12 Dec · 8pm · Simply decide')}
  <div class="pad mt-4"><x-a class="card row" data-go="place" style="gap:12px">${planThumb('nyama-choma')}<span class="grow"><span class="hl">Moto Choma Garden</span><br><span class="fn mu">Your pick · Kilimani</span></span>${tag('4 in', 'ok')}</x-a></div>
  <div class="sec">${grp([
    li({ t: 'Zawadi, Kip, Njeri, Otieno', s: 'In', lead: avs(['Zawadi N', 'Kip R']), right: `<span class="ok">${ic('check')}</span>` }),
    li({ t: 'Baraka', s: '“Too far for me tonight, can we stay in Westlands?”', lead: av('Baraka T'), right: tag('No', 'er') }),
    li({ t: 'Achieng', s: 'Hasn’t answered', lead: av('Achieng A'), right: btn('Nudge', { kind: 'tint', size: 'sm', go: 'simply-sent' }) })], 'Answers')}</div>
  <div class="pad mt-4">${callout('pri', 'refresh', '<b>The second best is ready.</b> Mlima Rooftop fits everyone, including the one who said no.')}</div>`, { dock: btn('See the second best', { go: 'second-best' }) + btn('Keep Moto Choma Garden', { kind: 'plain', go: 'decided-pick' }) }));

screen('second-best', { t: 'Second best', row: '3.3', f: 'F13', d: 'The second best, and why it now fits. One tap offers it to the group; the first choice is kept if you prefer.' }, () => phone(`
  ${navBar('Second best', { back: 'simply-sent' })}
  <div class="pad"><h1 class="t2">Offer Mlima Rooftop instead?</h1><div class="sbd t-2 mt-1">It fits all 6 on travel and budget. The 4 who said yes are asked again with one tap.</div></div>
  <div class="pad mt-4">${optCard(P.mlima, 1, { sel: true, go: 'second-best', why: '<b>Fits all 6 now</b> · tables for 6 at 8pm' })}</div>
  <div class="pad mt-4">${callout('', 'info', 'If someone says no again, you pick, or call the plan off. Plansy stops after the second best.')}</div>`, { dock: btn('Offer Mlima Rooftop', { go: 'second-best-asked' }) + btn('Pick myself', { kind: 'plain', go: 'pick-myself' }) }));

/* The group answers the second best (new). Nothing is decided by a vote: the organiser locks it in. */
screen('second-best-asked', { t: 'Second best: the group answers', row: '3.3', f: 'F13, T34', d: 'Mlima Rooftop was offered. The 4 who said yes are asked again, and so is the one who said no. The organiser locks it in, or sees what happens on another no.' }, () => phone(`
  ${planHead('Friday choma night', 'Fri 12 Dec · 8pm · Simply decide')}
  <div class="pad mt-4">${callout('pri', 'send', '<b>Mlima Rooftop offered.</b> The 4 who said yes are asked again, and so is the one who said no. They answer with one tap.')}</div>
  <div class="pad mt-4"><div class="card row" style="gap:12px">${planThumb('rooftop')}<span class="grow"><span class="hl">Mlima Rooftop</span><br><span class="fn mu">Second best · Westlands</span></span>${tag('5 yes', 'ok')}</div></div>
  <div class="sec">${grp([
    li({ t: 'Zawadi, Kip, Njeri, Otieno', s: 'Yes again', lead: avs(['Zawadi N', 'Kip R']), right: `<span class="ok">${ic('check')}</span>` }),
    li({ t: 'Baraka', s: 'Yes: “Westlands is fine, thanks”', lead: av('Baraka T'), right: `<span class="ok">${ic('check')}</span>` }),
    li({ t: 'Achieng', s: 'Hasn’t answered', lead: av('Achieng A'), right: tag('Waiting', '') })], 'Answers · 5 of 6')}</div>
  <div class="pad mt-4 fn mu">A vote never locks the plan. You lock it in when you’re ready, or the leader is locked at the deadline.</div>`,
  { dock: btn('Lock in Mlima Rooftop', { go: 'decided-second' }) + btn('If someone says no again', { kind: 'plain', go: 'second-best-no' }) }));

/* The second best is rejected too (new) */
screen('second-best-no', { t: 'Second best rejected too', row: '3.3', f: 'F13', d: 'Two places got a no. Plansy stops offering. The organiser picks, or calls the plan off. Nothing is sent without a tap.' }, () => phone(`
  ${planHead('Friday choma night', 'Fri 12 Dec · 8pm · Simply decide')}
  <div class="pad mt-4">${callout('wn', 'x', '<b>No again.</b> Someone said no to Mlima Rooftop too.')}</div>
  <div class="sec">${grp([
    li({ t: 'Moto Choma Garden', s: '4 yes · 1 no · 1 not answered', lead: planThumb('nyama-choma'), tick: false }),
    li({ t: 'Mlima Rooftop', s: '4 yes · 1 no · 1 not answered', lead: planThumb('rooftop') })], 'Tried so far')}</div>
  <div class="sec">${grp([
    li({ t: 'Plansy stops offering', s: 'Two places is enough to ask of friends.' }),
    li({ t: 'You pick', s: 'From the strong options, or search for another place.' }),
    li({ t: 'Or call it off', s: 'Everyone who joined is told. You can undo it for 10 seconds.', go: 'plan-calloff-ask', chev: true })], 'What happens next')}</div>`,
  { dock: btn('Pick a place', { go: 'simply-decide' }) + btn('Call off the plan', { kind: 'plain', go: 'plan-calloff-ask' }) }));

screen('why-won', { t: 'Why these (entry to 3.4)', row: '3.3', f: 'F21 entry only', d: 'Entry point only. The reasons are counts and no names: nobody’s own limits or food needs show on a shared screen. The decision rules and their simulation are row 3.4.' }, () => phone(`
  ${navBar('Why these', { back: 'simply-decide' })}
  <div class="pad"><div class="col" style="gap:10px">${[['leaf', 'Fits everyone’s food needs and travel.'], ['wallet', 'Spend: within everyone’s limit.'], ['heart', 'Taste: 4 of 6 like grills, 3 of 6 saved Mlima Rooftop.']].map(([i, t]) => `<div class="card row sbd" style="gap:12px">${ic(i)}<span>${t}</span></div>`).join('')}</div>
  <div class="callout mt-4">${ic('lock', 'sm')}<span>Personal settings stay private. This page shows counts, never who set what.</span></div>
  <div class="callout mt-2">${ic('info', 'sm')}<span>Entry point only. How the winner and the runner-up are chosen is designed in row 3.4.</span></div></div>`, { dock: btn('Back to options', { kind: 'tint', go: 'simply-decide' }) }));

/* Join and pitch, then vote */
/* `closed`: voting has started, so a row is a plain fact. It does not open the place page, whose "Add to plan" would be a way back into pitching (pr3a-r2 finding 6). */
const pitchRows = (list, closed) => list.map(x => li({ t: x.p.n, s: `Pitched by ${x.by} · ${x.p.a} · ${x.p.price}`, lead: planThumb(x.p.art), right: `<span class="match flat">${x.p.m}%</span>`, go: closed ? '' : 'place' })).join('');
// Shared screen (KIT.md privacy rule): only In is named, the rest are counts. A friend gets no Nudge.
const planJoinBody = (list, foot) => `
  ${planHead('Friday choma night', 'Fri 12 Dec · 8pm · Uni crew')}
  <div class="pad mt-4"><div class="card row" style="gap:14px"><span class="ring" style="--p:62%"><span>1h 20</span></span><span class="grow"><span class="hl">Join and pitch</span><br><span class="fn mu">Until 6:00pm. Then everyone votes until 7pm. It decides when all have voted or time is up.</span></span></div></div>
  ${orgNote()}
  <div class="sec">${grp([
    li({ t: '4 going', s: 'Amani, Zawadi, Kip, Otieno', lead: avs(['Amani K', 'Zawadi N', 'Kip R']) }),
    li({ t: '1 maybe · 1 can’t go', s: MODE === 'friend' ? '1 not joined yet' : '1 not joined yet · 1 note for you', lead: tile('text-muted', 'users'), right: MODE === 'friend' ? '' : btn('Nudge 1', { kind: 'tint', size: 'sm', go: 'plan-join' }) })], 'People · 6', 'Only people who are going show by name.')}</div>
  <div class="sec">${grp([pitchRows(list)], `Places pitched · ${list.length}`, foot)}</div>`;
screen('plan-join', { t: 'Plan: Join and pitch', row: '3.3', f: 'F20, F13, T34, T37', d: 'The Join and pitch step: a clock to the organiser’s time, the pinned note, who has joined, Nudge, places pitched so far, Pitch a spot. 2 pitches each for 6 people; 1 is left. The vote opens at 6pm.' }, () => phone(
  planJoinBody(PIT, 'You have 1 of 2 pitches left. Going-out places only.'),
  { dock: btn('Pitch a spot', { icon: 'plus', go: 'pitch-search' }) + `<div class="note"><x-a data-go="vote-preview" class="pt">Preview the vote</x-a> · <x-a data-go="plan-nobody" class="pt">If nobody joins</x-a></div>` }));
screen('plan-join-2', { t: 'Plan: a spot pitched', row: '3.3', f: 'F13, F20', d: 'After pitching Stage Nine Bar: it shows in the list as pitched by you, and the count left goes down to 0 of 2.' }, () => phone(
  planJoinBody(PIT.concat([PIT_YOU]), 'You have 0 of 2 pitches left. You’ve used both. Going-out places only.'),
  { scroll: 400, title: 'Friday choma night', dock: btn('Preview the vote', { go: 'vote-preview' }) + `<div class="note">Voting opens at 6pm. Everyone can still pitch until then.</div>` }));

/* The invitee's screens. Nothing food-related is set at first; a food need asks for the health-facts yes before it is kept (F20, T38). */
const joinBody = food => phone(`
  ${navBar('', { back: 'activity', close: true })}
  <div class="pad"><div class="art" style="height:150px">${artImg('nyama-choma')}<div class="scrim"></div><div class="ov"><div class="fn">Amani invited you</div><div class="t3" style="color:#FFFFFF">Friday choma night</div><div class="fn">Fri 12 Dec · 8pm · 6 people</div></div></div></div>
  <div class="pad mt-4">${seg([['Going', food ? 'join-ticked' : 'join'], ['Maybe', food ? 'join-ticked' : 'join'], ['Can’t go', 'join-cant']], 0)}</div>
  ${orgNote()}
  <div class="pad mt-6"><div class="fn-em">Three quick taps (only Plansy uses these, to filter)</div></div>
  <div class="mt-2">${grp([li({ t: 'Food needs', val: food ? 'Halal' : 'Not set', chev: true, go: food ? 'join-needs-ticked' : 'join-needs' }), li({ t: 'Most I’ll spend', val: 'KES 2,000', chev: true, go: food ? 'join-needs-ticked' : 'join-needs' }), li({ t: 'Can’t travel to', val: 'Karen', chev: true, go: food ? 'join-needs-ticked' : 'join-needs' })], '', 'Others see the filters, not who set them.')}</div>`,
  { dock: btn('Join and pitch a spot', { go: 'pitch-search-friend' }) });
screen('plan-join-friend', { mode: 'friend', t:'Plan: a friend has pitched', row: '3.3', f: 'F13, F20', d: 'After the friend pitches Stage Nine Bar: it shows as pitched by you, and 1 of 2 pitches is left.' }, () => phone(
  planJoinBody(PIT.concat([PIT_YOU]), 'You have 1 of 2 pitches left. Going-out places only.'),
  { scroll: 400, title: 'Friday choma night', dock: btn('Preview the vote', { go: 'vote-preview-friend' }) + `<div class="note">Voting opens at 6pm. You can pitch one more until then.</div>` }));

screen('join', { mode: 'friend', t:'Invite: join and answer', row: '3.3', f: 'F20, T35, T38', d: 'An invitee: Going, Maybe or Can’t go; then three quick taps (food needs not set, most I’ll spend, can’t travel to), then pitch. 2 pitches each for 6 people.' }, () => joinBody(false));
screen('join-ticked', { mode: 'friend', t:'Invite: a food need set', row: '3.3', f: 'F20, T38, Kenya DPA', d: 'After the health-facts yes at join: Halal shows as set. Reached only through the consent screen.' }, () => joinBody(true));
const joinNeeds = o => needsBody(Object.assign({ back: 'join', done: 'join', consent: 'health-consent-join' }, o));
screen('join-needs', { mode: 'friend', t:'Join: three quick taps', row: '3.3', f: 'T38', d: 'The same three taps while joining. No food need is ticked; ticking one asks for the health-facts yes first.' }, () => joinNeeds({ chipGo: 'health-consent-join' }));
screen('join-needs-ticked', { mode: 'friend', t:'Join: food need saved', row: '3.3', f: 'T38, Kenya DPA', d: 'After the health-facts yes at join: Halal is ticked and kept. Done goes back to the invite with Halal set.' }, () => joinNeeds({ chipGo: 'join-needs-ticked', on: 'Halal', note: savedNote, done: 'join-ticked', back: 'join-ticked' }));
screen('join-needs-declined', { mode: 'friend', t:'Join: food needs not saved', row: '3.3', f: 'T38, Kenya DPA', d: 'After Not now: food needs cleared and off, nothing saved. Done goes back to the invite, and joining goes on.' }, () => joinNeeds({ chipGo: 'health-consent-join', note: declinedNote }));

screen('join-cant', { mode: 'friend', t:'Can’t go: Not tonight', row: '3.3', f: 'F12, T35', d: '“Not tonight” is free text, seen only by the organiser. Can’t go is always one tap away.' }, () => phone(`
  ${navBar('', { back: 'join', close: true })}
  <div class="pad"><div class="hl">Friday choma night</div><div class="fn mu">Fri 12 Dec · 8pm</div></div>
  <div class="pad mt-4">${seg([['Going', 'join'], ['Maybe', 'join'], ['Can’t go', 'join-cant']], 2)}</div>
  <div class="pad mt-6"><label class="flabel">Not tonight (optional)</label><div class="field multi focus"><span>Work dinner on Friday. Next week works!<span class="caret"></span></span></div><div class="fn mu mt-2">${ic('lock', 'sm')} Only Amani sees this.</div></div>
  <div class="pad mt-4">${grp([li({ t: 'Ask me next time this group plans', sw: true })])}</div>`, { white: true, dock: btn('Send to Amani', { go: 'plans' }) }));

/* One pitch rule (F13): 3 each up to 4 people, 2 for 5 to 8, 1 for 9 or more. Three roles draw it:
   the organiser of 6 (1 of 2 left), a friend in the same group (2 of 2 left), and a member of the group of 12 (1 of 1 left). */
const pitchSearchBody = o => phone(`
  ${navBar('Pitch a spot', { back: o.back, right: `<span class="fn-em mu" style="padding-right:8px">${o.left} left</span>` })}
  <div class="pad"><div class="search">${ic('search', 'sm')}Search going-out places</div></div>
  <div class="mt-3">${chips([chip('Fits the group', { on: true }), chip('Saved by you'), chip('Near Westlands'), chip('Under KES 2,000')])}</div>
  <div class="pad mt-2 fn t-2">${o.rule} You have ${o.left} of ${o.total} left.</div>
  <div class="pad mt-3 col" style="gap:12px">${o.cards.map(([p, by]) => `<div class="card" style="padding:0;overflow:hidden"><div class="row" style="padding:12px;gap:12px;align-items:flex-start">${`<span class="art" style="width:84px;height:84px;border-radius:12px;flex:none">${artImg(p.art)}</span>`}<span class="grow"><span class="hl">${p.n}</span><br><span class="fn mu">${p.k} · ${p.a} · ${p.price}</span><div class="reason">${p.why}</div></span><span class="match flat">${p.m}%</span></div><div class="row" style="padding:0 12px 12px">${by ? tag('Already pitched by ' + by, '') : btn('Pitch', { kind: 'tint', size: 'sm', icon: 'plus', go: o.after })}<span class="grow"></span><x-a class="fn pt" data-go="place">Details</x-a></div></div>`).join('')}</div>`, { tab: false });
screen('pitch-search', { t: 'Pitch a spot', row: '3.3', f: 'F12, F13, T23', d: 'The organiser of 6: search with cards to pitch from; suggestions that fit this group first; going-out places only; 1 of 2 pitches left (Amani already pitched one).' }, () => pitchSearchBody({ back: 'plan-join', left: 1, total: 2, rule: '2 pitches each for 6 people.', after: 'plan-join-2', cards: [[P.mlima, 'Zawadi'], [P.sauti, 'Kip'], [P.stage, '']] }));
screen('pitch-search-friend', { mode: 'friend', t:'Pitch a spot: a friend', row: '3.3', f: 'F13, F20', d: 'A friend in the group of 6, before pitching anything: 2 of 2 pitches left. Pitch goes to the plan with 1 of 2 left.' }, () => pitchSearchBody({ back: 'join', left: 2, total: 2, rule: '2 pitches each for 6 people.', after: 'plan-join-friend', cards: [[P.mlima, 'Zawadi'], [P.sauti, 'Kip'], [P.stage, '']] }));
screen('pitch-search-12', { t: 'Pitch a spot: group of 12', row: '3.3', f: 'F13, F18', d: 'Choma Sundays, 12 people: 1 pitch each, 1 left. Leaf Garden was pitched by 2 already; pitching it adds you and merges the places.' }, () => pitchSearchBody({ back: 'plan-12', left: 1, total: 1, rule: '1 pitch each for 12 people. Same places are merged.', after: 'plan-12-after', cards: [[P.moto, '3 people'], [P.mlima, 'Zawadi'], [P.leaf, '']] }));

const swipeCard = (p, back) => `<div class="swc ${back ? 'back' : ''}"><div class="art">${artImg(p.art)}<span class="tl">${tag('Pitched by Amani', 'glass')}</span><span class="tr"><span class="match">${p.m}%</span></span></div>
  <div style="padding:14px 16px"><div class="t3">${p.n}</div><div class="fn mu">${p.k} · ${p.a} · ${p.price}${dist(p)}</div><div class="reason">${p.why}</div>
  <div class="card mt-3" style="padding:10px 12px;background:var(--surface-2)"><span class="fn">“Huge platters, fast service, loud music after 10.” <span class="mu">· Take by Kip</span></span></div>
  <div class="row mt-2 fn mu" style="gap:6px">${ic('link', 'sm')}2 posts linked · news and guides · <span class="pt">See</span></div></div></div>`;
screen('vote-swipe', { t: 'Vote: swipe', row: '3.3', f: 'F18, T23', d: 'Full-screen cards with art or photo, a Take and linked posts. Right for yes, left for no, up for maybe. Matches show as they form.' }, () => phone(`
  <div class="nb" style="margin-top:0">${gb('x', { go: 'vote-open' })}<span class="ttl">2 of 3 · closes 7pm</span><span class="sp"></span>${gb('list', { go: 'vote-list' })}</div>
  <div class="pad">${seg([['List', 'vote-list'], ['Swipe', 'vote-swipe']], 1)}</div>
  ${swipeCard(P.mlima, true)}${swipeCard(P.moto)}
  <div style="position:absolute;bottom:52px;left:0;right:0;display:flex;justify-content:center;align-items:center;gap:22px"><x-a class="swbtn no"${go('vote-list')}>${ic('x', 'lg')}</x-a><x-a class="swbtn maybe"${go('vote-list')}>${ic('updown')}</x-a><x-a class="swbtn yes" data-go="match">${ic('heart', 'lg')}</x-a></div>`));

screen('match', { t: 'A match forms', row: '3.3', f: 'F18', d: 'Everyone who has voted said yes: the match shows at once. The plan still waits for all votes or the time.' }, () => phone(`
  <div class="nb">${gb('x', { go: 'vote-open' })}<span class="ttl">2 of 3 · closes 7pm</span><span class="sp"></span></div>
  ${swipeCard(P.moto)}
  <div class="dim"></div><div style="position:absolute;left:24px;right:24px;top:220px;z-index:60" class="card center"><div class="avs" style="justify-content:center">${PEOPLE.slice(0, 4).map(n => av(n, 'lg')).join('')}</div><h2 class="dsp mt-4" style="font-size:30px">It’s a match</h2><p class="sbd t-2">All 4 who voted said yes to <b>Moto Choma Garden</b>. Waiting for 2 more, or 7pm.</p>${btn('Keep voting', { go: 'vote-list' })}</div>`));

/* The organiser's vote list and the friend's own (vote-list-friend): same list, but the friend has no Nudge and no time-up controls. */
const voteListBody = () => phone(`
  ${navBar('Vote', { back: 'vote-open', right: gb('cards', { go: 'vote-swipe' }) })}
  <div class="pad"><div class="hl">Friday choma night</div><div class="fn mu">Fri 12 Dec · 8pm · Uni crew · 6 people</div></div>
  <div class="pad mt-3">${seg([['List', 'vote-list'], ['Swipe', 'vote-swipe']], 0)}</div>
  <div class="pad mt-3 row"><span class="ring" style="--p:40%;width:44px;height:44px"><span style="width:36px;height:36px">36m</span></span><span class="grow fn t-2">5 of 6 voted. Decides when all have voted, or at 7pm.</span>${MODE === 'friend' ? '' : btn('Nudge 1', { kind: 'tint', size: 'sm', go: 'vote-list' })}</div>
  <div class="pad mt-4 col" style="gap:12px">${PIT.concat([PIT_YOU]).map((x, i) => `<div class="card"><div class="row" style="gap:12px">${planThumb(x.p.art)}<span class="grow"><span class="hl">${x.p.n}</span><br><span class="fn mu">by ${x.by} · ${x.p.m}% match</span></span>${i < 2 ? tag('3 yes', 'ok') : ''}</div>
    <div class="mt-3">${voteBar(x.y, x.m, x.n)}</div><div class="row mt-2"><span class="fn mu grow">${x.y} yes · ${x.m} maybe · ${x.n} no</span>${seg([['No', 'vote-list'], ['Maybe', 'vote-list'], ['Yes', 'match']], i === 0 ? 2 : i === 1 ? 1 : 0).replace('class="seg"', 'class="seg" style="width:180px"')}</div></div>`).join('')}</div>
  <div class="pad mt-4 fn mu">When the last vote is in, the plan moves to <x-a class="pt"${go('decided')}>It’s on</x-a>. ${MODE === 'friend' ? 'If time runs out first, Amani is asked what to do. You are told what happens.' : `If time runs out first, it closes with the votes it has (<x-a class="pt" data-go="vote-ended">a tie at 7pm</x-a>, or <x-a class="pt" data-go="vote-none">no votes at all</x-a>).`} <x-a class="pt" data-go="vote-offline">Offline?</x-a></div>`);
screen('vote-list', { t: 'Vote: list', row: '3.3', f: 'F18, F20', d: 'Places in play as a list: your vote on each, live counts, a match badge as it forms, who still has to vote.' }, voteListBody);
screen('vote-list-friend', { mode: 'friend', t: 'Vote: list (friend)', row: '3.3', f: 'F18, F20', d: 'The friend’s own vote list: the same places and counts, with no Nudge and no time-up controls (a tie or no votes is Amani’s to settle).' }, voteListBody);

screen('vote-none', { t: 'Time up with no votes', row: '3.3', f: 'F20', d: 'Voting closed at 7pm and nobody voted. Plansy does not pick for the group. The organiser adds time, picks, or calls the plan off.' }, () => phone(`
  ${planHead('Friday choma night', 'Voting closed at 7pm · 0 of 6 voted', 'vote-open')}
  <div class="pad mt-4">${callout('wn', 'timer', '<b>Nobody voted.</b> Time ran out with no votes, so nothing is decided.')}</div>
  <div class="sec">${grp([pitchRows(PIT.concat([PIT_YOU]))], 'Places pitched · 4')}</div>
  <div class="sec">${grp([
    li({ t: 'Plansy does not pick for you', s: 'A plan with no votes stays open until you act.' }),
    li({ t: 'Add an hour', s: 'Everyone who hasn’t voted gets one nudge. You see the message first.' }),
    li({ t: 'Call off the plan', s: 'Everyone who joined is told. You can undo it for 10 seconds.', chev: true, go: 'plan-calloff-ask' })], 'What happens next')}</div>`,
  { dock: btn('Add an hour to voting', { go: 'vote-list' }) + btn('Pick a place myself', { kind: 'plain', go: 'pick-myself' }) }));

screen('plan-nobody', { t: 'Nobody has joined yet', row: '3.3', f: 'F20', d: 'Invites are out and nobody has joined. The organiser can still pitch, nudge everyone or switch to Simply decide. Nothing is decided on its own.' }, () => phone(`
  ${planHead('Friday choma night', 'Fri 12 Dec · 8pm · Uni crew')}
  <div class="pad mt-4"><div class="card row" style="gap:14px"><span class="ring" style="--p:12%"><span>5h 40</span></span><span class="grow"><span class="hl">Nobody has joined yet</span><br><span class="fn mu">0 of 5 joined. Invites went out 20 minutes ago. Pitching closes at 6pm.</span></span></div></div>
  <div class="pad mt-4"><div class="card"><div class="fn-em">The nudge we’d send</div><div class="sbd mt-1">“Amani invited you to Friday choma night, Fri 12 Dec, 8pm. Join and pitch by 6pm.”</div><div class="fn mu mt-2">${ic('lock', 'sm')} You see this before anything is sent.</div></div></div>
  <div class="sec">${grp([
    li({ t: 'You can still pitch', s: 'Your pitches show to friends when they join.' }),
    li({ t: 'At 6pm with nobody in', s: 'We ask you: add time, switch to Simply decide, or call it off.' }),
    li({ t: 'Call off the plan', s: 'You can undo it for 10 seconds.', chev: true, go: 'plan-calloff-ask' })], 'What happens next')}</div>`,
  { dock: btn('Send the nudge to all 5', { go: 'plan-nobody' }) + btn('Switch to Simply decide', { kind: 'plain', go: 'simply-decide' }) }));

screen('plan-calloff-ask', { t: 'Call off the plan?', row: '3.3', f: 'F17', d: 'The organiser calls the plan off. The message to friends shows first. Nothing is booked, so nothing is cancelled with a venue.' }, () => phone(planJoinBody(PIT, 'You have 1 of 2 pitches left. Going-out places only.'), {
  over: sheet(`<div class="pad"><div class="t2">Call off Friday choma night?</div>
  <div class="card mt-3"><div class="fn-em">The message to the 4 who joined</div><div class="sbd mt-1">“Amani called off Friday choma night. Nothing was booked.”</div></div>
  <div class="fn mu mt-3">You can undo it for 10 seconds.</div>
  <div class="mt-4">${btn('Call off the plan', { go: 'plan-called-off' })}</div>${btn('Keep the plan', { kind: 'plain', go: 'plan-join' })}</div>`, { back: 'plan-join' })
}));

screen('plan-called-off', { t: 'Plan called off, undo', row: '3.3', f: 'F17', d: 'Called off. Friends were told. Undo works for 10 seconds and brings back the pitches and votes; after that the plan can be copied into a new one.' }, () => phone(`
  ${planHead('Friday choma night', 'Fri 12 Dec · 8pm · Called off', 'plans')}
  <div class="pad mt-4">${callout('wn', 'x', '<b>Called off.</b> The 4 who joined were told. Nothing was booked.')}</div>
  <div class="sec">${grp([
    li({ t: 'Undo for 10 seconds', s: 'Brings back the people, pitches and votes. Friends are told it’s back on.', chev: true, go: 'plan-join' }),
    li({ t: 'After that', s: 'It moves to past plans. You can copy it into a new plan with the same people.' }),
    li({ t: 'Start a new plan', s: 'With the same people', chev: true, go: 'new-plan' })], 'What happens next')}</div>`,
  { tab: 'plans', over: `<div class="toast">${ic('check', 'sm')}<span class="grow"><b>Plan called off.</b> Friends were told.</span><x-a class="pt fn-em" data-go="plan-join">Undo</x-a></div>` }));

screen('vote-ended', { t: 'Time up with a tie', row: '3.3', f: 'F20, F21 entry', d: 'Voting closed at 7pm with 5 of 6 votes and a tie. The organiser is asked; how ties break is row 3.4.' }, () => phone(`
  ${planHead('Friday choma night', 'Voting closed at 7pm · 5 of 6 voted', 'vote-open')}
  <div class="pad mt-4">${callout('wn', 'timer', '<b>It’s a tie.</b> Moto Choma Garden and Mlima Rooftop both have 3 yes. The organiser picks.')}</div>
  <div class="pad mt-4 col" style="gap:12px">${optCard(P.moto, 0, { sel: true, go: 'vote-ended', why: '3 yes · 1 maybe · 1 no' })}${optCard(P.mlima, 1, { go: 'vote-ended', why: '3 yes · 2 no' })}</div>
  <div class="pad mt-3 fn"><x-a class="pt" data-go="why-won">How ties break (row 3.4)</x-a></div>`, { dock: btn('Pick Moto Choma Garden', { go: 'decided-tie' }) }));

/* One "It's on" for each way a plan can be decided (F13, F20). Each says what really happened and names no friend's setting. */
const decidedScreen = o => { const fr = MODE === 'friend', nl = fr || o.noWhy; return phone(`
  ${navBar('', { back: 'plans', right: gb('share') })}
  <div class="pad center"><div class="ck on" style="width:56px;height:56px;margin:0 auto;background:var(--switch-on)">${ic('check', 'lg')}</div><h1 class="dxl mt-3">It’s on.</h1><p class="sbd t-2">${o.line}</p></div>
  <div class="pad mt-2"><div class="art" style="height:170px">${artImg(o.art)}<div class="scrim"></div><div class="ov"><div class="t3" style="color:#FFFFFF">${o.n}</div><div class="fn">${o.when}</div></div></div></div>
  <div class="mt-4">${grp([
    o.why ? li({ t: o.why[0], s: o.why[1], chev: !nl, go: nl ? '' : 'why-won', lead: tile('text-muted', 'info') }) : '',
    o.next ? li({ t: o.next[0], s: o.next[1], chev: !nl, go: nl ? '' : 'place', lead: tile('text-muted', 'refresh') }) : '',
    li({ t: 'Square up later', s: 'Bill split after the night', chev: true, lead: tile('text-muted', 'wallet'), go: 'square-up-note' })].filter(Boolean))}</div>`,
  { dock: fr ? btn('Back to my plans', { kind: 'tint', go: 'plans' }) + `<div class="note">Amani books the table. Booking is designed in row 3.5.</div>`
    : btn('Book with Tilly', { icon: 'sparkle', go: 'book-entry-note' }) + `<div class="note">Booking is designed in row 3.5; this is the entry point.</div>` }); };
screen('decided', { t: 'It’s on: full vote', row: '3.3', f: 'F13, F20, F9 entry', d: 'Join and pitch, then vote: all 6 voted and Moto Choma Garden won. The runner-up, why it won (entry to 3.4) and Book with Tilly (entry to 3.5).' }, () => decidedScreen({
  line: 'All 6 voted. Moto Choma Garden won with 5 yes.', art: 'nyama-choma', n: 'Moto Choma Garden', when: 'Fri 12 Dec · 8pm · 6 people · Kilimani',
  why: ['Why it won', 'Counts only, no names'], next: ['Runner-up: Mlima Rooftop', 'Comes up if this one can’t take you'] }));
screen('decided-pick', { t: 'It’s on: Simply decide pick', row: '3.3', f: 'F13', d: 'Simply decide: the organiser kept the first pick. No vote ran, so it says who answered, not who won.' }, () => decidedScreen({
  line: 'The organiser picked Moto Choma Garden. 4 said yes, 1 said no and 1 hasn’t answered.', art: 'nyama-choma', n: 'Moto Choma Garden', when: 'Fri 12 Dec · 8pm · 6 people · Kilimani',
  why: ['Why this was suggested', 'Counts only, no names'], next: ['Second best: Mlima Rooftop', 'Still ready if plans change'] }));
screen('decided-second', { t: 'It’s on: the second best', row: '3.3', f: 'F13', d: 'Simply decide, after a no: the group said yes to the second best and the organiser locked it in.' }, () => decidedScreen({
  line: 'The group said yes to the second best: 5 of 6 answered yes. The organiser locked it in.', art: 'rooftop', n: 'Mlima Rooftop', when: 'Fri 12 Dec · 8pm · 6 people · Westlands',
  why: ['Why the second best', 'Counts only, no names'], next: ['First pick: Moto Choma Garden', 'Had 1 no, so it was set aside'] }));
screen('decided-solo', { t: 'It’s on: a plan for one', row: '3.3', f: 'F12, F13', d: 'Just the organiser: no vote and no group, so it says so. Inviting friends is still one tap away.' }, () => decidedScreen({
  line: 'Just you, so there was no vote. Sauti Lounge is your pick.', art: 'live-music', n: 'Sauti Lounge', when: 'Thu 11 Dec · 6pm · just you · Westlands',
  next: ['Other pick: Stage Nine Bar', 'Still saved in case plans change'] }));
screen('decided-tie', { t: 'It’s on: after a tie', row: '3.3', f: 'F20', d: 'Time ran out with a tie. The organiser picked, and the screen says so.' }, () => decidedScreen({
  line: 'It was a tie after 5 of 6 voted, 3 yes each. The organiser picked Moto Choma Garden.', art: 'nyama-choma', n: 'Moto Choma Garden', when: 'Fri 12 Dec · 8pm · 6 people · Kilimani',
  why: ['How the tie was broken', 'The organiser chose between the two'], next: ['Tied: Mlima Rooftop', '3 yes · 2 no'] }));

/* The night (T35, T44). A friend's three answers end on the friend's own "Amani is told" state. Only the organiser sees `resize`, from `plan-tonight`.
   No screen draws a confirmed booking (row 3.5), so every table line says "if the table is confirmed". */
screen('still-coming', { mode: 'friend', t:'On the night: still coming? (friend)', row: '3.3', f: 'T35', d: 'A friend, two hours before: “Still coming?” with Yes, Late and No. One tap tells the organiser; nothing reaches the venue from here.' }, () => phone(`
  ${planHead('Friday choma night', 'Tonight · 8pm · Moto Choma Garden', 'activity', true)}
  <div class="pad mt-4"><div class="card"><div class="hl">Still coming tonight?</div><div class="fn mu">Amani is arranging the table for 6, if the table is confirmed.</div><div class="btns mt-3">${btn('Yes', { kind: 'tint', size: 'md', go: 'coming-yes' })}${btn('Late', { kind: 'tint', size: 'md', go: 'coming-late' })}${btn('No', { kind: 'tint', size: 'md', go: 'coming-no' })}</div></div></div>
  <div class="sec">${grp([li({ t: 'Directions', val: '12 min', chev: true, lead: tile('primary-fill', 'pin') }), li({ t: 'Who’s coming', val: '5 yes · 1 late', chev: true, lead: tile('switch-on', 'users') })])}</div>`, { tab: 'plans' }));

const toldBody = (head, line, extra) => phone(`
  ${planHead('Friday choma night', 'Tonight · 8pm · Moto Choma Garden', 'still-coming', true)}
  <div class="pad center mt-6"><div class="ck on" style="width:56px;height:56px;margin:0 auto;background:var(--switch-on)">${ic('check', 'lg')}</div><h1 class="t1 mt-3">${head}</h1><p class="sbd t-2">${line}</p></div>
  ${extra || ''}
  <div class="pad mt-4 fn mu center">Only Amani is told. Nothing is sent to the venue from your answer.</div>`, { tab: 'plans', dock: btn('Back to my plans', { kind: 'tint', go: 'plans' }) + btn('Change my answer', { kind: 'plain', go: 'still-coming' }) });
screen('coming-yes', { mode: 'friend', t:'Friend: Amani is told (yes)', row: '3.3', f: 'T35', d: 'A friend said Yes. Amani is told. The friend sees only this.' }, () => toldBody('Amani is told', 'You said you’re still coming.', `<div class="sec">${grp([li({ t: 'Directions', val: '12 min', chev: true, lead: tile('primary-fill', 'pin') })])}</div>`));
screen('coming-late', { mode: 'friend', t:'Friend: Amani is told (late)', row: '3.3', f: 'T35', d: 'A friend said Late. Amani is told, so the group can wait or start.' }, () => toldBody('Amani is told', 'You said you’re coming late. Amani sees it and decides whether to hold the table.'));
screen('coming-no', { mode: 'friend', t:'Friend: Amani is told (no)', row: '3.3', f: 'T35', d: 'A friend said No. Amani is told, and Amani decides whether the table changes. A friend cannot change a booking.' }, () => toldBody('Amani is told', 'You said you can’t come tonight. Amani decides what changes. You can’t change a table from here.'));

/* The organiser's night: the plan card on the day. `resize` is reachable from here only. */
screen('plan-tonight', { t: 'The night: organiser', row: '3.3', f: 'T35, T42, T44', d: 'The organiser’s plan on the day. Answers come in. A drop-out asks once whether to resize the table, if the table is confirmed. Getting home is one tap away.' }, () => phone(`
  ${planHead('Friday choma night', 'Tonight · 8pm · Moto Choma Garden')}
  <div class="pad mt-4"><div class="card"><div class="hl">Who’s coming</div><div class="fn mu mt-1">Answers to “Still coming?”: 4 yes · 1 late · 1 no</div></div></div>
  <div class="pad mt-4">${callout('wn', 'users', '<b>One person can’t come now.</b> 4 are coming, 1 late.')}</div>
  <div class="sec">${grp([
    li({ t: 'Change the table from 6 to 5?', s: 'Only if the table is confirmed. You see the message first.', chev: true, lead: tile('primary-fill', 'users'), go: 'resize' }),
    li({ t: 'Directions', val: '12 min', chev: true, lead: tile('primary-fill', 'pin') }),
    li({ t: 'Getting home', s: 'Rides, share my trip, home safe?', chev: true, lead: tile('switch-on', 'pin'), go: 'getting-home' }),
    li({ t: 'Square up later', s: 'Bill split after the night', chev: true, lead: tile('text-muted', 'wallet'), go: 'square-up-note' })])}</div>`, { tab: 'plans' }));

screen('resize', { t: 'Resize the booking? (organiser)', row: '3.3', f: 'T35', d: 'Organiser only. One person dropped out: resize the table, if the table is confirmed? Nothing is sent without the tap.' }, () => phone(`
  ${planHead('Friday choma night', 'Tonight · 8pm · Moto Choma Garden', 'plan-tonight')}
  <div class="pad mt-4">${callout('wn', 'users', '<b>One person can’t come now.</b> 4 are coming, 1 late.')}</div>
  <div class="pad mt-4"><div class="card"><div class="hl">Change the table from 6 to 5, if the table is confirmed?</div><div class="fn mu mt-1">We show you the message to the venue before anything is sent.</div></div></div>`,
  { dock: btn('Ask to change to 5', { go: 'book-entry-note' }) + btn('Keep 6', { kind: 'plain', go: 'plan-tonight' }) }));

screen('waitlist', { t: 'Most people and the line', row: '3.3', f: 'T36', d: 'The organiser set 8. Two more said Going, so they wait in line and move up if someone drops out.' }, () => phone(`
  ${planHead('Choma Sundays', 'Sun 14 Dec · 2pm · most 8 people', 'plans')}
  <div class="pad mt-4"><div class="bar ok"><i style="width:100%"></i></div><div class="fn mu mt-2">8 of 8 going · 2 waiting</div></div>
  <div class="sec">${grp(PEOPLE.slice(0, 8).map(n => li({ t: n, lead: av(n), right: `<span class="ok">${ic('check', 'sm')}</span>` })), 'Going · 8')}</div>
  <div class="sec">${grp([li({ t: 'Faith C', s: 'First in line', lead: av('Faith C'), val: '1' }), li({ t: 'Tom G', s: 'Second in line', lead: av('Tom G'), val: '2' })], 'Waiting in line · 2', 'If someone can’t go, the first in line moves up and is told.')}</div>`, { dock: btn('Raise the limit to 10', { kind: 'tint', go: 'plan-12' }) }));

screen('plan-solo', { t: 'Group of 1', row: '3.3', f: 'F12, F13', d: 'Just the organiser: Simply decide works alone; inviting is optional.' }, () => phone(`
  ${planHead('Thursday after work', 'Thu 11 Dec · 6pm · just you', 'plans', true)}
  <div class="pad mt-4"><div class="card row" style="gap:12px">${av('Amani K', 'me lg')}<span class="grow sbd">Just you so far. Pick a spot for yourself, or invite people any time.</span></div></div>
  <div class="pad mt-4 col" style="gap:12px">${optCard(P.sauti, 0, { sel: true, go: 'plan-solo', why: '<b>Opens 6pm</b> · Westlands · you like live music' })}${optCard(P.stage, 1, { go: 'plan-solo' })}</div>`,
  { dock: btn('Go to Sauti Lounge', { go: 'decided-solo' }) + btn('Invite people', { kind: 'plain', go: 'add-people-solo' }) }));

const plan12Body = after => phone(`
  ${planHead('Choma Sundays', 'Sun 14 Dec · 2pm · 12 people', after ? 'plan-12' : 'plans', true)}
  <div class="pad mt-4"><div class="card"><div class="row"><span class="hl grow">Join and pitch until Sat 8pm</span><span class="fn mu">8 of 12</span></div><div class="bar mt-2"><i style="width:66%"></i></div><div class="row mt-3">${avs(PEOPLE.slice(0, 6), 2)}<span class="grow"></span>${btn('Nudge 4', { kind: 'tint', size: 'sm', go: after ? 'plan-12-after' : 'plan-12' })}</div></div></div>
  <div class="pad mt-3 fn t-2">With 12 people, each person pitches 1 place. Same places are merged.</div>
  <div class="sec">${grp([li({ t: 'Moto Choma Garden', s: 'Pitched by 3 · Amani, Tom, Faith', lead: planThumb('nyama-choma'), right: `<span class="match flat">88%</span>` }), li({ t: 'Leaf Garden', s: after ? 'Pitched by 3 · you and 2 others' : 'Pitched by 2', lead: planThumb('garden'), right: `<span class="match flat">81%</span>` }), li({ t: 'Mlima Rooftop', s: 'Pitched by Zawadi', lead: planThumb('rooftop'), right: `<span class="match flat">90%</span>` }), li({ t: '+ 2 more places', chev: true, go: 'vote-preview-12' })], 'Places in play · 5', after ? 'You have 0 of 1 pitch left. You’ve used it. Going-out places only.' : 'You have 1 of 1 pitch left. Going-out places only.')}</div>`,
  { dock: after ? btn('Preview the vote', { go: 'vote-preview-12' }) + `<div class="note">Voting opens after pitching closes, Sat 8pm.</div>` : btn('Pitch your one spot', { go: 'pitch-search-12' }) });
screen('plan-12', { t: 'Group of 12', row: '3.3', f: 'F13, F18, F20, T34', d: 'Twelve people: 1 pitch each, pitches grouped, a progress bar for joining, Nudge 4. 1 of 1 pitch left.' }, () => plan12Body(false));
screen('plan-12-after', { t: 'Group of 12: after pitching', row: '3.3', f: 'F13, F18', d: 'After pitching Leaf Garden: it was pitched by 2, so it merges into one place, now pitched by 3. 0 of 1 pitch left.' }, () => plan12Body(true));

screen('vote-offline', { t: 'Vote while offline', row: '3.3', f: 'F18', d: 'Offline: the vote is not sent and says so. Nothing is sent later without you.' }, () => phone(`
  ${navBar('Vote', { back: 'vote-open' })}
  <div class="banner">${ic('wifiOff', 'sm')}<span class="grow"><b>You’re offline.</b> Your vote isn’t sent. Try again when you’re back.</span></div>
  <div class="pad mt-4 col" style="gap:12px">${PIT.slice(0, 2).map(x => `<div class="card row" style="gap:12px">${planThumb(x.p.art)}<span class="grow hl">${x.p.n}</span>${tag('Not sent', 'wn')}</div>`).join('')}</div>`, { dock: btn('Try again', { kind: 'tint', icon: 'refresh', go: 'vote-list' }) }));

/* Guest join: a friend without the app, in the phone's browser */
const browser = body => `<div style="padding-top:2px"><div class="url">${ic('lock', 'sm')}plansy.app/p/friday-choma</div></div>${body}`;
/* F11: a guest votes, pitches and asks Tilly without an account. This row is the entry point only; Tilly's answers are row 3.5. */
/* `from` names the screen the person came from, so Tilly's sheet, its dim and its note go back to that screen and not to the invite (pr3a-r2 finding 6). */
const guestTilly = (from = '') => `<div class="pad mt-4"><x-a class="card row" data-go="guest-tilly${from ? '-' + from : ''}" style="gap:12px">${ic('sparkle')}<span class="grow sbd"><b>Ask Tilly</b><br><span class="fn mu">Ideas for tonight. No account needed.</span></span>${ic('chevR', 'sm')}</x-a></div>`;
screen('guest-join', { mode: 'guest', t:'Guest: open the link', row: '3.3', f: 'F20, F4', d: 'A friend without the app opens the link: what, when, who; Going, Maybe or Can’t go. No account, no code.' }, () => phone(browser(`
  <div class="pad mt-3"><div class="art" style="height:170px">${artImg('nyama-choma')}<div class="scrim"></div><div class="ov"><div class="fn">Amani invited you</div><div class="t3" style="color:#FFFFFF">Friday choma night</div><div class="fn">Fri 12 Dec · 8pm · 6 people</div></div></div></div>
  <div class="pad mt-4 row">${avs(PEOPLE.slice(0, 4), 1)}<span class="fn t-2">4 going · pitching closes 6pm</span></div>
  ${orgNote()}
  <div class="pad mt-4"><label class="flabel">Your name (so friends know it’s you)</label><div class="field"><span class="ph-t">First name</span></div></div>
  <div class="pad mt-4">${seg([['Going', 'guest-pitch'], ['Maybe', 'guest-pitch'], ['Can’t go', 'guest-done']], 0)}</div>
  ${guestTilly()}`), { white: true, dock: btn('Join and pitch', { go: 'guest-pitch' }) + '<div class="note">No app or account needed.</div>' }));

screen('guest-pitch', { mode: 'guest', t:'Guest: pitch a spot', row: '3.3', f: 'F13, F20', d: 'The guest can pitch one or two places from a short list, or skip.' }, () => phone(browser(`
  <div class="pad mt-3"><h1 class="t2">Pitch a spot?</h1><div class="sbd t-2">2 pitches each for 6 people: you have 2 left. Or skip: we’ll send you the vote at 6pm.</div></div>
  <div class="mt-4">${grp([P.mlima, P.stage, P.kona].map((p, i) => li({ t: p.n, s: i === 0 ? 'Already pitched by Zawadi' : `${p.k} · ${p.a} · ${p.price}`, lead: planThumb(p.art), right: i === 0 ? '' : ck(i === 2) })))}</div>${guestTilly()}`), { white: true, dock: btn('Pitch Kona Late', { go: 'guest-pitched' }) + btn('Skip', { kind: 'plain', go: 'guest-pitched' }) }));

screen('guest-vote', { mode: 'guest', t:'Guest: vote', row: '3.3', f: 'F18, F20', d: 'Voting is open: Yes, Maybe or No on each place, in the browser.' }, () => phone(browser(`
  <div class="pad mt-3 row"><h1 class="t2 grow">Vote by 7pm</h1><span class="fn mu">5 of 6 voted</span></div>
  <div class="pad mt-1 fn t-2">You pitched 1 of 2: Kona Late is in the list.</div>
  <div class="pad mt-3 col" style="gap:12px">${PIT.concat([{ p: P.kona, by: 'you' }]).map((x, i) => `<div class="card"><div class="row" style="gap:12px">${planThumb(x.p.art)}<span class="grow"><span class="hl">${x.p.n}</span><br><span class="fn mu">${x.p.a} · ${x.p.price}${x.by === 'you' ? ' · Pitched by you' : ''}</span></span></div><div class="mt-3">${seg([['No', 'guest-vote'], ['Maybe', 'guest-vote'], ['Yes', 'guest-vote']], i === 0 ? 2 : -1)}</div></div>`).join('')}</div>${guestTilly('vote')}`), { white: true, dock: btn('Send my votes', { go: 'guest-done' }) }));

screen('guest-done', { mode: 'guest', t:'Guest: done', row: '3.3', f: 'F4, F20', d: 'Done. The result comes by WhatsApp link. The app and an account are offered, not needed.' }, () => phone(browser(`
  <div class="pad center mt-8"><div class="ck on" style="width:56px;height:56px;margin:0 auto;background:var(--switch-on)">${ic('check', 'lg')}</div><h1 class="dsp mt-4">You’re in.</h1><p class="sbd t-2">We’ll show the winner here at 7pm. Amani shares it in your WhatsApp group.</p></div>
  <div class="pad mt-6"><div class="card row" style="gap:12px">${ic('phone', 'lg')}<span class="grow sbd">Get the app to see plans, save places and get reminders. Optional.</span></div></div>${guestTilly('done')}`), { white: true, dock: btn('Get Plansy', { kind: 'tint', go: 'welcome' }) + btn('See the plan', { kind: 'plain', go: 'guest-voted-plan' }) }));
