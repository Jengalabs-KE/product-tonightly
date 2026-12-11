/* Row 3.3, fix round 2 (review pr3a-r2, majors 1 to 6). Journeys only, no restyling.
   1. The friend has their own tabs and their own vote, so no tap reaches Amani's controls.
   3. A group of 3 keeps its own Simply decide, search and pick.
   4. "Search for another place" on Simply decide opens a pick list, never a pitch or a vote.
   6. Tilly's sheet and note go back to the screen they came from; "See the plan" after voting is read-only; the app has a late invite.
   (2 and 5 are in screens-plan2.js: the no-account organiser's share note and pitch, and the privacy consents.) */

/* ---------- 1. The friend's own screens ---------- */
const friendCard = (go2, thumb, title, sub, tg) => `<x-a class="card" data-go="${go2}"><div class="row" style="gap:12px">${planThumb(thumb)}<span class="grow"><span class="hl">${title}</span><br><span class="fn mu">${sub}</span></span>${tg}</div></x-a>`;
screen('friend-plans', { mode: 'friend', t: 'Plans: a friend', row: '3.3', f: 'F12, T35', d: 'A friend’s Plans tab: plans Amani invited them to. The Tonight card opens “Still coming?”. It has no “+”, no groups and no organiser controls.' }, () => phone(`
  ${largeTitle('Plans')}
  <div class="pad col" style="gap:12px">
    ${friendCard('still-coming', 'nyama-choma', 'Friday choma night', 'Tonight · 8pm · Moto Choma Garden · Amani’s plan', tag('Tonight', 'ok'))}
    ${friendCard('decided-friend', 'brunch', 'Saturday brunch', 'Sat 13 Dec · Chai na Chapo · 4 going', tag('It’s on', 'ok'))}
  </div>
  <div class="pad mt-4 fn mu">Plans you start yourself are not drawn in this friend view.</div>`, { tab: 'plans' }));

screen('friend-activity', { mode: 'friend', t: 'Activity: a friend', row: '3.8', f: 'F22, T34, T35', d: 'A friend’s Activity: an invite to join, the vote closing, “Still coming?”, a Take to leave, and an invite opened late. Nothing here is the organiser’s.' }, () => phone(`
  ${largeTitle('Activity')}
  ${grp([
    li({ t: 'Amani invited you: Friday choma night', s: 'Join and pitch by 6pm', lead: tile('primary-fill', 'users'), chev: true, go: 'join' }),
    li({ t: 'Voting closes at 7pm', s: 'Friday choma night · Moto Choma Garden is ahead', lead: tile('accent', 'timer'), chev: true, go: 'vote-open' }),
    li({ t: 'Still coming tonight?', s: 'Friday choma night · tonight 8pm', lead: tile('switch-on', 'clock'), chev: true, go: 'still-coming' }),
    li({ t: 'Amani invited you: Friday choma night', s: 'You opened it after pitching closed', lead: tile('warning', 'clock'), chev: true, go: 'join-late' }),
    li({ t: 'How was Moto Choma Garden?', s: 'Leave a Take: 20 seconds', lead: tile('warning', 'star'), chev: true, go: 'take-new' })], 'Needs you')}
  <div class="sec">${grp([
    li({ t: 'Zawadi reacted “Useful” to your Take', s: 'Sauti Lounge · yesterday', lead: av('Zawadi N'), go: 'takes' }),
    li({ t: 'Saturday brunch is on', s: 'Chai na Chapo · 4 going', lead: tile('switch-on', 'check'), go: 'decided' })], 'Earlier')}</div>`, { tab: 'activity' }));

screen('today-friend', { mode: 'friend', t: 'Today: a friend', row: '3.1', f: 'F7', d: 'A friend’s Today: the same rows, with the invite to Friday choma night where Amani sees “Your plan”. It opens the friend’s join, never the organiser’s plan.' }, () => phone(todayBody(), { tab: 'today' }));

screen('vote-open-friend', { mode: 'friend', t: 'Voting is open: a friend', row: '3.3', f: 'F20', d: 'The friend’s own “Voting is open”: the same places and clock, and no “…” (a friend cannot call the plan off).' }, () => voteOpenBody({ name: 'Friday choma night', sub: 'Fri 12 Dec · 8pm · Uni crew', left: '36m', line: 'Pitching closed at 6pm. Vote until 7pm. It decides when all have voted or time is up.', list: PIT_ALL, go: 'vote-list', voted: '5 of 6 have voted.' }));

screen('decided-friend', { mode: 'friend', t: 'It’s on: a friend', row: '3.3', f: 'F13, F20', d: 'The friend’s “It’s on”: the result, no booking button (Amani books) and no organiser links.' }, () => decidedScreen({
  line: 'All 6 voted. Moto Choma Garden won with 5 yes.', art: 'nyama-choma', n: 'Moto Choma Garden', when: 'Fri 12 Dec · 8pm · 6 people · Kilimani',
  why: ['Why it won', 'Counts only, no names'], next: ['Runner-up: Mlima Rooftop', 'Comes up if this one can’t take you'] }));

/* The invite opened after pitching closed, in the app (finding 6): facts only, no Join and pitch. */
screen('join-late', { mode: 'friend', t: 'Invite opened late (app)', row: '3.3', f: 'F20', d: 'A friend with the app opens the invite after pitching closed. Facts only: pitching is closed and voting is open. There is no Join and pitch here.' }, () => phone(`
  ${navBar('', { back: 'activity', close: true })}
  <div class="pad"><div class="art" style="height:150px">${artImg('nyama-choma')}<div class="scrim"></div><div class="ov"><div class="fn">Amani invited you</div><div class="t3" style="color:#FFFFFF">Friday choma night</div><div class="fn">Fri 12 Dec · 8pm · 6 people</div></div></div></div>
  <div class="pad mt-4">${callout('pri', 'timer', '<b>Pitching closed at 6pm.</b> Voting is open until 7pm.')}</div>
  <div class="pad mt-3 fn mu">4 places are in play. 5 of 6 have voted.</div>`, { white: true, dock: btn('Vote now', { go: 'vote-open' }) }));

/* ---------- 3 and 4. Simply decide: the group of 3, and "Search for another place" ---------- */
const pickRows = list => list.map(([p, g, btnLabel]) => `<div class="card" style="padding:0;overflow:hidden"><div class="row" style="padding:12px;gap:12px;align-items:flex-start"><span class="art" style="width:84px;height:84px;border-radius:12px;flex:none">${artImg(p.art)}</span><span class="grow"><span class="hl">${p.n}</span><br><span class="fn mu">${p.k} · ${p.a} · ${p.price}</span><div class="reason">${p.why}</div></span><span class="match flat">${p.m}%</span></div><div class="row" style="padding:0 12px 12px"><span class="grow"></span>${btn(btnLabel || 'Pick ' + p.n, { kind: 'tint', size: 'sm', go: g })}</div></div>`).join('');
const pickList = (back, list, note) => phone(`
  ${navBar('Pick a place', { back })}
  <div class="pad"><div class="search">${ic('search', 'sm')}Search going-out places</div></div>
  <div class="pad mt-2 fn t-2">${note}</div>
  <div class="pad mt-3 col" style="gap:12px">${pickRows(list)}</div>`, { tab: false });
screen('pick-another', { t: 'Search for another place (Simply decide)', row: '3.3', f: 'F13', d: 'From Simply decide: the organiser searches for another place and picks it. Choosing locks the plan in and sends the pick; it never opens a pitch or a vote.' }, () =>
  pickList('simply-decide', [[P.sauti, 'decided-own-sauti'], [P.stage, 'decided-own-stage'], [P.kona, 'decided-own-kona']], 'You choose, so there is no vote. Choosing locks the plan in, and everyone is told.'));

const SD3 = [[P.chapo, 0, '<b>Fits all 3</b> · 2 of you love brunch'], [P.moto, 1, '<b>Fits all 3</b> · 2 of you saved it'], [P.mlima, 2, '<b>Fits all 3</b> · rooftop, 1 of you saved it']];
screen('simply-decide-3', { t: 'Simply decide: group of 3', row: '3.3', f: 'F13, F16', d: 'Work Fridays, 3 people: strong options for 3 at 1pm. Every tap here keeps the 3: send one, or search for another place.' }, () => phone(`
  ${navBar('Pick one', { back: 'new-plan-3' })}
  <div class="pad"><h1 class="t2">Strong options for 3, Friday 1pm</h1></div>
  <div class="pad mt-2 fn t-2">Fits all 3: everyone’s spend, travel and food needs. Personal settings stay private. Chai na Chapo is chosen; the other two are not drawn as choices.</div>
  <div class="pad mt-4 col" style="gap:12px">${SD3.map(([p, i, why], k) => optCard(p, i, { sel: k === 0, go: 'simply-decide-3', why })).join('')}</div>
  <div class="pad mt-3 fn"><x-a class="pt" data-go="pick-another-3">Search for another place</x-a></div>`, { dock: btn('Send Chai na Chapo', { go: 'simply-sent-3' }) }));
screen('simply-sent-3', { t: 'Simply decide: sent to 3', row: '3.3', f: 'F13, T34', d: 'The organiser of 3 sent Chai na Chapo. Both friends said yes; nobody said no. The organiser locks it in.' }, () => phone(`
  ${planHead('Work Friday lunch', 'Fri 12 Dec · 1pm · Simply decide', 'plans', true)}
  <div class="pad mt-4"><x-a class="card row" data-go="place" style="gap:12px">${planThumb('brunch')}<span class="grow"><span class="hl">Chai na Chapo</span><br><span class="fn mu">Your pick · Kilimani</span></span>${tag('2 in', 'ok')}</x-a></div>
  <div class="sec">${grp([li({ t: 'Musa, Lulu', s: 'In', lead: avs(['Musa H', 'Lulu B']), right: `<span class="ok">${ic('check')}</span>` })], 'Answers')}</div>
  <div class="pad mt-4">${callout('pri', 'check', 'Nobody said no. You lock it in when you’re ready.')}</div>`, { dock: btn('Keep Chai na Chapo', { go: 'decided-pick-3' }) + btn('Choose another', { kind: 'plain', go: 'simply-decide-3' }) }));
screen('decided-pick-3', { t: 'It’s on: Simply decide pick, group of 3', row: '3.3', f: 'F13', d: 'Group of 3, Simply decide: the organiser kept the pick. No vote ran.' }, () => decidedScreen({
  noWhy: true, line: 'The organiser picked Chai na Chapo. 2 said yes. No vote ran.', art: 'brunch', n: 'Chai na Chapo', when: 'Fri 12 Dec · 1pm · 3 people · Kilimani',
  why: ['Why this was suggested', 'Counts only, no names'], next: ['Other option: Moto Choma Garden', 'Still ready if plans change'] }));
screen('pick-another-3', { t: 'Search for another place (group of 3)', row: '3.3', f: 'F13', d: 'The organiser of 3 searches and picks another place. Choosing locks the plan in; no vote, no pitch.' }, () =>
  pickList('simply-decide-3', [[P.moto, 'decided-own-3']], 'You choose, so there is no vote. Choosing locks the plan in, and the 2 others are told. One place is drawn for 3.'));
screen('decided-own-3', { t: 'It’s on: organiser picked, group of 3', row: '3.3', f: 'F13', d: 'The organiser of 3 chose a place from the search. No vote ran, and the screen says so.' }, () => decidedScreen({
  noWhy: true, line: 'The organiser picked Moto Choma Garden from the list. No vote ran.', art: 'nyama-choma', n: 'Moto Choma Garden', when: 'Fri 12 Dec · 1pm · 3 people · Kilimani', next: ['Strong options: Chai na Chapo', 'Still ready if plans change'] }));

/* ---------- 6. A guest who opens the link late, or has voted, goes back to where they came from ---------- */
const guestTillySheet = (back, note) => phone(browser(`
  <div class="pad mt-3"><h1 class="t2">Friday choma night</h1><div class="fn mu">Fri 12 Dec · 8pm · 6 people</div></div>`), {
  white: true, over: sheet(`<div class="pad"><div class="row">${tag('Tilly', 'tilly', 'sparkle')}</div><div class="t2 mt-2">Ask Tilly</div><div class="field mt-4 focus"><span class="grow">cheap rooftop for 6 tonight<span class="caret"></span></span></div>
  <div class="callout tilly mt-4">${ic('info', 'sm')}<span>No account needed to ask. Entry point only: Tilly’s answers are not drawn yet (row 3.5).</span></div>
  <div class="mt-4">${btn('Ask (entry point only)', { go: note })}</div>${btn('Not now', { kind: 'plain', go: back })}</div>`, { back }) });
screen('guest-tilly-vote', { mode: 'guest', t: 'Ask Tilly, no account (from the vote)', row: '3.3', f: 'F9, F11 entry only', d: 'Opened from the guest vote. Not now and the dim go back to the vote, never to the invite.' }, () => guestTillySheet('guest-vote', 'guest-tilly-not-drawn-vote'));
screen('guest-tilly-done', { mode: 'guest', t: 'Ask Tilly, no account (after voting)', row: '3.3', f: 'F9, F11 entry only', d: 'Opened after voting. Not now and the dim go back to “You’re in”, never to the invite.' }, () => guestTillySheet('guest-done', 'guest-tilly-not-drawn-done'));
screen('guest-tilly-late-voting', { mode: 'guest', t: 'Ask Tilly, no account (link opened late, voting open)', row: '3.3', f: 'F9, F11 entry only', d: 'Opened from the late link while voting is open. Not now and the dim go back to that screen.' }, () => guestTillySheet('guest-late-voting', 'guest-tilly-not-drawn-late-voting'));
screen('guest-tilly-late-closed', { mode: 'guest', t: 'Ask Tilly, no account (link opened late, vote closed)', row: '3.3', f: 'F9, F11 entry only', d: 'Opened from the late link after the vote closed. Not now and the dim go back to that screen.' }, () => guestTillySheet('guest-late-closed', 'guest-tilly-not-drawn-late-closed'));
screen('guest-tilly-not-drawn-vote', { mode: 'guest', t: 'Tilly: not drawn yet (from the vote)', row: '3.3', f: 'F9, F11 entry only', d: 'The same note; Back goes to the guest vote.' }, () => tillyNote('guest-vote'));
screen('guest-tilly-not-drawn-done', { mode: 'guest', t: 'Tilly: not drawn yet (after voting)', row: '3.3', f: 'F9, F11 entry only', d: 'The same note; Back goes to “You’re in”.' }, () => tillyNote('guest-done'));
screen('guest-tilly-not-drawn-late-voting', { mode: 'guest', t: 'Tilly: not drawn yet (late link, voting open)', row: '3.3', f: 'F9, F11 entry only', d: 'The same note; Back goes to the late link with voting open.' }, () => tillyNote('guest-late-voting'));
screen('guest-tilly-not-drawn-late-closed', { mode: 'guest', t: 'Tilly: not drawn yet (late link, vote closed)', row: '3.3', f: 'F9, F11 entry only', d: 'The same note; Back goes to the late link after the vote closed.' }, () => tillyNote('guest-late-closed'));
screen('guest-voted-plan', { mode: 'guest', t: 'Guest: the plan after voting (read-only)', row: '3.3', f: 'F11, F20', d: '“See the plan” after a guest voted: what they voted and who has voted so far. Read-only: no join, no pitch.' }, () => phone(browser(`
  ${lateHead('<b>You voted.</b> Voting closes at 7pm. 5 of 6 have voted. The winner shows here at 7pm.', 'pri')}
  <div class="pad mt-4 col" style="gap:12px">${PIT.concat([{ p: P.kona, by: 'you' }]).map((x, i) => `<div class="card"><div class="row" style="gap:12px">${planThumb(x.p.art)}<span class="grow"><span class="hl">${x.p.n}</span><br><span class="fn mu">${x.p.a} · ${x.p.price}${x.by === 'you' ? ' · Pitched by you' : ''}</span></span>${tag(i === 0 ? 'You said yes' : 'Voted', i === 0 ? 'ok' : '')}</div></div>`).join('')}</div>
  <div class="pad mt-3 fn mu">Pitching and voting are not open to changes here. This is what you sent.</div>`), { white: true, dock: btn('Back', { kind: 'tint', go: 'guest-done' }) }));
