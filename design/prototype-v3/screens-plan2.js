/* Row 3.3, fix round 1 (review pr3a-r1). Journeys only, no restyling.
   Pitching and voting are two stages: the preview during Join and pitch is read-only; "voting is open" is its own screen.
   Also here: a group of 3 and the vote of 12 (each to its own "It’s on"), late states for the link, the no-account organiser,
   Pick myself, the other two Simply decide picks, the night's last steps (getting home, square up) and Me > Privacy.
   Decision rules (row 3.4) and Tilly with booking status (row 3.5) are entry points only: nothing here invents how they work. */

/* ---------- 1. Read-only preview while pitching is open ---------- */
const votePreview = o => phone(`
  ${navBar('Vote preview', { back: o.back })}
  <div class="pad"><div class="hl">${o.plan}</div><div class="fn mu">${o.when}</div></div>
  <div class="pad mt-3">${callout('pri', 'timer', `<b>${o.opens}.</b> Pitching is open until then, so this list can still grow. Nobody can vote yet.`)}</div>
  <div class="pad mt-4 col" style="gap:12px">${o.list.map(x => `<div class="card"><div class="row" style="gap:12px">${planThumb(x.p.art)}<span class="grow"><span class="hl">${x.p.n}</span><br><span class="fn mu">Pitched by ${x.by} · ${x.p.m}% match</span></span></div></div>`).join('')}</div>
  <div class="pad mt-3 fn mu">${o.count}</div>`, { dock: btn('Back to the plan', { go: o.back }) });
const PIT_ALL = PIT.concat([PIT_YOU]);
screen('vote-preview', { t: 'Vote preview (read-only)', row: '3.3', f: 'F20', d: 'During Join and pitch: the places so far, no vote buttons. The vote opens when pitching closes (F20).' }, () => votePreview({ back: 'plan-join-2', plan: 'Friday choma night', when: 'Fri 12 Dec · 8pm · Uni crew · 6 people', opens: 'Voting opens at 6pm', list: PIT_ALL, count: '4 places so far. 5 of 6 have joined.' }));
screen('vote-preview-friend', { mode: 'friend', t:'Vote preview, friend (read-only)', row: '3.3', f: 'F20', d: 'The same read-only preview, for a friend who has pitched. No vote buttons until 6pm.' }, () => votePreview({ back: 'plan-join-friend', plan: 'Friday choma night', when: 'Fri 12 Dec · 8pm · Uni crew · 6 people', opens: 'Voting opens at 6pm', list: PIT_ALL, count: '4 places so far. You pitched one and have 1 of 2 left.' }));

/* ---------- 2. Voting is open: its own screen, after pitching closed ---------- */
const voteOpenBody = o => phone(`
  ${planHead(o.name, o.sub, 'plans', o.noMenu)}
  <div class="pad mt-4"><div class="card row" style="gap:14px"><span class="ring" style="--p:40%"><span>${o.left}</span></span><span class="grow"><span class="hl">Voting is open</span><br><span class="fn mu">${o.line}</span></span></div></div>
  <div class="sec">${grp([pitchRows(o.list, true)], `Places in play · ${o.list.length}`)}</div>`, { dock: btn('Vote now', { go: o.go }) + `<div class="note">${o.voted}</div>` });
screen('vote-open', { t: 'Voting is open', row: '3.3', f: 'F20', d: 'Pitching has closed. The vote is open until 7pm. It decides when all have voted or time is up. Reached from Activity, never from a pitching screen.' }, () => voteOpenBody({ name: 'Friday choma night', sub: 'Fri 12 Dec · 8pm · Uni crew', left: '36m', line: 'Pitching closed at 6pm. Vote until 7pm. It decides when all have voted or time is up.', list: PIT_ALL, go: 'vote-list', voted: '5 of 6 have voted.' }));

/* ---------- 3. Group of 3: Join and pitch (3 pitches each) to its result ---------- */
const PIT3 = [{ p: P.chapo, by: 'Musa' }, { p: P.moto, by: 'Lulu' }];
const PIT3_YOU = { p: P.mlima, by: 'you' };
const plan3Body = after => phone(`
  ${planHead('Work Friday lunch', 'Fri 12 Dec · 1pm · Work Fridays · 3 people', 'plans', true)}
  <div class="pad mt-4"><div class="card row" style="gap:14px"><span class="ring" style="--p:50%"><span>1h 10</span></span><span class="grow"><span class="hl">Join and pitch</span><br><span class="fn mu">Until 11am. Then the 3 of you vote until noon. It decides when all have voted or time is up.</span></span></div></div>
  <div class="sec">${grp([
    li({ t: '3 going', s: 'Amani, Musa, Lulu', lead: avs(['Amani K', 'Musa H', 'Lulu B']) })], 'People · 3')}</div>
  <div class="sec">${grp([pitchRows(after ? PIT3.concat([PIT3_YOU]) : PIT3)], `Places pitched · ${after ? 3 : 2}`, after ? 'You have 1 of 3 pitches left. Going-out places only.' : 'You have 2 of 3 pitches left. Going-out places only.')}</div>`,
  { dock: after ? btn('Preview the vote', { go: 'vote-preview-3' }) + '<div class="note">Voting opens at 11am. You can still pitch until then.</div>' : btn('Pitch a spot', { icon: 'plus', go: 'pitch-search-3' }) + `<div class="note"><x-a data-go="vote-preview-3" class="pt">Preview the vote</x-a></div>` });
screen('plan-3', { t: 'Group of 3: Join and pitch', row: '3.3', f: 'F13, F20', d: 'A group of 3: 3 pitches each, 2 of 3 left for the organiser. The vote opens at 11am.' }, () => plan3Body(false));
screen('pitch-search-3', { t: 'Pitch a spot: group of 3', row: '3.3', f: 'F13', d: 'Group of 3: 3 pitches each, 2 left.' }, () => pitchSearchBody({ back: 'plan-3', left: 2, total: 3, rule: '3 pitches each for 3 people.', after: 'plan-3-after', cards: [[P.chapo, 'Musa'], [P.moto, 'Lulu'], [P.mlima, '']] }));
screen('plan-3-after', { t: 'Group of 3: a spot pitched', row: '3.3', f: 'F13', d: 'After pitching Mlima Rooftop: it shows as pitched by you, 1 of 3 pitches left.' }, () => plan3Body(true));
screen('vote-preview-3', { t: 'Vote preview, group of 3 (read-only)', row: '3.3', f: 'F20', d: 'Read-only: no vote buttons until 11am.' }, () => votePreview({ back: 'plan-3-after', plan: 'Work Friday lunch', when: 'Fri 12 Dec · 1pm · Work Fridays · 3 people', opens: 'Voting opens at 11am', list: PIT3.concat([PIT3_YOU]), count: '3 places so far. You have 1 of 3 pitches left.' }));

const voteCards = (list, selfId, yesGo) => list.map((x, i) => `<div class="card"><div class="row" style="gap:12px">${planThumb(x.p.art)}<span class="grow"><span class="hl">${x.p.n}</span><br><span class="fn mu">by ${x.by} · ${x.p.m}% match</span></span></div>
  <div class="mt-3">${voteBar(x.y, x.m, x.n)}</div><div class="row mt-2"><span class="fn mu grow">${x.y} yes · ${x.m} maybe · ${x.n} no</span>${seg([['No', selfId], ['Maybe', selfId], ['Yes', i === 0 ? yesGo : selfId]], i === 0 ? 2 : -1).replace('class="seg"', 'class="seg" style="width:180px"')}</div></div>`).join('');
const V3 = [{ p: P.chapo, by: 'Musa', y: 2, m: 0, n: 0 }, { p: P.moto, by: 'Lulu', y: 1, m: 1, n: 0 }, { p: P.mlima, by: 'you', y: 1, m: 0, n: 1 }];
screen('vote-open-3', { t: 'Voting is open: group of 3', row: '3.3', f: 'F20', d: 'Group of 3: pitching closed at 11am, the vote is open until noon.' }, () => voteOpenBody({ name: 'Work Friday lunch', sub: 'Fri 12 Dec · 1pm · Work Fridays · 3 people', left: '41m', line: 'Pitching closed at 11am. Vote until noon. It decides when all 3 have voted or time is up.', list: PIT3.concat([PIT3_YOU]), go: 'vote-3', voted: '2 of 3 have voted.', noMenu: true }));
screen('vote-3', { t: 'Vote: group of 3', row: '3.3', f: 'F18, F20', d: 'The vote for 3 people. The last vote opens “It’s on”.' }, () => phone(`
  ${navBar('Vote', { back: 'vote-open-3' })}
  <div class="pad"><div class="hl">Work Friday lunch</div><div class="fn mu">Fri 12 Dec · 1pm · Work Fridays · 3 people</div></div>
  <div class="pad mt-3 row"><span class="ring" style="--p:40%;width:44px;height:44px"><span style="width:36px;height:36px">41m</span></span><span class="grow fn t-2">2 of 3 voted. Decides when all 3 have voted, or at noon.</span></div>
  <div class="pad mt-4 col" style="gap:12px">${voteCards(V3, 'vote-3', 'decided-3')}</div>
  <div class="pad mt-4 fn mu">When the last vote is in, the plan moves to <x-a class="pt" data-go="decided-3">It’s on</x-a>.</div>`));
screen('decided-3', { t: 'It’s on: group of 3', row: '3.3', f: 'F13, F20', d: 'Group of 3: all 3 voted and Chai na Chapo won.' }, () => decidedScreen({
  noWhy: true, line: 'All 3 voted. Chai na Chapo won with 3 yes.', art: 'brunch', n: 'Chai na Chapo', when: 'Fri 12 Dec · 1pm · 3 people · Kilimani',
  why: ['Why it won', 'Counts only, no names'], next: ['Runner-up: Moto Choma Garden', 'Comes up if this one can’t take you'] }));

/* ---------- 4. Group of 12: vote to its own "It’s on" ---------- */
const PIT12 = [{ p: P.moto, by: '3 people' }, { p: P.leaf, by: '3 people' }, { p: P.mlima, by: 'Zawadi' }];
const V12 = [{ p: P.moto, by: '3 people', y: 6, m: 2, n: 1 }, { p: P.leaf, by: '3 people', y: 5, m: 2, n: 2 }, { p: P.mlima, by: 'Zawadi', y: 4, m: 3, n: 2 }];
screen('vote-preview-12', { t: 'Vote preview, group of 12 (read-only)', row: '3.3', f: 'F20', d: 'Read-only: no vote buttons until pitching closes, Sat 8pm.' }, () => votePreview({ back: 'plan-12-after', plan: 'Choma Sundays', when: 'Sun 14 Dec · 2pm · 12 people', opens: 'Voting opens at Sat 8pm', list: PIT12, count: '5 places in play so far. Each person pitches 1; the same place is merged.' }));
screen('vote-open-12', { t: 'Voting is open: group of 12', row: '3.3', f: 'F20', d: 'Group of 12: pitching closed Sat 8pm, the vote is open until Sat 9pm.' }, () => voteOpenBody({ name: 'Choma Sundays', sub: 'Sun 14 Dec · 2pm · 12 people', left: '48m', line: 'Pitching closed at Sat 8pm. Vote until Sat 9pm. It decides when all 12 have voted or time is up.', list: PIT12, go: 'vote-12', voted: '9 of 12 have voted.', noMenu: true }));
screen('vote-12', { t: 'Vote: group of 12', row: '3.3', f: 'F18, F20', d: 'The vote for 12 people. The last vote opens “It’s on”.' }, () => phone(`
  ${navBar('Vote', { back: 'vote-open-12' })}
  <div class="pad"><div class="hl">Choma Sundays</div><div class="fn mu">Sun 14 Dec · 2pm · 12 people</div></div>
  <div class="pad mt-3 row"><span class="ring" style="--p:40%;width:44px;height:44px"><span style="width:36px;height:36px">48m</span></span><span class="grow fn t-2">9 of 12 voted. Decides when all 12 have voted, or at Sat 9pm.</span>${btn('Nudge 3', { kind: 'tint', size: 'sm', go: 'vote-12' })}</div>
  <div class="pad mt-4 col" style="gap:12px">${voteCards(V12, 'vote-12', 'decided-12')}</div>
  <div class="pad mt-4 fn mu">When the last vote is in, the plan moves to <x-a class="pt" data-go="decided-12">It’s on</x-a>.</div>`));
screen('decided-12', { t: 'It’s on: group of 12', row: '3.3', f: 'F13, F20', d: 'Group of 12: all 12 voted and Moto Choma Garden won.' }, () => decidedScreen({
  line: 'All 12 voted. Moto Choma Garden won with 8 yes.', art: 'nyama-choma', n: 'Moto Choma Garden', when: 'Sun 14 Dec · 2pm · 12 people · Kilimani',
  why: ['Why it won', 'Counts only, no names'], next: ['Runner-up: Leaf Garden', 'Comes up if this one can’t take you'] }));

/* ---------- 5. Simply decide: Pick myself, and the other two picks ---------- */
screen('pick-myself', { t: 'Pick myself: a place list', row: '3.3', f: 'F13', d: 'The organiser chooses a place for the group. Choosing locks the plan in. It never starts a vote.' }, () => phone(`
  ${navBar('Pick a place', { back: 'second-best' })}
  <div class="pad"><div class="search">${ic('search', 'sm')}Search going-out places</div></div>
  <div class="pad mt-2 fn t-2">You choose, so there is no vote. Choosing locks the plan in, and everyone is told.</div>
  <div class="pad mt-3 col" style="gap:12px">${[[P.sauti, 'decided-own-sauti'], [P.stage, 'decided-own-stage'], [P.kona, 'decided-own-kona']].map(([p, g]) => `<div class="card" style="padding:0;overflow:hidden"><div class="row" style="padding:12px;gap:12px;align-items:flex-start"><span class="art" style="width:84px;height:84px;border-radius:12px;flex:none">${artImg(p.art)}</span><span class="grow"><span class="hl">${p.n}</span><br><span class="fn mu">${p.k} · ${p.a} · ${p.price}</span><div class="reason">${p.why}</div></span><span class="match flat">${p.m}%</span></div><div class="row" style="padding:0 12px 12px"><span class="grow"></span>${btn('Pick ' + p.n, { kind: 'tint', size: 'sm', go: g })}</div></div>`).join('')}</div>`, { tab: false }));
screen('decided-own-sauti', { t: 'It’s on: organiser picked from the list (Sauti Lounge)', row: '3.3', f: 'F13', d: 'The organiser chose a place from the list. No vote ran, and the screen says so.' }, () => decidedScreen({
  line: 'The organiser picked Sauti Lounge from the list. No vote ran.', art: 'live-music', n: 'Sauti Lounge', when: 'Fri 12 Dec · 8pm · 6 people · Westlands', next: ['Strong options: Moto Choma Garden', 'Still ready if plans change'] }));
screen('decided-own-stage', { t: 'It’s on: organiser picked from the list (Stage Nine Bar)', row: '3.3', f: 'F13', d: 'The organiser chose a place from the list. No vote ran, and the screen says so.' }, () => decidedScreen({
  line: 'The organiser picked Stage Nine Bar from the list. No vote ran.', art: 'matatu-art', n: 'Stage Nine Bar', when: 'Fri 12 Dec · 8pm · 6 people · CBD', next: ['Strong options: Moto Choma Garden', 'Still ready if plans change'] }));
screen('decided-own-kona', { t: 'It’s on: organiser picked from the list (Kona Late)', row: '3.3', f: 'F13', d: 'The organiser chose a place from the list. No vote ran, and the screen says so.' }, () => decidedScreen({
  line: 'The organiser picked Kona Late from the list. No vote ran.', art: 'dj-night', n: 'Kona Late', when: 'Fri 12 Dec · 10pm · 6 people · Westlands', next: ['Strong options: Moto Choma Garden', 'Still ready if plans change'] }));

const sentBody = (p, art, keepGo, againGo) => phone(`
  ${planHead('Friday choma night', 'Fri 12 Dec · 8pm · Simply decide')}
  <div class="pad mt-4"><x-a class="card row" data-go="place" style="gap:12px">${planThumb(art)}<span class="grow"><span class="hl">${p.n}</span><br><span class="fn mu">Your pick · ${p.a}</span></span>${tag('5 in', 'ok')}</x-a></div>
  <div class="sec">${grp([
    li({ t: 'Zawadi, Kip, Njeri, Otieno, Baraka', s: 'In', lead: avs(['Zawadi N', 'Kip R']), right: `<span class="ok">${ic('check')}</span>` }),
    li({ t: 'Achieng', s: 'Hasn’t answered', lead: av('Achieng A'), right: btn('Nudge', { kind: 'tint', size: 'sm', go: againGo })})], 'Answers')}</div>
  <div class="pad mt-4">${callout('pri', 'check', 'Nobody said no. You lock it in when you’re ready.')}</div>`, { dock: btn('Keep ' + p.n, { go: keepGo }) + btn('Choose another', { kind: 'plain', go: 'simply-decide' }) });
screen('simply-sent-mlima', { t: 'Simply decide: Mlima Rooftop sent', row: '3.3', f: 'F13, T34', d: 'The organiser sent the second option. Answers come in; nobody said no.' }, () => sentBody(P.mlima, 'rooftop', 'decided-pick-mlima', 'simply-sent-mlima'));
screen('simply-sent-stage', { t: 'Simply decide: Stage Nine Bar sent', row: '3.3', f: 'F13, T34', d: 'The organiser sent the third option. Answers come in; nobody said no.' }, () => sentBody(P.stage, 'matatu-art', 'decided-pick-stage', 'simply-sent-stage'));
screen('decided-pick-mlima', { t: 'It’s on: Simply decide pick (Mlima Rooftop)', row: '3.3', f: 'F13', d: 'Simply decide: the organiser picked the second option. No vote ran.' }, () => decidedScreen({
  line: 'The organiser picked Mlima Rooftop. 5 said yes and 1 hasn’t answered.', art: 'rooftop', n: 'Mlima Rooftop', when: 'Fri 12 Dec · 8pm · 6 people · Westlands',
  why: ['Why this was suggested', 'Counts only, no names'], next: ['Other option: Moto Choma Garden', 'Still ready if plans change'] }));
screen('decided-pick-stage', { t: 'It’s on: Simply decide pick (Stage Nine Bar)', row: '3.3', f: 'F13', d: 'Simply decide: the organiser picked the third option. No vote ran.' }, () => decidedScreen({
  line: 'The organiser picked Stage Nine Bar. 5 said yes and 1 hasn’t answered.', art: 'matatu-art', n: 'Stage Nine Bar', when: 'Fri 12 Dec · 8pm · 6 people · CBD',
  why: ['Why this was suggested', 'Counts only, no names'], next: ['Other option: Moto Choma Garden', 'Still ready if plans change'] }));

/* ---------- 6. Late states for the link (finding 12). State facts only; who may do what late is row 3.4's rule. ---------- */
const lateHead = (state, note) => `<div class="pad mt-3"><div class="art" style="height:130px">${artImg('nyama-choma')}<div class="scrim"></div><div class="ov"><div class="fn">Amani’s plan</div><div class="t3" style="color:#FFFFFF">Friday choma night</div><div class="fn">Fri 12 Dec · 8pm · 6 people</div></div></div></div>
  <div class="pad mt-4">${callout(note, 'timer', state)}</div>`;
screen('guest-late-voting', { mode: 'guest', t:'Late link: pitching closed, voting is open', row: '3.3', f: 'F11, F20', d: 'Someone opens the link after pitching closed: the vote is open. Facts only. There is no Join and pitch here.' }, () => phone(browser(`
  ${lateHead('<b>Pitching closed at 6pm.</b> Voting is open until 7pm.', 'pri')}
  <div class="pad mt-4"><label class="flabel">Your name (so friends know it’s you)</label><div class="field"><span class="ph-t">First name</span></div></div>
  <div class="pad mt-3 fn mu">4 places are in play. 5 of 6 have voted.</div>${guestTilly('late-voting')}`), { white: true, dock: btn('Vote now', { go: 'guest-vote' }) }));
screen('guest-late-closed', { mode: 'guest', t:'Late link: vote closed, waiting for the organiser', row: '3.3', f: 'F11, F20', d: 'Someone opens the link after the vote closed and before the organiser decided. Facts only.' }, () => phone(browser(`
  ${lateHead('<b>Voting closed at 7pm.</b> 5 of 6 voted. Nothing is decided yet. Amani is asked.', 'wn')}
  <div class="pad mt-4 fn mu">Plansy does not pick for the group. The plan stays open until Amani acts.</div>${guestTilly('late-closed')}`), { white: true, dock: btn('Back', { kind: 'tint', go: 'guest-activity' }) }));
screen('guest-late-decided', { mode: 'guest', t:'Late link: decided (read-only)', row: '3.3', f: 'F11, F20', d: 'Someone opens the link after the plan was decided. They see the result and no buttons to join, pitch or vote.' }, () => phone(browser(`
  <div class="pad center mt-6"><div class="ck on" style="width:56px;height:56px;margin:0 auto;background:var(--switch-on)">${ic('check', 'lg')}</div><h1 class="dsp mt-3">It’s on.</h1><p class="sbd t-2">All 6 voted. Moto Choma Garden won with 5 yes.</p></div>
  <div class="pad mt-3"><div class="art" style="height:150px">${artImg('nyama-choma')}<div class="scrim"></div><div class="ov"><div class="t3" style="color:#FFFFFF">Moto Choma Garden</div><div class="fn">Fri 12 Dec · 8pm · 6 people · Kilimani</div></div></div></div>
  <div class="pad mt-3 fn mu">Pitching and voting are over. This is the result.</div>`), { white: true, dock: btn('Get Plansy', { kind: 'tint', go: 'welcome' }) + btn('Back', { kind: 'plain', go: 'guest-activity' }) }));
screen('guest-late-off', { mode: 'guest', t:'Late link: called off', row: '3.3', f: 'F11, F17', d: 'Someone opens the link after the plan was called off. They see that it was called off.' }, () => phone(browser(`
  ${lateHead('<b>Called off.</b> Amani called off Friday choma night. Nothing was booked.', 'wn')}
  <div class="pad mt-4 fn mu">Pitching and voting are closed.</div>`), { white: true, dock: btn('Back', { kind: 'tint', go: 'guest-activity' }) }));

/* ---------- 7. No-account Plans, Activity and the organiser view (finding 4) ---------- */
screen('guest-plans', { t: 'Plans without an account', row: '3.6', f: 'F4', mode: 'guest', d: 'The Plans tab with no account: the plan you keep on this phone and plans you opened from a link.' }, () => phone(`
  ${largeTitle('Plans')}
  <div class="pad"><div class="card"><div class="fn-em">On this phone only</div><div class="fn mu mt-1">Make an account to keep these and plan with friends.</div></div></div>
  <div class="sec">${grp([
    li({ t: 'Plan with Mlima Rooftop', s: 'You run it · share a link to invite', lead: planThumb('rooftop'), chev: true, go: 'no-account-plan' }),
    li({ t: 'Friday choma night', s: 'Invited by Amani · opened from a link', lead: planThumb('nyama-choma'), chev: true, go: 'guest-join' })], 'Plans')}</div>`, { tab: 'plans' }));
screen('guest-activity', { t: 'Activity without an account', row: '3.6', f: 'F4, F11, F20', mode: 'guest', d: 'The Activity tab with no account: what the plan links you opened are doing now. Each row is a time the link shows a different state.' }, () => phone(`
  ${largeTitle('Activity')}
  <div class="pad fn mu">Plans you opened from a link. This phone only.</div>
  <div class="sec">${grp([
    li({ t: 'Friday choma night: pitching', s: 'Pitching closes 6pm', lead: tile('primary-fill', 'users'), chev: true, go: 'guest-join' }),
    li({ t: 'Friday choma night: voting is open', s: 'Vote until 7pm', lead: tile('accent', 'timer'), chev: true, go: 'guest-late-voting' }),
    li({ t: 'Friday choma night: vote closed', s: 'Waiting for Amani', lead: tile('warning', 'clock'), chev: true, go: 'guest-late-closed' }),
    li({ t: 'Friday choma night: it’s on', s: 'Moto Choma Garden', lead: tile('switch-on', 'check'), chev: true, go: 'guest-late-decided' }),
    li({ t: 'Friday choma night: called off', s: 'Nothing was booked', lead: tile('text-muted', 'x'), chev: true, go: 'guest-late-off' })], 'The same link at different times')}</div>`, { tab: 'activity' }));
screen('no-account-plan', { t: 'Your plan, no account (organiser)', row: '3.6', f: 'F4, F12, F20', mode: 'guest', d: 'A person with no account who kept a plan runs it here: the place they added, the link to share, who joined, pitches and when the vote opens. Inviting from contacts needs an account.' }, () => naPlan(false));
screen('no-account-plan-2', { t: 'Your plan, no account: a spot pitched', row: '3.6', f: 'F4, F13, F20', mode: 'guest', d: 'After the no-account organiser pitched Kona Late for their own plan: it shows in the list as pitched by you and 0 of 2 pitches are left.' }, () => naPlan(true));
screen('no-account-share', { t: 'Share your plan link, no account', row: '3.6', f: 'F4, F20', mode: 'guest', d: 'The share note for the no-account organiser’s own link (plansy.app/p/mlima-fri). It opens the phone’s share list, and goes back to their plan. It never shows Amani’s plan.' }, () => phone(`
  ${navBar('Share your plan', { back: 'no-account-plan' })}
  <div class="pad"><div class="card"><div class="fn-em">Your link</div><div class="field mt-2">${ic('link', 'sm')}<span class="grow ell">plansy.app/p/mlima-fri</span></div><div class="fn mu mt-2">Friends open it in their browser. No app or account needed.</div></div></div>
  <div class="pad mt-4">${callout('pri', 'info', '<b>Stand-in.</b> In the app this opens WhatsApp with your link. Nothing is sent from this prototype, and a message is only sent when you tap Send there.')}</div>`, { dock: btn('Back to my plan', { kind: 'tint', go: 'no-account-plan' }) }));
screen('no-account-pitch', { t: 'Pitch a spot for your own plan, no account', row: '3.6', f: 'F4, F13, F20', mode: 'guest', d: 'The no-account organiser pitches a place for their own plan. Pitching goes back to their plan, never to Amani’s.' }, () => phone(`
  ${navBar('Pitch a spot', { back: 'no-account-plan', right: '<span class="fn-em mu" style="padding-right:8px">1 left</span>' })}
  <div class="pad"><div class="search">${ic('search', 'sm')}Search going-out places</div></div>
  <div class="pad mt-2 fn t-2">2 pitches each for 6 people. You have 1 of 2 left.</div>
  <div class="pad mt-3 col" style="gap:12px">${[[P.sauti, 'Zawadi'], [P.stage, ''], [P.kona, '']].map(([p, by]) => `<div class="card" style="padding:0;overflow:hidden"><div class="row" style="padding:12px;gap:12px;align-items:flex-start"><span class="art" style="width:84px;height:84px;border-radius:12px;flex:none">${artImg(p.art)}</span><span class="grow"><span class="hl">${p.n}</span><br><span class="fn mu">${p.k} · ${p.a} · ${p.price}</span><div class="reason">${p.why}</div></span><span class="match flat">${p.m}%</span></div><div class="row" style="padding:0 12px 12px">${by ? tag('Already pitched by ' + by, '') : btn('Pitch', { kind: 'tint', size: 'sm', icon: 'plus', go: 'no-account-plan-2' })}<span class="grow"></span><x-a class="fn pt"${go('place')}>Details</x-a></div></div>`).join('')}</div>`, { tab: false }));
const naPlan = after => phone(`
  ${navBar('', { back: 'no-account-me', right: gb('share', { go: 'no-account-share' }) })}
  <div class="pad"><h1 class="t1">Plan with Mlima Rooftop</h1><div class="sbd t-2 mt-1">Fri 12 Dec · 8pm · you run this plan</div></div>
  <div class="pad mt-4"><x-a class="card row" data-go="place-guest" style="gap:12px">${planThumb('rooftop')}<span class="grow"><span class="hl">Mlima Rooftop</span><br><span class="fn mu">Added by you · Westlands</span></span>${ic('chevR', 'sm')}</x-a></div>
  <div class="pad mt-4"><div class="card"><div class="fn-em">Share the link</div><div class="field mt-2">${ic('link', 'sm')}<span class="grow ell">plansy.app/p/mlima-fri</span></div><div class="mt-3">${btn('Share on WhatsApp', { kind: 'tint', icon: 'share', go: 'no-account-share' })}</div></div></div>
  <div class="sec">${grp([
    li({ t: '2 joined', s: 'Zawadi going · Kip maybe', lead: avs(['Zawadi N', 'Kip R']) }),
    li({ t: 'Mlima Rooftop', s: 'Pitched by you', lead: planThumb('rooftop'), right: '<span class="match flat">92%</span>' }),
    li({ t: 'Sauti Lounge', s: 'Pitched by Zawadi', lead: planThumb('live-music'), right: '<span class="match flat">85%</span>' }),
    after ? li({ t: 'Kona Late', s: 'Pitched by you', lead: planThumb('dj-night'), right: '<span class="match flat">74%</span>' }) : ''].filter(Boolean), 'Joined and pitched')}</div>
  <div class="pad mt-3 fn t-2">${after ? 'You have 0 of 2 pitches left. You’ve used both.' : 'You have 1 of 2 pitches left.'} Voting opens at 6pm and you see it here.</div>
  <div class="pad mt-3">${callout('pri', 'phone', '<b>Want to invite from your contacts?</b> That needs an account. Your plan comes with you.')}</div>`, { dock: (after ? '' : btn('Pitch a spot', { icon: 'plus', go: 'no-account-pitch' })) + btn('Create account', { kind: after ? 'fill' : 'plain', go: 'signup-phone' }), tab: 'me' });

/* ---------- 8. Tilly: entry points only (findings 6 and 7) ---------- */
const tillyNote = back => phone(`
  ${navBar('Tilly', { back })}
  <div class="pad center mt-8"><div class="icon-tile" style="background:var(--primary-fill);width:64px;height:64px;border-radius:16px;margin:0 auto">${ic('sparkle', 'lg')}</div><h1 class="t1 mt-4">Tilly’s answer is not drawn yet</h1><p class="sbd t-2 mt-2">This is the entry point only. What Tilly suggests, books, changes or cancels, a declined booking and a waitlist are designed in row 3.5, by another session.</p></div>
  <div class="pad mt-6 fn mu center">Nothing is booked or sent from here.</div>`, { dock: btn('Back', { kind: 'tint', go: back }) });
screen('tilly-not-drawn', { t: 'Tilly: not drawn yet', row: '3.1', f: 'F9 entry only', d: 'Where “Ask” on the Tilly sheet lands: a plain note that Tilly’s answers are row 3.5, not drawn here.' }, () => tillyNote('today'));
screen('guest-tilly-not-drawn', { mode: 'guest', t:'Tilly: not drawn yet (no account)', row: '3.3', f: 'F9, F11 entry only', d: 'The same note, back to the guest screens.' }, () => tillyNote('guest-join'));
screen('guest-tilly', { mode: 'guest', t:'Ask Tilly, no account (entry)', row: '3.3', f: 'F9, F11 entry only', d: 'A guest asks Tilly without an account. Entry point only; Tilly’s answers are row 3.5.' }, () => phone(browser(`
  <div class="pad mt-3"><h1 class="t2">Friday choma night</h1><div class="fn mu">Fri 12 Dec · 8pm · 6 people</div></div>`), {
  white: true, over: sheet(`<div class="pad"><div class="row">${tag('Tilly', 'tilly', 'sparkle')}</div><div class="t2 mt-2">Ask Tilly</div><div class="field mt-4 focus"><span class="grow">cheap rooftop for 6 tonight<span class="caret"></span></span></div>
  <div class="callout tilly mt-4">${ic('info', 'sm')}<span>No account needed to ask. Entry point only: Tilly’s answers are not drawn yet (row 3.5).</span></div>
  <div class="mt-4">${btn('Ask (entry point only)', { go: 'guest-tilly-not-drawn' })}</div>${btn('Not now', { kind: 'plain', go: 'guest-join' })}</div>`, { back: 'guest-join' }) }));
screen('guest-pitched', { mode: 'guest', t:'Guest: pitched, vote comes at 6pm', row: '3.3', f: 'F11, F20', d: 'After a guest pitches (or skips) during Join and pitch: the vote is sent at 6pm. No vote buttons here.' }, () => phone(browser(`
  <div class="pad center mt-8"><div class="ck on" style="width:56px;height:56px;margin:0 auto;background:var(--switch-on)">${ic('check', 'lg')}</div><h1 class="dsp mt-4">You’re in.</h1><p class="sbd t-2">We’ll send you the vote at 6pm. You pitched 1 of 2: Kona Late is in the list.</p></div>
  <div class="pad mt-6"><div class="card row" style="gap:12px">${ic('phone', 'lg')}<span class="grow sbd">Get the app to see plans, save places and get reminders. Optional.</span></div></div>${guestTilly()}`), { white: true, dock: btn('Get Plansy', { kind: 'tint', go: 'welcome' }) + btn('See the plan', { kind: 'plain', go: 'guest-join' }) }));

/* ---------- 9. Me > Privacy: contacts, location, health facts (finding 11, Kenya DPA 2019) ---------- */
/* Each consent can be turned off (a sheet asks first, then it deletes) and turned on again (the consent screen asks again).
   Health facts come back with no food need chosen: the deleted one never returns unless the person chooses it again (pr3a-r2 finding 5).
   st: c = contacts, l = location, h = 'halal' (a need kept), 'none' (on, nothing chosen) or 'off'. Each state is drawn alone; the other two show their first state. */
const privacyBody = (st, over) => { const s = Object.assign({ c: true, l: true, h: 'halal' }, st); return phone(`
  ${navBar('Privacy and consents', { back: 'me' })}
  <div class="pad fn t-2">Each one is yours to turn on or off. Turning one off deletes what we kept for it.</div>
  <div class="sec">${grp([
    li({ t: 'Contacts', s: s.c ? 'On. We matched 5 friends’ numbers. Turn off and we delete the matches.' : 'Off. The matches were deleted. We match numbers only after you say yes.', sw: s.c, lead: tile('primary-fill', 'users'), go: s.c ? 'privacy-ask-contacts' : 'contacts-consent-me' }),
    li({ t: 'Location', s: s.l ? 'On, while you use the app. Turn off and we delete your last places and stop distances.' : 'Off. Your last places were deleted. You see areas only, no distances.', sw: s.l, lead: tile('switch-on', 'pin'), go: s.l ? 'privacy-ask-location' : 'location-consent-me' }),
    li({ t: 'Health facts', s: s.h === 'halal' ? 'On. Halal is kept to filter places. Turn off and we delete it.' : s.h === 'none' ? 'On. No food need chosen yet. Choose one to filter places by it.' : 'Off. Your food needs were deleted. Plansy no longer filters by them.', sw: s.h !== 'off', lead: tile('warning', 'leaf'), go: s.h === 'halal' ? 'privacy-ask' : s.h === 'none' ? 'privacy-needs' : 'health-consent-me' })], 'Consents')}</div>
  <div class="pad mt-3 fn mu">Kenya Data Protection Act 2019: your consent, your choice. Other people see counts, never who set what.</div>`, { over: over || '' }); };
screen('privacy', { t: 'Privacy and consents', row: '3.7', f: 'T38, Kenya DPA', d: 'Contacts, location and health facts, each with its switch and what happens when it is turned off.' }, () => privacyBody({}));
const offSheet = (title, text, offGo, keepGo) => sheet(`<div class="pad"><div class="t2">${title}</div><p class="sbd t-2 mt-2">${text}</p>
  <div class="mt-4">${btn('Turn off and delete', { go: offGo })}</div>${btn('Keep it on', { kind: 'plain', go: keepGo })}</div>`, { back: keepGo });
/* No Undo: a deletion is a deletion. Anything turned back on goes through its consent again. */
const doneToast = (b, line) => `<div class="toast">${ic('check', 'sm')}<span class="grow"><b>${b}</b> ${line}</span></div>`;
screen('privacy-ask', { t: 'Turn off health facts?', row: '3.7', f: 'T38, Kenya DPA', d: 'Turning health facts off asks first, then deletes them.' }, () => privacyBody({}, sheet(`<div class="pad"><div class="t2">Turn off health facts?</div><p class="sbd t-2 mt-2">We delete your food needs and allergies from your account. Your plans still work.</p>
  <div class="mt-4">${btn('Turn off and delete', { go: 'privacy-health-off' })}</div>${btn('Keep them', { kind: 'plain', go: 'privacy' })}</div>`, { back: 'privacy' })));
screen('privacy-health-off', { t: 'Health facts deleted', row: '3.7', f: 'T38, Kenya DPA', d: 'After turning health facts off: switch off, food needs deleted. The Off row asks for the health-facts yes again; it never turns them back on by itself.' }, () => privacyBody({ h: 'off' }, doneToast('Health facts deleted.', 'Switched off.')));
screen('privacy-ask-contacts', { t: 'Turn off contacts?', row: '3.7', f: 'F16, Kenya DPA', d: 'Turning contacts off asks first, then deletes the matched numbers.' }, () => privacyBody({}, offSheet('Turn off contacts?', 'We delete the matches we made from your phone’s numbers. Friends you already planned with stay on your plans.', 'privacy-contacts-off', 'privacy')));
screen('privacy-contacts-off', { t: 'Contacts turned off', row: '3.7', f: 'F16, Kenya DPA', d: 'After turning contacts off: the switch is off and the matches are deleted. The Off row asks for the contacts yes again.' }, () => privacyBody({ c: false }, doneToast('Contacts matches deleted.', 'Switched off.')));
screen('privacy-ask-location', { t: 'Turn off location?', row: '3.1', f: 'T25, Kenya DPA', d: 'Turning location off asks first, then deletes the last places and stops distances.' }, () => privacyBody({}, offSheet('Turn off location?', 'We delete your last places and stop showing distances. You see areas only, like Westlands.', 'privacy-location-off', 'privacy')));
screen('privacy-location-off', { t: 'Location turned off', row: '3.1', f: 'T25, Kenya DPA', d: 'After turning location off: the switch is off, distances stop. The Off row asks for the location yes again.' }, () => privacyBody({ l: false }, doneToast('Location history deleted.', 'Switched off.')));
const meConsent = (back, icon, h, lines, allow, allowGo, notNowGo) => phone(`
  ${navBar('', { back, close: true })}
  <div class="pad center"><div class="icon-tile" style="background:var(--primary-fill);width:64px;height:64px;border-radius:16px;margin:16px auto 0">${ic(icon, 'lg')}</div><h1 class="t1 mt-4">${h}</h1></div>
  <div class="pad mt-6 col" style="gap:14px">${lines.map(([i, t]) => `<div class="row sbd" style="gap:12px;align-items:flex-start">${ic(i)}<span>${t}</span></div>`).join('')}</div>`,
  { white: true, dock: btn(allow, { go: allowGo }) + btn('Not now', { kind: 'plain', go: notNowGo }) + '<div class="note">Kenya Data Protection Act 2019: your consent, your choice.</div>' });
screen('health-consent-me', { t: 'Health facts consent: from Privacy', row: '3.7', f: 'T38, Kenya DPA', d: 'Turning health facts on again from Me asks for the yes again. Allow opens the food needs with nothing chosen; Not now leaves them off.' }, () => meConsent('privacy-health-off', 'leaf', 'Keep your food needs?', [['leaf', 'Allergies and food needs are health facts. We keep them only to filter places for you.'], ['lock', 'Other people see a count, never who set what.'], ['ban', 'Your earlier food needs were deleted. You choose again; nothing comes back by itself.'], ['refresh', 'Turn it off any time in Me, Privacy. We then delete them.']], 'Allow health facts', 'privacy-needs', 'privacy-health-off'));
screen('contacts-consent-me', { t: 'Contacts consent: from Privacy', row: '3.7', f: 'F16, Kenya DPA', d: 'Turning contacts on again from Me asks for the yes again. Allow goes back to Privacy with contacts on; Not now leaves them off.' }, () => meConsent('privacy-contacts-off', 'users', 'Find friends on Plansy?', [['phone', 'We check which numbers in your phone are on Plansy.'], ['lock', 'Names and other details never leave your phone.'], ['ban', 'We never message your contacts.'], ['refresh', 'Turn it off any time in Me, Privacy. We then delete the matches.']], 'Allow contacts', 'privacy', 'privacy-contacts-off'));
screen('location-consent-me', { t: 'Location consent: from Privacy', row: '3.7', f: 'T25, Kenya DPA', d: 'Turning location on again from Me asks for the yes again. Allow goes back to Privacy with location on; Not now leaves it off.' }, () => meConsent('privacy-location-off', 'locate', 'Use your location?', [['lock', 'Only while the app is open.'], ['ban', 'Never shared with friends or venues.'], ['refresh', 'Turn it off any time in Me, Privacy. We then delete your last places.']], 'Allow while using Plansy', 'privacy', 'privacy-location-off'));
/* After the health-facts yes: the food needs start empty. Choosing one keeps it (the yes was just given); Done with none chosen leaves health facts on and empty. */
screen('privacy-needs', { t: 'Food needs: none chosen', row: '3.7', f: 'T38, Kenya DPA', d: 'After the health-facts yes from Privacy: no food need is chosen. Tick one to keep it; Done with none leaves health facts on and empty.' }, () => needsBody({ back: 'privacy-health-off', done: 'privacy-health-on', consent: 'health-consent-me', chipGo: 'privacy-needs-ticked' }));
screen('privacy-needs-ticked', { t: 'Food needs: Halal chosen again', row: '3.7', f: 'T38, Kenya DPA', d: 'The person chose Halal again after the yes. Done goes back to Privacy with Halal kept.' }, () => needsBody({ back: 'privacy-needs', done: 'privacy', consent: 'health-consent-me', chipGo: 'privacy-needs-ticked', on: 'Halal', note: savedNote }));
screen('privacy-health-on', { t: 'Health facts on, none chosen', row: '3.7', f: 'T38, Kenya DPA', d: 'Health facts are on again and no food need is chosen. The row opens the food needs to choose one.' }, () => privacyBody({ h: 'none' }));

/* ---------- 10. The night: square up and getting home (findings 9 and 10) ---------- */
screen('square-up-note', { t: 'Square up: not drawn yet', row: '3.3', f: 'T40 entry only', d: 'Bill split and “who has paid” are not drawn yet. Where they live in the app is an open question for Nilay. Plansy never holds money.' }, () => phone(`
  ${navBar('Square up', { back: 'plans' })}
  <div class="pad center mt-8"><div class="icon-tile" style="background:var(--primary-fill);width:64px;height:64px;border-radius:16px;margin:0 auto">${ic('wallet', 'lg')}</div><h1 class="t1 mt-4">Square up is not drawn yet</h1><p class="sbd t-2 mt-2">Bill split and who has paid come after the night. They are not drawn in this prototype, and where they live in the app is still an open question.</p></div>
  <div class="pad mt-4">${callout('pri', 'lock', '<b>Plansy never holds money.</b> Friends pay each other or the venue directly.')}</div>`, { dock: btn('Back to my plans', { kind: 'tint', go: 'plans' }) }));
screen('getting-home', { t: 'Getting home', row: '3.5', f: 'T42', d: 'After the night: ride links, share my trip and a “home safe?” ping to the group. The ride links are stand-ins that open nothing outside the prototype. T42 sits under row 3.5, so that session may replace this screen.' }, () => phone(`
  ${navBar('Getting home', { back: 'plan-tonight' })}
  <div class="pad"><div class="fn t-2">Plansy does not book or pay for rides. These open the ride apps.</div></div>
  <div class="sec">${grp([
    li({ t: 'Bolt', s: 'Stand-in: opens the ride app', lead: tile('switch-on', 'pin'), chev: true, go: 'getting-home' }),
    li({ t: 'Uber', s: 'Stand-in: opens the ride app', lead: tile('text-muted', 'pin'), chev: true, go: 'getting-home' }),
    li({ t: 'Little', s: 'Stand-in: opens the ride app', lead: tile('primary-fill', 'pin'), chev: true, go: 'getting-home' })], 'Ride apps')}</div>
  <div class="sec">${grp([
    li({ t: 'Share my trip', s: 'Send your live trip to someone you choose. Stand-in: nothing is sent.', lead: tile('accent', 'share'), chev: true, go: 'getting-home' }),
    li({ t: 'Home safe? Ask the group', s: 'One tap asks everyone. Each person answers with one tap.', lead: tile('warning', 'bell'), chev: true, go: 'home-safe' })], 'Staying safe')}</div>`, { dock: btn('Send “home safe?” to the group', { go: 'home-safe' }) }));
screen('home-safe', { t: 'Home safe? to the group', row: '3.5', f: 'T42', d: 'The “home safe?” ping went to the group. Counts of who has answered.' }, () => phone(`
  ${navBar('Home safe?', { back: 'getting-home' })}
  <div class="pad"><div class="card"><div class="hl">Asked the group</div><div class="fn mu mt-1">“Home safe? Tap once when you’re in.” Sent from Amani. Nothing else is shared.</div></div></div>
  <div class="sec">${grp([
    li({ t: 'Zawadi', s: 'Home safe', lead: av('Zawadi N'), right: `<span class="ok">${ic('check')}</span>` }),
    li({ t: 'Kip', s: 'Home safe', lead: av('Kip R'), right: `<span class="ok">${ic('check')}</span>` }),
    li({ t: 'Njeri', s: 'Home safe', lead: av('Njeri W'), right: `<span class="ok">${ic('check')}</span>` }),
    li({ t: 'Baraka', s: 'Not yet', lead: av('Baraka T'), right: tag('Waiting', '') }),
    li({ t: 'Achieng', s: 'Not yet', lead: av('Achieng A'), right: tag('Waiting', '') })], '3 of 5 home safe')}</div>`, { dock: btn('I’m home safe', { go: 'home-safe' }) + btn('Back', { kind: 'plain', go: 'getting-home' }) }));

screen('book-entry-note', { t: 'Book with Tilly from “It’s on” (entry)', row: '3.5', f: 'F9 entry only', d: 'Entry point only. The booking status is not drawn yet, and no place is named here, so it can never show a place that did not win.' }, () => phone(`
  ${navBar('Book with Tilly', { back: 'plans' })}
  <div class="pad"><div class="row">${tag('Tilly', 'tilly', 'sparkle')}</div><h1 class="t2 mt-2">Book the place that won</h1></div>
  <div class="pad mt-3">${grp([li({ t: 'People', val: 'Your group', chev: true }), li({ t: 'When', val: 'As planned', chev: true })])}</div>
  <div class="pad mt-4"><div class="callout tilly">${ic('info', 'sm')}<span>Entry point only. The booking status is not drawn yet: what Tilly sends and the venue’s answer are row 3.5, and who confirms the winner is row 3.4. Nothing is booked from here.</span></div></div>`, { dock: btn('Back to my plans', { kind: 'tint', go: 'plans' }) }));
