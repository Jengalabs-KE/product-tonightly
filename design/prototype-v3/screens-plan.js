/* Row 3.3: the plan page. Time slots by kind of night, the big time picker, people and groups, Not tonight,
   Pitch a spot (going-out places only), list or swipe, Join and pitch, Simply decide with the second best, guests.
   (F12, F13, F16, F18, F20, T34 to T38). Decision rules (3.4) and Tilly booking (3.5) are entry points only. */
const planThumb = a => `<span class="art" style="width:44px;height:44px;border-radius:10px;flex:none">${artImg(a)}</span>`;
const PIT = [
  { p: P.moto, by: 'Amani', y: 4, m: 1, n: 0 },
  { p: P.mlima, by: 'Zawadi', y: 3, m: 1, n: 1 },
  { p: P.sauti, by: 'Kip', y: 1, m: 2, n: 2 },
];
const voteBar = (y, m, n) => `<div class="vote-bar"><i class="y" style="flex:${y}"></i><i class="m" style="flex:${m}"></i><i class="n" style="flex:${n || .001}"></i></div>`;
const planHead = (title, sub, back = 'plans') => `${navBar('', { back, right: gb('share') + gb('dots') })}<div class="pad"><h1 class="t1">${title}</h1><div class="sbd t-2 mt-1">${sub}</div></div>`;
const orgNote = () => `<div class="pad mt-4"><div class="note-pin"><span class="fn-em">${ic('edit', 'sm')} Note from Amani</span><br>Budget around 1,500 each. Baraka can’t do late, so we start at 8.</div></div>`;

screen('plans', { t: 'Plans', row: '3.3', f: 'F12, F16', d: 'Your plans, newest first, then your saved groups. “+” starts a plan.' }, () => phone(`
  ${largeTitle('Plans', gb('plus', { go: 'new-plan' }))}
  <div class="pad col" style="gap:12px">
    <x-a class="card" data-go="plan-join"><div class="row" style="gap:12px">${planThumb('nyama-choma')}<span class="grow"><span class="hl">Friday choma night</span><br><span class="fn mu">Fri 12 Dec · 8pm · Join and pitch</span></span>${tag('Pitching', 'pri')}</div><div class="row mt-3">${avs(PEOPLE.slice(0, 5), 1)}<span class="grow fn t-2" style="text-align:right">Closes 6pm · 5 of 6 joined</span></div></x-a>
    <x-a class="card" data-go="simply-sent"><div class="row" style="gap:12px">${planThumb('garden')}<span class="grow"><span class="hl">Date night</span><br><span class="fn mu">Sat 13 Dec · Simply decide · Leaf Garden</span></span>${tag('Waiting', '')}</div></x-a>
    <x-a class="card" data-go="decided"><div class="row" style="gap:12px">${planThumb('brunch')}<span class="grow"><span class="hl">Saturday brunch</span><br><span class="fn mu">Sat 13 Dec · Chai na Chapo · 4 going</span></span>${tag('It’s on', 'ok')}</div></x-a>
  </div>
  <div class="sec">${sh('Your groups', { see: 'groups' })}${grp([
    li({ t: 'Uni crew', s: 'Amani, Zawadi, Kip, Njeri, Baraka, Otieno', lead: avs(['Zawadi N', 'Kip R']), chev: true, go: 'new-plan' }),
    li({ t: 'Work Fridays', s: '4 people · last out 29 Nov', lead: avs(['Musa H', 'Lulu B']), chev: true, go: 'new-plan' }),
    li({ t: 'Choma Sundays', s: '12 people', lead: avs(['Tom G', 'Faith C']), chev: true, go: 'plan-12' })])}</div>
  <div class="pad mt-4 fn"><x-a class="pt" data-go="plans-empty">What a new person sees</x-a></div>`, { tab: 'plans' }));

screen('plans-empty', { t: 'Plans, empty', row: '3.3', f: 'F12', d: 'No plans yet: one clear start, and a plan for one is fine.' }, () => phone(`
  ${largeTitle('Plans', gb('plus', { go: 'new-plan' }))}
  ${empty('empty-plans', 'Nothing planned. Yet.', 'Start a plan, add friends, and decide together. Or just pick a place for yourself.', btn('Start a plan', { go: 'new-plan' }))}`, { tab: 'plans' }));

screen('groups', { t: 'Groups', row: '3.3', f: 'F16', d: 'Saved, named groups; groups from past plans; suggested groups. Contacts only after consent.' }, () => phone(`
  ${navBar('Groups', { back: 'plans', right: btn('New', { kind: 'plain', size: 'sm', go: 'add-people' }) })}
  ${grp([li({ t: 'Uni crew', s: '6 people', chev: true, go: 'new-plan' }), li({ t: 'Work Fridays', s: '4 people', chev: true, go: 'new-plan' }), li({ t: 'Choma Sundays', s: '12 people', chev: true, go: 'plan-12' })], 'Saved')}
  <div class="sec">${grp([li({ t: 'Zawadi, Kip and Njeri', s: 'You planned 3 nights with them this month', lead: avs(['Zawadi N', 'Kip R', 'Njeri W']), right: btn('Save', { kind: 'tint', size: 'sm', go: 'groups' }) })], 'Suggested')}</div>
  <div class="sec">${grp([li({ t: 'Same people as “Choma night, 29 Nov”', s: '5 people', chev: true, go: 'new-plan' })], 'From past plans')}</div>`));

const kinds = [['Brunch', '10am–1pm'], ['After work', '5–8pm'], ['Dinner', '7–10pm'], ['Late night', '10pm–late'], ['Day out', 'Pick hours'], ['Party', 'Pick hours']];
const newPlanBody = vote => `
  ${navBar('New plan', { back: 'plans', close: true })}
  <div class="pad"><div class="field"><span class="grow hl">Friday choma night</span>${ic('edit', 'sm')}</div></div>
  <div class="pad mt-6"><div class="fn-em mb-2">What kind of night?</div><div class="slots mt-2">${kinds.map(([k, t], i) => `<x-a class="slot ${i === 2 ? 'on' : ''}" data-go="new-plan"><b>${k}</b><span>${t}</span></x-a>`).join('')}</div></div>
  <div class="mt-4">${chips(['Tonight', 'Tomorrow', 'Fri 12', 'Sat 13', 'Pick a day'].map((d, i) => chip(d, { on: i === 2, icon: i === 4 ? 'cal' : '' })))}</div>
  <div class="mt-4">${grp([li({ t: 'Time', val: '<b class="pt" style="font-weight:600">8:00 pm</b>', chev: true, go: 'time-picker' }), li({ t: 'Who', val: 'Uni crew · 6', chev: true, go: 'add-people' })])}</div>
  <div class="pad mt-6"><div class="fn-em">How do we decide?</div></div>
  <div class="pad mt-2 col" style="gap:8px">
    <x-a class="tile ${vote ? '' : 'on'} row" data-go="new-plan" style="gap:12px">${rad(!vote)}<span class="grow"><b class="hl">Simply decide</b><br><span class="fn mu">Plansy suggests strong options; you pick. If someone says no, the second best comes up.</span></span></x-a>
    <x-a class="tile ${vote ? 'on' : ''} row" data-go="new-plan-vote" style="gap:12px">${rad(vote)}<span class="grow"><b class="hl">Join and pitch, then vote</b><br><span class="fn mu">Everyone joins and pitches by a time you set, then votes. Decides when all have voted or time is up.</span></span></x-a>
  </div>
  ${vote ? `<div class="mt-4">${grp([li({ t: 'Pitching closes', val: 'Fri 6:00 pm', chev: true, go: 'time-picker' }), li({ t: 'Voting closes', val: 'Fri 7:00 pm', chev: true, go: 'time-picker' }), li({ t: 'Pitches each', val: '1 to 3 · 2 for 6 people', chev: true }), li({ t: 'Most people', val: '8', chev: true, go: 'waitlist' }), li({ t: 'Note from you', s: 'Pinned at the top of the plan', chev: true })], '', 'Places in play are going-out places only.')}</div>` : ''}`;
screen('new-plan', { t: 'New plan: Simply decide', row: '3.3', f: 'F12, F13', d: 'Time slots by kind of night, day chips, a big time, who, and the one choice that matters: Simply decide or Join and pitch.' }, () => phone(newPlanBody(false), { white: true, dock: btn('Show me strong options', { go: 'simply-decide' }) }));
screen('new-plan-vote', { t: 'New plan: Join and pitch', row: '3.3', f: 'F12, F13, F20, T36, T37', d: 'Join and pitch chosen: the organiser sets when pitching and voting close, pitches each (1 to 3 by group size), the most people, and a pinned note.' }, () => phone(newPlanBody(true), { white: true, scroll: 330, title: 'New plan', dock: btn('Send invites', { go: 'plan-join' }) }));

screen('time-picker', { t: 'Big time picker', row: '3.3', f: 'F12', d: 'A big wheel with quick picks for the chosen kind of night.' }, () => phone(newPlanBody(false), {
  white: true, over: sheet(`<div class="pad row"><span class="t2 grow">Time</span>${btn('Done', { kind: 'plain', size: 'sm', go: 'new-plan' })}</div>
  <div class="mt-3">${chips(['7:00', '7:30', '8:00', '8:30', '9:00'].map((t, i) => chip(t + ' pm', { on: i === 2 })))}</div>
  <div class="wheel mt-2"><div class="hi"></div><div class="cl"><span>6</span><span class="n">7</span><span class="on">8</span><span class="n">9</span><span>10</span></div><div class="cl"><span>30</span><span class="n">45</span><span class="on">00</span><span class="n">15</span><span>30</span></div><div class="cl"><span></span><span class="n">am</span><span class="on">pm</span><span></span><span></span></div></div>
  <div class="pad fn mu center">Dinner slot: 7pm to 10pm</div>`, { back: 'new-plan' })
}));

screen('add-people', { t: 'Add people', row: '3.3', f: 'F16, T36', d: 'Recents, saved groups, a past plan’s group, suggested groups; contacts only after consent; a cap on how many.' }, () => phone(`
  ${navBar('Who’s coming?', { back: 'new-plan', right: btn('Done', { kind: 'plain', size: 'sm', go: 'new-plan' }) })}
  <div class="pad"><div class="search">${ic('search', 'sm')}Name or number</div></div>
  <div class="mt-3">${chips(['Zawadi', 'Kip', 'Njeri', 'Baraka', 'Otieno'].map(n => chip(n, { on: true, sm: true })))}</div>
  <div class="sec">${grp([li({ t: 'Uni crew', s: '6 people · all added', lead: avs(['Zawadi N', 'Kip R']), tick: true }), li({ t: 'Work Fridays', s: '4 people', lead: avs(['Musa H', 'Lulu B']) })], 'Your groups')}</div>
  <div class="sec">${grp([li({ t: 'Same as “Choma night, 29 Nov”', s: '5 people', lead: avs(['Achieng A', 'Tom G']) }), li({ t: 'Zawadi, Kip and Njeri', s: 'Suggested: you often go out together', lead: avs(['Njeri W']) })], 'Reuse or suggested')}</div>
  <div class="sec">${grp([li({ t: 'Achieng A', lead: av('Achieng A'), right: ck(false) }), li({ t: 'Musa H', lead: av('Musa H'), right: ck(false) })], 'Recent')}</div>
  <div class="sec">${grp([li({ t: 'Find friends from contacts', s: 'Asks first. Numbers are matched, names never leave your phone.', lead: tile('primary-fill', 'phone'), chev: true, go: 'contacts-consent' }), li({ t: 'Share a link instead', s: 'Works on WhatsApp; no app needed', lead: tile('switch-on', 'link'), chev: true, go: 'guest-join' })])}</div>
  <div class="sec">${grp([li({ t: 'Most people', val: '8', chev: true, go: 'waitlist' }), li({ t: 'Save as a group', s: 'Uni crew is already saved', sw: true })])}</div>`, { white: false }));

screen('contacts-consent', { t: 'Contacts consent', row: '3.3', f: 'F16, Kenya DPA', d: 'Contacts only with a clear yes. What we do, what we don’t, and how to turn it off.' }, () => phone(`
  ${navBar('', { back: 'add-people', close: true })}
  <div class="pad center"><div class="icon-tile" style="background:var(--primary-fill);width:64px;height:64px;border-radius:16px;margin:16px auto 0">${ic('users', 'lg')}</div><h1 class="t1 mt-4">Find friends on Plansy?</h1></div>
  <div class="pad mt-6 col" style="gap:14px">${[['phone', 'We check which numbers in your phone are on Plansy.'], ['lock', 'Names and other details never leave your phone.'], ['ban', 'We never message your contacts.'], ['refresh', 'Turn it off any time in Me, Privacy. We then delete the matches.']].map(([i, t]) => `<div class="row sbd" style="gap:12px;align-items:flex-start">${ic(i)}<span>${t}</span></div>`).join('')}</div>`,
  { dock: btn('Allow contacts', { go: 'add-people' }) + btn('Not now', { kind: 'plain', go: 'add-people' }) + '<div class="note">Kenya Data Protection Act 2019: your consent, your choice.</div>' }));

/* Simply decide */
const optCard = (p, i, o = {}) => `<x-a class="card ${o.sel ? 'tile on' : ''}" data-go="${o.go || 'simply-decide'}" style="display:block;padding:0;overflow:hidden"><div class="art" style="height:120px;border-radius:0">${artImg(p.art)}<span class="tl">${tag(i === 0 ? 'Best fit' : i === 1 ? 'Second best' : 'Also good', 'glass')}</span><span class="tr"><span class="match">${p.m}%</span></span></div><div style="padding:12px 14px" class="row"><span class="grow"><span class="hl">${p.n}</span><br><span class="fn mu">${p.k} · ${p.a} · ${p.price}</span><div class="reason">${o.why || p.why}</div></span>${rad(!!o.sel)}</div></x-a>`;
screen('simply-decide', { t: 'Simply decide: strong options', row: '3.3', f: 'F13, T23, T38', d: 'Plansy suggests three strong options that fit everyone’s food needs, spend and travel. The organiser picks one. “Why these” is the entry to the rules (row 3.4).' }, () => phone(`
  ${navBar('Pick one', { back: 'new-plan' })}
  <div class="pad"><h1 class="t2">Strong options for 6, Friday 8pm</h1><x-a class="fn pt row mt-1" data-go="why-won" style="gap:4px">${ic('info', 'sm')}Why these</x-a></div>
  <div class="pad mt-2 fn t-2">Fits all 6: under KES 2,000 each · Kilimani or Westlands · has a halal option</div>
  <div class="pad mt-4 col" style="gap:12px">${optCard(P.moto, 0, { sel: true, why: '<b>Fits everyone</b> · Amani and Kip love choma' })}${optCard(P.mlima, 1, { why: '<b>Fits everyone</b> · 3 of you saved it' })}${optCard(P.stage, 2, { why: '<b>Cheapest</b> · rising this week' })}</div>
  <div class="pad mt-3 fn"><x-a class="pt" data-go="pitch-search">Search for another place</x-a></div>`, { dock: btn('Send Moto Choma Garden', { go: 'simply-sent' }) }));

screen('simply-sent', { t: 'Simply decide: one said no', row: '3.3', f: 'F13, T34, T35', d: 'Answers come in. Baraka says no (too far), so the second best is ready. Nudge the one who hasn’t answered.' }, () => phone(`
  ${planHead('Friday choma night', 'Fri 12 Dec · 8pm · Simply decide')}
  <div class="pad mt-4"><x-a class="card row" data-go="place" style="gap:12px">${planThumb('nyama-choma')}<span class="grow"><span class="hl">Moto Choma Garden</span><br><span class="fn mu">Your pick · Kilimani</span></span>${tag('4 in', 'ok')}</x-a></div>
  <div class="sec">${grp([
    li({ t: 'Zawadi, Kip, Njeri, Otieno', s: 'In', lead: avs(['Zawadi N', 'Kip R']), right: `<span class="ok">${ic('check')}</span>` }),
    li({ t: 'Baraka', s: '“Too far for me tonight, can we stay in Westlands?”', lead: av('Baraka T'), right: tag('No', 'er') }),
    li({ t: 'Achieng', s: 'Hasn’t answered', lead: av('Achieng A'), right: btn('Nudge', { kind: 'tint', size: 'sm', go: 'simply-sent' }) })], 'Answers')}</div>
  <div class="pad mt-4">${callout('pri', 'refresh', '<b>The second best is ready.</b> Mlima Rooftop is in Westlands and fits everyone, Baraka too.')}</div>`, { dock: btn('See the second best', { go: 'second-best' }) + btn('Keep Moto Choma Garden', { kind: 'plain', go: 'decided' }) }));

screen('second-best', { t: 'Second best', row: '3.3', f: 'F13', d: 'The second best, and why it now fits. One tap offers it to the group; the first choice is kept if you prefer.' }, () => phone(`
  ${navBar('Second best', { back: 'simply-sent' })}
  <div class="pad"><h1 class="t2">Offer Mlima Rooftop instead?</h1><div class="sbd t-2 mt-1">It fits Baraka’s “Westlands only” and everyone’s budget. The 4 who said yes are asked again with one tap.</div></div>
  <div class="pad mt-4">${optCard(P.mlima, 1, { sel: true, go: 'second-best', why: '<b>Fits all 6 now</b> · Westlands · tables for 6 at 8pm' })}</div>
  <div class="pad mt-4">${callout('', 'info', 'If someone says no again, the next best comes up. You can always pick yourself.')}</div>`, { dock: btn('Offer Mlima Rooftop', { go: 'decided' }) + btn('Pick myself', { kind: 'plain', go: 'pitch-search' }) }));

screen('why-won', { t: 'Why these (entry to 3.4)', row: '3.3', f: 'F21 entry only', d: 'Entry point only. The decision rules and their simulation are row 3.4, another session.' }, () => phone(`
  ${navBar('Why these', { back: 'simply-decide' })}
  <div class="pad"><div class="col" style="gap:10px">${[['leaf', 'Food needs: 1 halal, 1 no pork. All three have both.'], ['wallet', 'Spend: everyone said under KES 2,000.'], ['pin', 'Travel: Baraka can’t go past Westlands, others are fine.'], ['heart', 'Taste: four of you like grills, three saved Mlima.']].map(([i, t]) => `<div class="card row sbd" style="gap:12px">${ic(i)}<span>${t}</span></div>`).join('')}</div>
  <div class="callout mt-4">${ic('info', 'sm')}<span>Entry point only. How the winner and the runner-up are chosen is designed in row 3.4.</span></div></div>`, { dock: btn('Back to options', { kind: 'tint', go: 'simply-decide' }) }));

/* Join and pitch, then vote */
const pitchRows = () => PIT.map(x => li({ t: x.p.n, s: `Pitched by ${x.by} · ${x.p.a} · ${x.p.price}`, lead: planThumb(x.p.art), right: `<span class="match flat">${x.p.m}%</span>`, go: 'place' })).join('');
screen('plan-join', { t: 'Plan: Join and pitch', row: '3.3', f: 'F20, F13, T34, T37', d: 'The Join and pitch step: a clock to the organiser’s time, the pinned note, who has joined, Nudge, places pitched so far, Pitch a spot. The vote opens at 6pm.' }, () => phone(`
  ${planHead('Friday choma night', 'Fri 12 Dec · 8pm · Uni crew')}
  <div class="pad mt-4"><div class="card row" style="gap:14px"><span class="ring" style="--p:62%"><span>1h 20</span></span><span class="grow"><span class="hl">Join and pitch</span><br><span class="fn mu">Until 6:00pm. Then everyone votes until 7pm. It decides when all have voted or time is up.</span></span></div></div>
  ${orgNote()}
  <div class="sec">${grp([
    li({ t: '4 going · 1 maybe', s: 'Amani, Zawadi, Kip, Otieno · Njeri maybe', lead: avs(['Amani K', 'Zawadi N', 'Kip R']) }),
    li({ t: '1 can’t go', s: 'Achieng left a note for Amani', lead: av('Achieng A') }),
    li({ t: 'Baraka hasn’t joined', lead: av('Baraka T'), right: btn('Nudge 1', { kind: 'tint', size: 'sm', go: 'plan-join' }) })], 'People · 6')}</div>
  <div class="sec">${grp([pitchRows()], 'Places pitched · 3', 'You have 2 of 2 pitches left. Going-out places only.')}</div>`,
  { dock: btn('Pitch a spot', { icon: 'plus', go: 'pitch-search' }) + `<div class="note"><x-a data-go="vote-list" class="pt">Preview the vote</x-a></div>` }));

screen('join', { t: 'Invite: join and answer', row: '3.3', f: 'F20, T35, T38', d: 'An invitee: Going, Maybe or Can’t go; then three quick taps (food needs, most I’ll spend, can’t travel to), then pitch.' }, () => phone(`
  ${navBar('', { back: 'activity', close: true })}
  <div class="pad"><div class="art" style="height:150px">${artImg('nyama-choma')}<div class="scrim"></div><div class="ov"><div class="fn">Amani invited you</div><div class="t3" style="color:#FFFFFF">Friday choma night</div><div class="fn">Fri 12 Dec · 8pm · 6 people</div></div></div></div>
  <div class="pad mt-4">${seg([['Going', 'join'], ['Maybe', 'join'], ['Can’t go', 'join-cant']], 0)}</div>
  ${orgNote()}
  <div class="pad mt-6"><div class="fn-em">Three quick taps (only Plansy uses these, to filter)</div></div>
  <div class="mt-2">${grp([li({ t: 'Food needs', val: 'Halal', chev: true, go: 'taste-needs' }), li({ t: 'Most I’ll spend', val: 'KES 2,000', chev: true, go: 'taste-needs' }), li({ t: 'Can’t travel to', val: 'Karen', chev: true, go: 'taste-needs' })], '', 'Others see the filters, not who set them.')}</div>`,
  { dock: btn('Join and pitch a spot', { go: 'pitch-search' }) }));

screen('join-cant', { t: 'Can’t go: Not tonight', row: '3.3', f: 'F12, T35', d: '“Not tonight” is free text, seen only by the organiser. Can’t go is always one tap away.' }, () => phone(`
  ${navBar('', { back: 'join', close: true })}
  <div class="pad"><div class="hl">Friday choma night</div><div class="fn mu">Fri 12 Dec · 8pm</div></div>
  <div class="pad mt-4">${seg([['Going', 'join'], ['Maybe', 'join'], ['Can’t go', 'join-cant']], 2)}</div>
  <div class="pad mt-6"><label class="flabel">Not tonight (optional)</label><div class="field multi focus"><span>Work dinner on Friday. Next week works!<span class="caret"></span></span></div><div class="fn mu mt-2">${ic('lock', 'sm')} Only Amani sees this.</div></div>
  <div class="pad mt-4">${grp([li({ t: 'Ask me next time this group plans', sw: true })])}</div>`, { white: true, dock: btn('Send to Amani', { go: 'plans' }) }));

screen('pitch-search', { t: 'Pitch a spot', row: '3.3', f: 'F12, F13, T23', d: 'Search with cards to pitch from; suggestions that fit this group first; going-out places only; how many pitches you have left.' }, () => phone(`
  ${navBar('Pitch a spot', { back: 'plan-join', right: `<span class="fn-em mu" style="padding-right:8px">2 left</span>` })}
  <div class="pad"><div class="search">${ic('search', 'sm')}Search going-out places</div></div>
  <div class="mt-3">${chips([chip('Fits the group', { on: true }), chip('Saved by you'), chip('Near Westlands'), chip('Under KES 2,000')])}</div>
  <div class="pad mt-4 col" style="gap:12px">${[P.mlima, P.stage, P.kona].map((p, i) => `<div class="card" style="padding:0;overflow:hidden"><div class="row" style="padding:12px;gap:12px;align-items:flex-start">${`<span class="art" style="width:84px;height:84px;border-radius:12px;flex:none">${artImg(p.art)}</span>`}<span class="grow"><span class="hl">${p.n}</span><br><span class="fn mu">${p.k} · ${p.a} · ${p.price}</span><div class="reason">${p.why}</div></span><span class="match flat">${p.m}%</span></div><div class="row" style="padding:0 12px 12px">${i === 0 ? tag('Already pitched by Zawadi', '') : btn('Pitch', { kind: 'tint', size: 'sm', icon: 'plus', go: 'plan-join' })}<span class="grow"></span><x-a class="fn pt" data-go="place">Details</x-a></div></div>`).join('')}</div>`, { tab: false }));

const swipeCard = (p, back) => `<div class="swc ${back ? 'back' : ''}"><div class="art">${artImg(p.art)}<span class="tl">${tag('Pitched by Amani', 'glass')}</span><span class="tr"><span class="match">${p.m}%</span></span></div>
  <div style="padding:14px 16px"><div class="t3">${p.n}</div><div class="fn mu">${p.k} · ${p.a} · ${p.price} · ${p.km}</div><div class="reason">${p.why}</div>
  <div class="card mt-3" style="padding:10px 12px;background:var(--surface-2)"><span class="fn">“Huge platters, fast service, loud music after 10.” <span class="mu">· Take by Kip</span></span></div>
  <div class="row mt-2 fn mu" style="gap:6px">${ic('link', 'sm')}2 posts linked · news and guides · <span class="pt">See</span></div></div></div>`;
screen('vote-swipe', { t: 'Vote: swipe', row: '3.3', f: 'F18, T23', d: 'Full-screen cards with art or photo, a Take and linked posts. Right for yes, left for no, up for maybe. Matches show as they form.' }, () => phone(`
  <div class="nb" style="margin-top:0">${gb('x', { go: 'plan-join' })}<span class="ttl">2 of 3 · closes 7pm</span><span class="sp"></span>${gb('list', { go: 'vote-list' })}</div>
  <div class="pad">${seg([['List', 'vote-list'], ['Swipe', 'vote-swipe']], 1)}</div>
  ${swipeCard(P.mlima, true)}${swipeCard(P.moto)}
  <div style="position:absolute;bottom:52px;left:0;right:0;display:flex;justify-content:center;align-items:center;gap:22px"><x-a class="swbtn no" data-go="vote-list">${ic('x', 'lg')}</x-a><x-a class="swbtn maybe" data-go="vote-list">${ic('updown')}</x-a><x-a class="swbtn yes" data-go="match">${ic('heart', 'lg')}</x-a></div>`));

screen('match', { t: 'A match forms', row: '3.3', f: 'F18', d: 'Everyone who has voted said yes: the match shows at once. The plan still waits for all votes or the time.' }, () => phone(`
  <div class="nb">${gb('x', { go: 'plan-join' })}<span class="ttl">3 of 3 · closes 7pm</span><span class="sp"></span></div>
  ${swipeCard(P.mlima)}
  <div class="dim"></div><div style="position:absolute;left:24px;right:24px;top:220px;z-index:60" class="card center"><div class="avs" style="justify-content:center">${PEOPLE.slice(0, 4).map(n => av(n, 'lg')).join('')}</div><h2 class="dsp mt-4" style="font-size:30px">It’s a match</h2><p class="sbd t-2">All 4 who voted said yes to <b>Moto Choma Garden</b>. Waiting for 2 more, or 7pm.</p>${btn('Keep voting', { go: 'vote-list' })}</div>`));

screen('vote-list', { t: 'Vote: list', row: '3.3', f: 'F18, F20, T39', d: 'Places in play as a list: your vote on each, live counts, a match badge as it forms, who still has to vote.' }, () => phone(`
  ${navBar('Vote', { back: 'plan-join', right: gb('cards', { go: 'vote-swipe' }) })}
  <div class="pad">${seg([['List', 'vote-list'], ['Swipe', 'vote-swipe']], 0)}</div>
  <div class="pad mt-3 row"><span class="ring" style="--p:40%;width:44px;height:44px"><span style="width:36px;height:36px">36m</span></span><span class="grow fn t-2">4 of 6 voted. Decides when all have voted, or at 7pm.</span>${btn('Nudge 2', { kind: 'tint', size: 'sm', go: 'vote-list' })}</div>
  <div class="pad mt-4 col" style="gap:12px">${PIT.map((x, i) => `<div class="card"><div class="row" style="gap:12px">${planThumb(x.p.art)}<span class="grow"><span class="hl">${x.p.n}</span><br><span class="fn mu">by ${x.by} · ${x.p.m}% match</span></span>${i === 0 ? tag('Match', 'ok', 'heart') : ''}</div>
    <div class="mt-3">${voteBar(x.y, x.m, x.n)}</div><div class="row mt-2"><span class="fn mu grow">${x.y} yes · ${x.m} maybe · ${x.n} no</span>${seg([['No', 'vote-list'], ['Maybe', 'vote-list'], ['Yes', 'match']], i === 0 ? 2 : i === 1 ? 1 : 0).replace('class="seg"', 'class="seg" style="width:180px"')}</div></div>`).join('')}</div>
  <div class="pad mt-4 fn mu">When the last vote is in, the plan moves to <x-a class="pt" data-go="decided">It’s on</x-a>. If time runs out first, it closes with the votes it has (<x-a class="pt" data-go="vote-ended">a tie at 7pm</x-a>). <x-a class="pt" data-go="vote-offline">Offline?</x-a></div>`));

screen('vote-ended', { t: 'Time up with a tie', row: '3.3', f: 'F20, F21 entry', d: 'Voting closed at 7pm with 5 of 6 votes and a tie. The organiser is asked; how ties break is row 3.4.' }, () => phone(`
  ${planHead('Friday choma night', 'Voting closed at 7pm · 5 of 6 voted', 'plan-join')}
  <div class="pad mt-4">${callout('wn', 'timer', '<b>It’s a tie.</b> Moto Choma Garden and Mlima Rooftop both have 3 yes. Amani picks.')}</div>
  <div class="pad mt-4 col" style="gap:12px">${optCard(P.moto, 0, { sel: true, go: 'vote-ended', why: '3 yes · 1 maybe · 1 no' })}${optCard(P.mlima, 1, { go: 'vote-ended', why: '3 yes · 2 no' })}</div>
  <div class="pad mt-3 fn"><x-a class="pt" data-go="why-won">How ties break (row 3.4)</x-a></div>`, { dock: btn('Pick Moto Choma Garden', { go: 'decided' }) }));

screen('decided', { t: 'It’s on', row: '3.3', f: 'F13, F20, F9 entry', d: 'Decided: the winner, the runner-up, why it won (entry to 3.4) and Book with Tilly (entry to 3.5).' }, () => phone(`
  ${navBar('', { back: 'plans', right: gb('share') })}
  <div class="pad center"><div class="ck on" style="width:56px;height:56px;margin:0 auto;background:var(--switch-on)">${ic('check', 'lg')}</div><h1 class="dxl mt-3">It’s on.</h1><p class="sbd t-2">All 6 voted. Moto Choma Garden won with 5 yes.</p></div>
  <div class="pad mt-2"><div class="art" style="height:170px">${artImg('nyama-choma')}<div class="scrim"></div><div class="ov"><div class="t3" style="color:#FFFFFF">Moto Choma Garden</div><div class="fn">Fri 12 Dec · 8pm · 6 people · Kilimani</div></div></div></div>
  <div class="mt-4">${grp([li({ t: 'Why it won', chev: true, go: 'why-won', lead: tile('text-muted', 'info') }), li({ t: 'Runner-up: Mlima Rooftop', s: 'Comes up if this one can’t take you', chev: true, go: 'place', lead: tile('text-muted', 'refresh') }), li({ t: 'Square up later', s: 'Bill split after the night', chev: true, lead: tile('text-muted', 'wallet'), go: 'still-coming' })])}</div>`,
  { dock: btn('Book with Tilly', { icon: 'sparkle', go: 'book-tilly' }) + `<div class="note">Booking is designed in row 3.5; this is the entry point.</div>` }));

screen('still-coming', { t: 'On the night: still coming?', row: '3.3', f: 'T35', d: 'Two hours before: “Still coming?” with Yes, No and Late. One tap.' }, () => phone(`
  ${planHead('Friday choma night', 'Tonight · 8pm · Moto Choma Garden')}
  <div class="pad mt-4"><div class="card"><div class="hl">Still coming tonight?</div><div class="fn mu">Amani is booking for 6.</div><div class="btns mt-3">${btn('Yes', { kind: 'tint', size: 'md', go: 'resize' })}${btn('Late', { kind: 'tint', size: 'md', go: 'resize' })}${btn('No', { kind: 'tint', size: 'md', go: 'resize' })}</div></div></div>
  <div class="sec">${grp([li({ t: 'Directions', val: '12 min', chev: true, lead: tile('primary-fill', 'pin') }), li({ t: 'Who’s coming', val: '5 yes · 1 late', chev: true, lead: tile('switch-on', 'users') })])}</div>`, { tab: 'plans' }));

screen('resize', { t: 'Resize the booking?', row: '3.3', f: 'T35', d: 'The organiser sees one person drop out and is asked once: resize the booking? Nothing is sent without the tap.' }, () => phone(`
  ${planHead('Friday choma night', 'Tonight · 8pm · Moto Choma Garden')}
  <div class="pad mt-4">${callout('wn', 'users', '<b>Baraka can’t come now.</b> 5 are coming, 1 late.')}</div>
  <div class="pad mt-4"><div class="card"><div class="hl">Change the table from 6 to 5?</div><div class="fn mu mt-1">We show you the message to the venue before anything is sent.</div></div></div>`,
  { dock: btn('Ask to change to 5', { go: 'book-tilly' }) + btn('Keep 6', { kind: 'plain', go: 'still-coming' }) }));

screen('waitlist', { t: 'Most people and the line', row: '3.3', f: 'T36', d: 'The organiser set 8. Two more said Going, so they wait in line and move up if someone drops out.' }, () => phone(`
  ${planHead('Choma Sundays', 'Sun 14 Dec · 2pm · most 8 people', 'plans')}
  <div class="pad mt-4"><div class="bar ok"><i style="width:100%"></i></div><div class="fn mu mt-2">8 of 8 going · 2 waiting</div></div>
  <div class="sec">${grp(PEOPLE.slice(0, 8).map(n => li({ t: n, lead: av(n), right: `<span class="ok">${ic('check', 'sm')}</span>` })), 'Going · 8')}</div>
  <div class="sec">${grp([li({ t: 'Faith C', s: 'First in line', lead: av('Faith C'), val: '1' }), li({ t: 'Tom G', s: 'Second in line', lead: av('Tom G'), val: '2' })], 'Waiting in line · 2', 'If someone can’t go, the first in line moves up and is told.')}</div>`, { dock: btn('Raise the limit to 10', { kind: 'tint', go: 'plan-12' }) }));

screen('plan-solo', { t: 'Group of 1', row: '3.3', f: 'F12, F13', d: 'Just the organiser: Simply decide works alone; inviting is optional.' }, () => phone(`
  ${planHead('Thursday after work', 'Thu 11 Dec · 6pm · just you')}
  <div class="pad mt-4"><div class="card row" style="gap:12px">${av('Amani K', 'me lg')}<span class="grow sbd">Just you so far. Pick a spot for yourself, or invite people any time.</span></div></div>
  <div class="pad mt-4 col" style="gap:12px">${optCard(P.sauti, 0, { sel: true, go: 'plan-solo', why: '<b>Opens 6pm</b> · 0.9 km · you like live music' })}${optCard(P.stage, 1, { go: 'plan-solo' })}</div>`,
  { dock: btn('Go to Sauti Lounge', { go: 'decided' }) + btn('Invite people', { kind: 'plain', go: 'add-people' }) }));

screen('plan-12', { t: 'Group of 12', row: '3.3', f: 'F13, F18, F20, T34', d: 'Twelve people: 1 pitch each, pitches grouped, a progress bar for joining, Nudge 4.' }, () => phone(`
  ${planHead('Choma Sundays', 'Sun 14 Dec · 2pm · 12 people')}
  <div class="pad mt-4"><div class="card"><div class="row"><span class="hl grow">Join and pitch until Sat 8pm</span><span class="fn mu">8 of 12</span></div><div class="bar mt-2"><i style="width:66%"></i></div><div class="row mt-3">${avs(PEOPLE.slice(0, 6), 2)}<span class="grow"></span>${btn('Nudge 4', { kind: 'tint', size: 'sm', go: 'plan-12' })}</div></div></div>
  <div class="pad mt-3 fn t-2">With 12 people, each person pitches 1 place. Same places are merged.</div>
  <div class="sec">${grp([li({ t: 'Moto Choma Garden', s: 'Pitched by 3 · Amani, Tom, Faith', lead: planThumb('nyama-choma'), right: `<span class="match flat">88%</span>` }), li({ t: 'Leaf Garden', s: 'Pitched by 2', lead: planThumb('garden'), right: `<span class="match flat">81%</span>` }), li({ t: 'Mlima Rooftop', s: 'Pitched by Zawadi', lead: planThumb('rooftop'), right: `<span class="match flat">90%</span>` }), li({ t: '+ 2 more places', chev: true, go: 'vote-list' })], 'Places in play · 5')}</div>`,
  { dock: btn('Pitch your one spot', { go: 'pitch-search' }) }));

screen('vote-offline', { t: 'Vote while offline', row: '3.3', f: 'F18', d: 'Offline: the vote is not sent and says so. Nothing is sent later without you.' }, () => phone(`
  ${navBar('Vote', { back: 'plan-join' })}
  <div class="banner">${ic('wifiOff', 'sm')}<span class="grow"><b>You’re offline.</b> Your vote isn’t sent. Try again when you’re back.</span></div>
  <div class="pad mt-4 col" style="gap:12px">${PIT.slice(0, 2).map(x => `<div class="card row" style="gap:12px">${planThumb(x.p.art)}<span class="grow hl">${x.p.n}</span>${tag('Not sent', 'wn')}</div>`).join('')}</div>`, { dock: btn('Try again', { kind: 'tint', icon: 'refresh', go: 'vote-list' }) }));

/* Guest join: a friend without the app, in the phone's browser */
const browser = body => `<div style="padding-top:2px"><div class="url">${ic('lock', 'sm')}plansy.app/p/friday-choma</div></div>${body}`;
screen('guest-join', { t: 'Guest: open the link', row: '3.3', f: 'F20, F4', d: 'A friend without the app opens the link: what, when, who; Going, Maybe or Can’t go. No account, no code.' }, () => phone(browser(`
  <div class="pad mt-3"><div class="art" style="height:170px">${artImg('nyama-choma')}<div class="scrim"></div><div class="ov"><div class="fn">Amani invited you</div><div class="t3" style="color:#FFFFFF">Friday choma night</div><div class="fn">Fri 12 Dec · 8pm · 6 people</div></div></div></div>
  <div class="pad mt-4 row">${avs(PEOPLE.slice(0, 4), 1)}<span class="fn t-2">4 going · pitching closes 6pm</span></div>
  ${orgNote()}
  <div class="pad mt-4"><label class="flabel">Your name (so friends know it’s you)</label><div class="field"><span class="ph-t">First name</span></div></div>
  <div class="pad mt-4">${seg([['Going', 'guest-pitch'], ['Maybe', 'guest-pitch'], ['Can’t go', 'guest-done']], 0)}</div>`), { white: true, dock: btn('Join and pitch', { go: 'guest-pitch' }) + '<div class="note">No app or account needed.</div>' }));

screen('guest-pitch', { t: 'Guest: pitch a spot', row: '3.3', f: 'F13, F20', d: 'The guest can pitch one or two places from a short list, or skip.' }, () => phone(browser(`
  <div class="pad mt-3"><h1 class="t2">Pitch a spot?</h1><div class="sbd t-2">You can pitch 2. Or skip and just vote at 6pm.</div></div>
  <div class="mt-4">${grp([P.mlima, P.stage, P.kona].map((p, i) => li({ t: p.n, s: `${p.k} · ${p.a} · ${p.price}`, lead: planThumb(p.art), right: ck(i === 1) })))}</div>`), { white: true, dock: btn('Pitch Stage Nine Bar', { go: 'guest-vote' }) + btn('Skip', { kind: 'plain', go: 'guest-vote' }) }));

screen('guest-vote', { t: 'Guest: vote', row: '3.3', f: 'F18, F20', d: 'Voting is open: Yes, Maybe or No on each place, in the browser.' }, () => phone(browser(`
  <div class="pad mt-3 row"><h1 class="t2 grow">Vote by 7pm</h1><span class="fn mu">5 of 6 voted</span></div>
  <div class="pad mt-3 col" style="gap:12px">${PIT.map((x, i) => `<div class="card"><div class="row" style="gap:12px">${planThumb(x.p.art)}<span class="grow"><span class="hl">${x.p.n}</span><br><span class="fn mu">${x.p.a} · ${x.p.price}</span></span></div><div class="mt-3">${seg([['No', 'guest-vote'], ['Maybe', 'guest-vote'], ['Yes', 'guest-vote']], i === 0 ? 2 : -1)}</div></div>`).join('')}</div>`), { white: true, dock: btn('Send my votes', { go: 'guest-done' }) }));

screen('guest-done', { t: 'Guest: done', row: '3.3', f: 'F4, F20', d: 'Done. The result comes by WhatsApp link. The app and an account are offered, not needed.' }, () => phone(browser(`
  <div class="pad center mt-8"><div class="ck on" style="width:56px;height:56px;margin:0 auto;background:var(--switch-on)">${ic('check', 'lg')}</div><h1 class="dsp mt-4">You’re in.</h1><p class="sbd t-2">We’ll show the winner here at 7pm. Amani shares it in your WhatsApp group.</p></div>
  <div class="pad mt-6"><div class="card row" style="gap:12px">${ic('phone', 'lg')}<span class="grow sbd">Get the app to see plans, save places and get reminders. Optional.</span></div></div>`), { white: true, dock: btn('Get Plansy', { kind: 'tint', go: 'welcome' }) + btn('See the plan', { kind: 'plain', go: 'guest-join' }) }));
