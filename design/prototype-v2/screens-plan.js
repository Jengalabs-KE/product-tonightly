/* Plansy prototype v2: the full group plan (G4). Invite, availability, private needs, suggest, vote list,
   can't make it, deciding, booking tracker, re-plan, crews, plan chat, plus empty, loading and error states.
   Group 'plan'. iOS 26 frames. Every person and place is made up. Built only from the kit (KIT.md, kit.js).

   The story is the kit's FRIDAY: Amani's crew, "Friday dinner", Fri 5 Dec, 8:00pm. The phone clock reads 6:42.
   - Thursday 6:42pm, picks close Fri 6pm (23h 18m left): invite, availability, private needs, suggest, vote list, chat.
   - Friday 6:42pm: booking tracker and re-plan.
   Whose phone: Amani (organiser, the app user) on invite, vote list, deciding, booking, re-plan, crews and chat.
   Wanjiru (a friend answering) on availability, private needs and suggest, so "You" there is Wanjiru.
   Friends never see the step bar; the organiser does (stepBar, PLAN_STEPS_FULL).

   Rules kept:
   - Privacy (spec 04 GD-10, decision 38): only In is shown by name. Maybe, Pass, Can't and No reply are counts.
     Your own vote is shown to you as the selected button; nobody else's Maybe or Pass is named.
   - One filled button per screen. 44pt hit areas on every control. Caption 12 is the smallest type.
   - Jacaranda only for Tilly and Maybe. In is vote green.
   - Suggest: one place per person (spec 04). Deciding: no confetti, under 2 seconds, then It's on.
     Tie rule: most In wins; a tie goes to the fewest Pass, then the most Maybe.
   Motion and haptics (MOTION-AND-PLAY.md): vote tap = light impact + the count ticks up; Lock = medium impact;
   deciding shuffle 1.6s, then the winner lifts with a success haptic and It's on opens; venue reply = notification haptic. */

/* ---------- small layout parts (pl prefix; kit asks listed in the hand-over) ---------- */
const PL = FRIDAY;
const plTop = () => '<div class="sb-space"></div><div class="pl-navsp"></div>';
/* a 40pt icon tile at the start of a choice card */
/* the kit's errorState takes no target, so point its retry button at the screen it reloads */
const plRetry = (html, go) => html.replace('<button class="btn', `<button data-go="${go}" class="btn`);
const plIc = (icon, tone = '') => `<span class="pl-ic ${tone}">${IF(icon)}</span>`;
/* Tilly's one line inside a card: sparkle plus Subheadline */
const plWhy = t => `<div class="pl-why">${IF('sparkle')}<span>${t}</span></div>`;
/* rank number on a thumbnail */
const plThumb = (p, n, s = 72) => `<div class="pl-th">${ph(p, { w: s, h: s, cls: 'pl-th72' })}${n ? `<span class="pl-rank">${n}</span>` : ''}</div>`;
/* one In / Maybe / Pass group. mine: your own vote, the only one shown as selected */
const plVote = (mine, [i, m, p]) => `<div class="pl-vote">${[['in', 'check', 'In', i], ['maybe', 'question', 'Maybe', m], ['pass', 'x', 'Pass', p]]
  .map(([k, ic, t, n]) => `<span class="v ${k} ${mine === k ? 'on' : ''}">${IB(ic)}${t}<b class="tnum">${n}</b></span>`).join('')}</div>`;
/* who is in, by name; Maybe and Pass as counts (GD-10) */
const plVoters = (inWho, m, p) => {
  const ns = inWho.map(n => n === PL.me ? 'You' : n);
  const names = ns.length > 1 ? `${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}` : ns[0];
  const rest = [m && `${m} maybe`, p && `${p} pass`].filter(Boolean).join(' · ');
  return `<div class="pl-voters">${ns.length ? `${avStack(inWho, 20)}<span><b class="strong">${names}</b> in</span>` : '<span>Nobody in yet</span>'}${rest ? `<span class="mu">· ${rest}</span>` : ''}</div>`;
};
/* a sheet behind a sheet. sheetBehind lives in screens-ios.js; fall back to plain paper if it moves */
const plBehind = p => typeof sheetBehind === 'function' ? sheetBehind(p) : sbar(true);

/* ================= Invite (Amani) ================= */
const plInviteTop = () => `
  <div class="pad"><div class="t1">Who's coming?</div><div class="fn mu mt-1">${PL.title} · ${PL.day} · 8pm</div></div>`;
screen('invite', { group: 'plan', name: 'Invite: crews, recents, contacts, code, WhatsApp (Amani)' }, () => `
${sbar()}${nav({ back: 'new-plan', title: 'Invite', collapses: false, right: btn('Skip', { kind: 'plain', size: 'sm', full: false, go: 'plan-share' }) })}
<div class="main no-tabs">
  ${plTop()}${plInviteTop()}
  <div class="grp-h">You and 4 others</div>
  <div class="pl-faces">
    <div class="f">${av('Amani', 56)}<span>You</span></div>
    ${['Wanjiru', 'Kamau', 'Brian', 'Achieng'].map(n => `<div class="f"><span class="w">${av(n, 56)}<span class="x" role="button" aria-label="Remove ${n}">${IB('x')}</span></span><span>${n}</span></div>`).join('')}
  </div>
  <div class="pad mt-4">${searchField({ placeholder: 'Name, number or @username' })}</div>
  ${grp([
    li({ lead: avStack(['Wanjiru', 'Kamau', 'Brian'], 28), title: PL.crewName, sub: '5 people · all added', right: statusText('Added', { tone: 'ok', icon: 'check-circle' }) }),
    li({ lead: avStack(['Dev', 'Otieno', 'Halima'], 28), title: 'Office lunch gang', sub: '8 people · last plan 28 Nov', right: btn('Add all', { kind: 'tinted', size: 'sm', full: false }) }),
  ], { head: 'Crews', cls: 'av-rows' })}
  ${grp([
    li({ avatar: 'Zara', title: 'Zara', sub: 'Lantern House with you · 22 Nov', right: btn('', { kind: 'tinted', size: 'sm', full: false, icon: 'plus' }) }),
    li({ avatar: 'Dev', title: 'Dev', sub: 'Office lunch gang · 28 Nov', right: btn('', { kind: 'tinted', size: 'sm', full: false, icon: 'plus' }) }),
    li({ avatar: 'Nia', title: 'Nia', sub: 'Not on Plansy yet · gets a link', right: btn('', { kind: 'tinted', size: 'sm', full: false, icon: 'plus' }) }),
  ], { head: 'Recent', cls: 'av-rows' })}
  ${grp([
    li({ plainIcon: 'whatsapp-logo', title: 'Share to a WhatsApp group', sub: 'A link. No app or sign-up needed.', chev: true }),
    li({ plainIcon: 'hash', title: codeText(PL.code), sub: 'Plan code · works until picks close', right: btn('Copy', { kind: 'plain', size: 'sm', full: false }) }),
    li({ plainIcon: 'address-book', title: 'Add from contacts', sub: 'We ask first. Only checks who is on Plansy. Nothing is stored.', right: btn('Allow', { kind: 'tinted', size: 'sm', full: false }) }),
  ], { head: 'Other ways to invite', cls: 'ico-rows' })}
</div>
${dock(btn('Send 4 invites', { go: 'plan-home', icon: 'paper-plane-tilt' }), 'Friends without the app get a link. No sign-up.')}${hbar()}`);

/* ================= Availability (Wanjiru's phone) ================= */
function plAvail({ answers = true } = {}) {
  const strip = answers
    ? `<div class="pl-strip">${ringAv('Amani', 'in', 40, '8:00pm')}${ringAv('Kamau', 'in', 40, '8:00pm')}${ringAv('Achieng', 'in', 40, 'From 8:30')}${ringAv('Wanjiru', 'wait', 40, 'You')}${ringCount(1, 'Waiting', 40)}</div>`
    : inlineEmpty('No answers yet. Yours is the first.', { icon: 'hourglass-simple' });
  return `
${sbar()}${nav({ back: 'plan-home', title: PL.title, collapses: false, right: gb('chat-circle-dots', 'plan-chat') })}
<div class="main no-tabs">
  ${plTop()}
  <div class="pad mt-4">${kitCard(`
    <div class="row gap-3">${ph('saffronRoom', { w: 56, h: 56, cls: 'pl-th56', pos: 'center 40%' })}
      <div class="grow"><div class="row gap-1 fn mu">${av('Amani', 20)}Amani asked</div><div class="hl mt-1">Dinner · ${PL.day} · ${PL.time}</div><div class="fn mu">Westlands · about 2 hours</div></div></div>
    ${hr()}
    <div class="row between"><span class="fn-em">So far</span><span class="fn mu tnum">${answers ? '3' : '0'} of 5 answered</span></div>
    <div class="mt-3">${strip}</div>`)}</div>
  <div class="pad mt-4">${tillyLine(answers ? '<b>8:00pm works for 2 so far</b>, and your window fits it. I suggest a time to Amani once all 5 answer.' : 'Answer first and the crew sees one more tick. I suggest a time to Amani once all 5 answer.')}</div>
  <div class="pad mt-6"><div class="t2">Can you make it?</div></div>
  <div class="pad stack-2 mt-3">
    ${choice({ lead: plIc('check-circle', 'ok'), title: 'Works for me', sub: `${PL.day} · ${PL.time}` })}
    ${kitCard(`<div class="row gap-3">${plIc('clock', 'pri')}<div class="grow"><div class="hl">Any time in my window</div><div class="fn mu">I can do <b class="strong tnum">7:30pm to 10:30pm</b></div></div>${check(true)}</div>
      <div class="mt-5">${slider({ range: [.3, .9], ticks: ['6pm', '7pm', '8pm', '9pm', '10pm', '11pm'], on: 2 })}</div>`, { sel: true, pad: 'dense' })}
    ${choice({ lead: plIc('x-circle'), title: "Can't make it", sub: 'Only a count shows. Your reason stays private.' })}
  </div>
</div>
${dock(btn('Send my answer', { go: 'private-needs' }), 'Answers close Fri 6pm · 23h 18m left')}${hbar()}`;
}
screen('availability', { group: 'plan', name: "Availability: works, my window, can't make it (Wanjiru)" }, () => plAvail());
screen('availability-empty', { group: 'plan', name: 'Availability, empty: nobody has answered yet' }, () => plAvail({ answers: false }));

/* ================= Private needs (Wanjiru) ================= */
screen('private-needs', { group: 'plan', name: 'Private needs: budget, not tonight, start area, allergies (Wanjiru)' }, () => `
${plBehind('saffron')}
<div class="sheet grouped pl-sheet">${sheetHead({ title: 'Your private needs', left: 'back', back: 'availability' })}
  <div class="pad mt-2">${callout({ tone: 'pri', icon: 'lock-simple', title: 'Only Tilly sees this', body: 'Your crew never does. Tilly ranks places with it for this plan, then forgets it.' })}</div>
  <div class="grp-h">Most you want to spend per head, KSh</div>
  ${seg(['1,500', '2,000', '2,500', '3,000', 'No cap'], 1)}
  <div class="grp-f">Places over KSh 2,000 drop down the list. Nobody sees your number.</div>
  <div class="grp-h">Not tonight</div>
  ${chips([chip('Sushi', { x: true }), chip('Loud music', { x: true }), chip('Add', { add: true })])}
  ${grp([
    li({ plainIcon: 'map-pin', title: 'Leaving from Kilimani', sub: 'Work · about 7:15pm · 22 min to Westlands', chev: true }),
  ], { head: 'Starting point', cls: 'ico-rows' })}
  ${grp([
    li({ icon: 'warning-circle', iconNeutral: true, title: 'Peanuts', sub: '<span class="er">Severe allergy</span>', value: 'From profile' }),
    li({ icon: 'leaf', iconNeutral: true, title: 'No pork', sub: 'Diet', value: 'From profile' }),
    li({ title: 'Edit allergies and diet', chev: true, go: 'me', titleCls: 'pt' }),
  ], { head: 'Allergies and diet', cls: 'ico-rows', foot: 'Places with no allergen info can still win. They are flagged and ranked a little lower.' })}
  ${dock(btn('Save for Tilly only', { go: 'suggest', icon: 'lock-simple' }))}
</div>${hbar()}`);

/* ================= Suggest (Wanjiru): one place per person ================= */
const plSuggestTop = (q = '') => `
  <div class="pad">${searchField({ placeholder: 'Search places for Friday dinner', value: q, clear: !!q })}</div>
  <div class="pad mt-5"><div class="t2">Suggest 1 place</div><div class="sb mu mt-1">Your 1 suggestion. Tilly adds up to 2 more that fit everyone.</div></div>`;
const plInPlan = () => grp([
    li({ img: 'saffron', title: 'Saffron Yard', sub: 'Kamau suggested · KSh 2,400', chev: true, go: 'place' }),
    li({ img: 'kiko', title: "Kiko's Kitchen", sub: 'Achieng suggested · KSh 900 · walk-in only', chev: true, go: 'place' }),
  ], { head: 'Already in the plan', cls: 'img-rows' });
const plPicksHead = '<div class="grp-h big">Or take one of Tilly\'s picks</div>';
screen('suggest', { group: 'plan', name: "Suggest: 1 place each, Tilly's picks with one line on why (Wanjiru)" }, () => `
${sbar()}${nav({ back: 'private-needs', title: 'Suggest a place', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${plSuggestTop()}
  ${plInPlan()}
  ${plPicksHead}
  <div class="pad stack-3">
    ${kitCard(`${ph('lantern', { w: 361, h: 150, cls: '', style: 'height:150px', pos: 'center 60%', inner: `<div class="tl">${tag("Tilly's pick", { glass: true, icon: 'sparkle' })}</div>` })}
      <div class="pl-body"><div class="row between"><span class="hl">Lantern House</span>${check(true)}</div>
        <div class="fn mu">Rooftop grill · Westlands · KSh 1,800</div>
        <div class="fn mt-1">${srcRating('4.6', 'Google', '1.2k')}</div>
        ${plWhy('Fits all 5 diets and budgets · 9 to 22 min for everyone')}</div>`, { pad: 'flush', sel: true })}
    ${kitCard(`<div class="row gap-3 pl-top">${ph('mercato', { w: 72, h: 72, cls: 'pl-th72' })}
      <div class="grow"><div class="row between"><span class="hl">Mercato Verde</span>${check(false)}</div>
        <div class="fn mu">Italian · Kilimani · KSh 2,000</div>
        <div class="fn mt-1">${srcRating('4.4', 'Google', 640)}</div>
        <div class="mt-1">${statusText('No allergen info yet · flagged for 1 of you', { tone: 'wn', icon: 'warning-circle' })}</div></div></div>`)}
  </div>
  <div class="grp-f">Each person suggests 1 place. Voting opens when picks close.</div>
</div>
${dock(btn('Suggest Lantern House', { go: 'vote-list' }))}${hbar()}`);
screen('suggest-empty', { group: 'plan', name: 'Suggest, empty: no place matches the search' }, () => `
${sbar()}${nav({ back: 'suggest', title: 'Suggest a place', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${plSuggestTop('rooftop sushi Karen')}
  ${emptyState({ icon: 'magnifying-glass', title: 'No match in Karen', body: 'Nothing open on Friday fits "rooftop sushi". Try a dish or an area, or take one of Tilly\'s picks.', action: btn("See Tilly's picks", { kind: 'tinted', size: 'md', full: false, go: 'suggest' }) })}
</div>${hbar()}`);
screen('suggest-loading', { group: 'plan', name: "Suggest, loading: Tilly is checking diets and budgets" }, () => `
${sbar()}${nav({ back: 'private-needs', title: 'Suggest a place', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${plSuggestTop()}
  ${plInPlan()}
  ${plPicksHead}
  <div class="pad">${tillyLine('Checking 5 diets, 5 budgets and travel from 5 places…')}</div>
  <div class="pad mt-3">${kitCard(`<span class="skel pl-sk150"></span><div class="pl-body">${skeleton('text')}</div>`, { pad: 'flush' })}</div>
  <div class="mt-4">${skeleton('row', { n: 2 })}</div>
</div>${hbar()}`);
screen('suggest-error', { group: 'plan', name: "Suggest, error: Tilly's picks did not load" }, () => `
${sbar()}${nav({ back: 'private-needs', title: 'Suggest a place', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${plSuggestTop()}
  ${plRetry(errorState({ title: "Tilly's picks didn't load", body: "Search still works. Try again in a moment.", retry: 'Try again' }), 'suggest')}
</div>${hbar()}`);

/* ================= Vote list (Amani, organiser) ================= */
function plVoteCard({ p, name, meta, rating, fit, warn, lead, rank, n, mine, inWho, cantTo }) {
  return kitCard(`
    <div class="row gap-3 pl-top">${plThumb(p, rank)}
      <div class="grow"><div class="hl ell">${name}</div><div class="fn mu ell">${meta}</div>
        <div class="fn mt-1">${rating}</div>
        <div class="mt-1">${warn ? statusText(warn, { tone: 'wn', icon: 'warning-circle' }) : statusText(fit, { tone: 'ok', icon: 'check-circle' })}</div></div></div>
    ${plVote(mine, n)}
    <div class="mt-3">${tally(n)}</div>
    ${plVoters(inWho, n[1], n[2])}
    <div class="pl-cant">${btn("Can't go here", { kind: 'plain', size: 'sm', full: false, go: cantTo })}</div>`, { lead });
}
/* a place a member's Can't removed: dimmed row, one plain way back (spec 04 step 5, line 131) */
const plRemoved = ({ p, name, cant }) => kitCard(`<div class="row gap-3 pl-rm"><div class="pl-rm-i row gap-3 grow">${ph(p, { w: 40, h: 40, cls: 'pl-th40' })}
  <div class="grow"><div class="hl ell">${name}</div><div class="fn mu">Removed · ${cant} can't</div></div></div></div>
  <div class="pl-rm-n fn mu">${IF('prohibit')}<span>Can't keep: it breaks a diet limit</span></div>`, { pad: 'dense' });
const plVoteHead = () => `
  <div class="mt-2">${stepBar(2, { steps: PLAN_STEPS_FULL })}</div>
  <div class="pad mt-4">${kitCard(`<div class="row gap-3"><div class="grow"><div class="hl tnum">4 of 5 voted</div><div class="fn mu">1 waiting · closes Fri 6pm</div></div>${btn('Nudge', { kind: 'tinted', size: 'sm', icon: 'hand-waving', full: false })}</div>
    <div class="mt-3">${barSeg(4, 5)}</div>`, { pad: 'dense' })}</div>`;
screen('vote-list', { group: 'plan', name: 'Vote list: In by name, Maybe and Pass as counts (Amani)' }, () => {
  const o = PL.stages.huddle.options;
  return `
${sbar()}${nav({ back: 'plan-home', title: 'Vote', collapses: false, right: btn('Swipe', { kind: 'tinted', size: 'sm', icon: 'cards', full: false, go: 'huddle' }) })}
<div class="main no-tabs">
  ${plTop()}${plVoteHead()}
  <div class="pad mt-3 row gap-2 fn mu">${I('eye')}<span>Small plans aren't anonymous: your crew sees who's In.</span></div>
  <div class="pad stack-3 mt-3">
    ${plVoteCard({ p: 'saffron', name: 'Saffron Yard', meta: 'Indian grill · Westlands · KSh 2,400', rating: srcRating('4.5', 'Google', 980), fit: 'Fits 5 of 5 diets · 10 to 21 min', lead: true, rank: 1, n: [o.saffron.in.length, o.saffron.maybe, o.saffron.pass], mine: 'in', inWho: o.saffron.in, cantTo: 'vote-cant-saffron' })}
    ${plVoteCard({ p: 'lantern', name: 'Lantern House', meta: 'Rooftop grill · Westlands · KSh 1,800', rating: srcRating('4.6', 'Google', '1.2k'), fit: 'Fits 5 of 5 diets · 9 to 22 min', rank: 2, n: [o.lantern.in.length, o.lantern.maybe, o.lantern.pass], mine: 'maybe', inWho: o.lantern.in, cantTo: 'vote-cant' })}
    ${plRemoved({ p: 'kiko', name: "Kiko's Kitchen", cant: 1 })}
  </div>
  <div class="pl-vote-end"></div>
</div>
${dock(btn('Lock Saffron Yard now', { go: 'deciding', icon: 'lock-simple' }), 'Or wait: votes close Fri 6pm · 23h 18m left')}${hbar()}`;
});
screen('vote-list-empty', { group: 'plan', name: 'Vote list, empty: no places to vote on yet' }, () => `
${sbar()}${nav({ back: 'plan-home', title: 'Vote', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${stepBar(1, { steps: PLAN_STEPS_FULL })}
  ${emptyState({ icon: 'map-pin-plus', title: 'Nothing to vote on. Yet.', body: 'Add the first place, or let Tilly pick 2 that fit all 5 of you.', action: btn('Suggest a place', { size: 'md', full: false, go: 'suggest' }) })}
  <div class="pad">${btn('Let Tilly pick', { kind: 'plain', icon: 'sparkle', go: 'suggest-loading' })}</div>
</div>${hbar()}`);
screen('vote-list-loading', { group: 'plan', name: 'Vote list, loading' }, () => `
${sbar()}${nav({ back: 'plan-home', title: 'Vote', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${stepBar(2, { steps: PLAN_STEPS_FULL })}
  <div class="pad mt-4 stack-3">${[1, 2].map(() => kitCard(`<div class="row gap-3 pl-top"><span class="skel th pl-sk72"></span><div class="grow">${skeleton('text')}</div></div><span class="skel pl-skbtn mt-3"></span>`)).join('')}</div>
</div>${hbar()}`);
screen('vote-list-error', { group: 'plan', name: "Vote list, error: offline, your votes wait to send" }, () => `
${sbar()}${nav({ back: 'plan-home', title: 'Vote', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${stepBar(2, { steps: PLAN_STEPS_FULL })}
  <div class="mt-4">${offlineBar('Offline. Your 3 votes are saved and send when you reconnect.')}</div>
  ${plRetry(errorState({ title: "Votes didn't load", body: 'Your 3 taps are saved and send when you reconnect.', retry: 'Try again' }), 'vote-list')}
</div>${hbar()}`);

/* ================= Can't go here: a place, a private reason (spec 04 step 5, spec 11 #27) =================
   One per person per plan, on a place. The list is at the 2-place floor, so a Can't removes nothing: it becomes
   a private note to the organiser, shown as a count (spec 04 step 5, Floor row). One sheet per place, each names its own. */
const plCantSheet = (behind, place) => `
${plBehind(behind)}
<div class="sheet grouped">${sheetHead({ title: `Can't go to ${place}?`, left: 'close', back: 'vote-list' })}
  <div class="pad mt-2">${callout({ tone: 'wn', icon: 'info', title: 'The list stays at 2 places', body: `${place} stays on. The organiser sees a count, never who or why.` })}</div>
  ${grp([
    li({ title: 'Allergy or diet', check: true }),
    li({ title: 'Over my budget' }),
    li({ title: 'Too far for me' }),
    li({ title: 'Been there too recently' }),
    li({ title: 'Something else' }),
    `<div class="pl-note">${field({ label: 'Note for Tilly (optional)', placeholder: 'Anything Tilly should know' })}</div>`,
  ], { head: 'Why? Only Tilly sees this', foot: 'One Can\'t per plan. You can change it until picks close.' })}
  <div class="pl-dockpad"></div>
  ${dock(btn("Can't go here", { go: 'vote-list' }), `${place} stays on the list. The organiser gets a count.`)}
</div>${hbar()}`;
screen('vote-cant', { group: 'plan', name: "Can't go here, Lantern House: a private reason, only a count shows" }, () => plCantSheet('lantern', 'Lantern House'));
screen('vote-cant-saffron', { group: 'plan', name: "Can't go here, Saffron Yard: a private reason, only a count shows" }, () => plCantSheet('saffron', 'Saffron Yard'));

/* ================= Deciding: the short drumroll (Amani) =================
   One 1.6s shuffle, then the winner lifts (success haptic) and It's on opens at 1.8s. No confetti here
   (twice-only rule). While counting, the cards are face-on with names and no counts, so nothing spoils.
   Most In wins; a tie goes to the fewest Pass, then the most Maybe. The "why" is on It's on. */
screen('deciding', { group: 'plan', name: 'Deciding: under 2 seconds, no confetti, no spoilers', cls: 'plain' }, () => `
<div class="pl-glow"><img src="${photoURL('saffron', 200, 300)}" alt=""></div>
${sbar()}${nav({ back: 'vote-list', close: true, collapses: false })}
<div class="main no-tabs layer" data-go="its-on">
  ${plTop()}
  <div class="pad center pl-dtop"><div class="fn t-2 tnum">Counting 4 votes</div><div class="t1 mt-1">Drumroll, please.</div></div>
  <div class="pl-stage two">
    ${[['lantern', 'Lantern House', 'a'], ['saffron', 'Saffron Yard', 'c w']].map(([p, n, k]) => `<div class="pl-c ${k}">${ph(p, { w: 140, h: 196, cls: 'pl-cph', scrim: true, inner: `<div class="ov pl-c-cap"><div class="fn-em">${n}</div></div>` })}</div>`).join('')}
  </div>
  <div class="pad pl-count-line">${spinner(16)}<span class="sb t-2">Checking a table for 5…</span></div>
</div>${hbar()}`);

/* ================= Booking tracker (Amani, Friday 6:42pm) ================= */
const plBookHead = () => `
  <div class="mt-2">${stepBar(4, { steps: PLAN_STEPS_FULL })}</div>
  <div class="pad mt-4">${kitCard(`<div class="row gap-3">${ph('saffron', { w: 56, h: 56, cls: 'pl-th56' })}
    <div class="grow"><div class="hl">Saffron Yard</div><div class="fn mu">${PL.day} · ${PL.time} · table for 5</div>
      <div class="mt-1">${statusText('Number checked by our team', { tone: 'ok', icon: 'seal-check' })}</div></div></div>`, { pad: 'dense' })}</div>`;
const plTrack = (rows) => `<div class="pl-track">${rows.map(([k, ic, t, when, sub, go]) => `<div class="t ${k}"${goAttr(go)}><span class="dt">${k === 'now' && ic === 'spin' ? spinner(14) : IB(ic)}</span><div class="grow"><div class="hd"><b>${t}</b><span>${when}</span></div><div class="sub">${sub}</div></div></div>`).join('')}</div>`;
screen('booking-tracker', { group: 'plan', name: 'Booking tracker: Sent, Seen, waiting to confirm (Amani)' }, () => `
<div class="ambient"><img src="${photoURL('saffron', 200, 300)}" alt=""></div>
${sbar()}${nav({ back: 'its-on', title: 'Booking', collapses: false, right: gb('chat-circle-dots', 'plan-chat') })}
<div class="main no-tabs layer">
  ${plTop()}${plBookHead()}
  <div class="pad mt-6" data-go="re-plan">${tag('Waiting for a reply', 'live')}
    <div class="t2 mt-2">Saffron Yard has seen it.</div>
    <div class="sb t-2 mt-1">They usually reply within 15 min. You asked 11 min ago.</div>
    <div class="row gap-2 mt-3">${avStack(['Wanjiru', 'Kamau', 'Brian', 'Achieng'], 24, { ring: 'var(--bg)' })}<span class="fn t-2">Your crew sees <b class="strong">"Booking in progress"</b></span></div>
  </div>
  <div class="pad mt-5">${kitCard(plTrack([
    ['done', 'paper-plane-tilt', 'Sent', '6:31pm', 'Tilly asked on WhatsApp from the Plansy number'],
    ['done', 'checks', 'Seen', '6:38pm', 'Read on their WhatsApp'],
    ['now', 'hourglass-simple', 'Confirmed', 'waiting', 'No reply by 7:00pm? Tilly tells you and offers the next pick.', 're-plan'],
  ]))}</div>
  ${grp([
    li({ title: 'Note to venue', value: '1 severe nut allergy' }),
    li({ title: 'Party', value: '5 people' }),
    li({ title: 'Time', value: '8:00pm, up to 9:30pm' }),
    li({ title: 'Deposit', value: 'None asked' }),
  ], { head: 'What Tilly asked for', foot: 'Nothing is charged. Cancel any time before they confirm.' })}
</div>
${dock(btn('Call Saffron Yard yourself', { kind: 'tinted', icon: 'phone' }) + btn('Message them from my WhatsApp', { kind: 'plain', icon: 'whatsapp-logo' }))}${hbar()}`);
screen('booking-tracker-loading', { group: 'plan', name: 'Booking tracker, loading: sending the ask' }, () => `
${sbar()}${nav({ back: 'its-on', title: 'Booking', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${plBookHead()}
  <div class="pad mt-6"><div class="t2">Asking Saffron Yard…</div><div class="sb t-2 mt-1">Tilly is sending the request on WhatsApp. This takes a few seconds.</div></div>
  <div class="pad mt-5">${kitCard(plTrack([
    ['now', 'spin', 'Sending', 'now', 'Table for 5 at 8:00pm, with the nut allergy note'],
    ['next', 'checks', 'Seen', '', 'When they open it'],
    ['next', 'check', 'Confirmed', '', 'Usually within 15 min'],
  ]))}</div>
</div>${hbar()}`);
screen('booking-tracker-error', { group: 'plan', name: "Booking tracker, error: the ask didn't send" }, () => `
${sbar()}${nav({ back: 'its-on', title: 'Booking', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${plBookHead()}
  <div class="pad mt-5">${callout({ tone: 'wn', icon: 'warning-circle', title: "The request didn't reach Saffron Yard", body: "Their WhatsApp number didn't accept it at 6:31pm. Nothing was charged and your crew still sees \"Booking in progress\"." })}</div>
  ${grp([
    li({ plainIcon: 'arrow-clockwise', title: 'Try again', sub: 'Tilly resends on WhatsApp', chev: true, go: 'booking-tracker' }),
    li({ plainIcon: 'phone', title: 'Call Saffron Yard', sub: '+254 709 000 000 · checked by our team', chev: true }),
    li({ plainIcon: 'arrow-bend-up-right', title: 'Ask Lantern House instead', sub: 'Runner-up · Tilly asks for 8:30pm', chev: true, go: 're-plan' }),
  ], { head: 'What next', cls: 'ico-rows' })}
</div>${hbar()}`);
screen('booking-tracker-empty', { group: 'plan', name: 'Booking tracker, empty: no winner yet' }, () => `
${sbar()}${nav({ back: 'plan-home', title: 'Booking', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${stepBar(2, { steps: PLAN_STEPS_FULL })}
  ${emptyState({ icon: 'calendar-dots', title: 'No table to book yet', body: 'Once a place wins, Tilly asks for the table and you follow it here.', action: btn('See the vote', { kind: 'tinted', size: 'md', full: false, go: 'vote-list' }) })}
</div>${hbar()}`);

/* ================= Re-plan (Amani) ================= */
screen('re-plan', { group: 'plan', name: 'Re-plan: venue offered 9pm, next pick, quick re-pick (Amani)' }, () => `
${sbar()}${nav({ back: 'booking-tracker', title: 'Change of plan', collapses: false })}
<div class="main no-tabs">
  ${plTop()}
  <div class="pad mt-2"><div class="t2">8:00 is full. 9:00 is free.</div>
    <div class="row gap-2 mt-3">${ph('saffron', { w: 28, h: 28, cls: 'pl-th28' })}<span class="fn mu"><b class="strong">Saffron Yard</b> replied on WhatsApp · 6:44pm</span></div>
    <div class="stack-1 mt-2"><div class="bub-in">Sorry, 8:00 is fully booked. We can do 9:00pm for 5.</div></div>
  </div>
  <div class="pad mt-6">${tillyLine('Your 8:00 ask is closed and nothing was charged. Choose what happens next.')}</div>
  <div class="pad stack-3 mt-6">
    ${choice({ lead: plIc('clock', 'pri'), title: 'Take 9:00pm', sub: "Same place, 30 min later. Inside everyone's window.", on: true })}
    ${choice({ lead: ph('lantern', { w: 40, h: 40, cls: 'pl-th40' }), title: 'Next pick: Lantern House', sub: 'Runner-up · 1 in · Tilly asks for 8:30pm' })}
    ${choice({ lead: plIc('chart-bar', 'pri'), title: 'Quick re-pick', sub: 'Crew picks between the two. Closes 6:55pm.' })}
  </div>
</div>
${dock(btn('Take 9:00pm at Saffron Yard', { go: 'booked' }) + btn('Call Saffron Yard', { kind: 'plain', icon: 'phone' }), 'Your crew hears once you choose.')}${hbar()}`);

/* ================= Crews (Plan tab, Crews segment) ================= */
const plCrewsTop = () => `
${sbar()}${nav({ title: tabLabel('plan'), right: gb('plus', 'new-plan') })}`;
const plCrewsHead = () => `<div class="sb-space"></div>${largeTitle(tabLabel('plan'))}<div class="mt-3" data-go="plans">${seg(['Plans', 'Crews'], 1)}</div>`;
screen('crews', { group: 'plan', name: 'Crews: one crew, favourites, try next, past plans' }, () => `
${plCrewsTop()}
<div class="main">
  ${plCrewsHead()}
  <div class="pad mt-6">
    ${avStack(CREW, 44)}
    <div class="t2 mt-3">${PL.crewName}</div>
    <div class="fn mu">5 people · since March · usually Fridays in Westlands</div>
    <div class="mt-3">${btn('Plan with this crew', { kind: 'tinted', size: 'sm', full: false, icon: 'calendar-plus', go: 'new-plan' })}</div>
    <div class="mt-4">${stats([['14', 'plans'], ['11', 'booked'], ['4.4', 'avg Take', 'star']])}</div>
  </div>
  ${secHead('Favourites', { see: 'See all', go: 'saves' })}
  <div class="hs">${[['lantern', 'Lantern House', 'Rooftop grill', '4 visits'], ['kiko', "Kiko's Kitchen", 'Street food', '3 visits'], ['saffronRoom', 'Saffron Yard', 'Indian grill', '2 visits']].map(([p, n, m, c]) => pcard({ p, name: n, meta: m, sub: `<span class="fn mu">${c}</span>`, w: 150, ratio: .8 })).join('')}</div>
  ${grp([
    li({ img: 'mercato', title: 'Mercato Verde', sub: 'Achieng saved it · garden table', chev: true, go: 'place' }),
    li({ img: 'ember', title: 'Ember & Ash', sub: 'New grill · 3 of you saved it', chev: true, go: 'place' }),
    li({ img: 'kanzi', title: 'Kanzi Rooftop', sub: 'Wanjiru: "next birthday?"', chev: true, go: 'place' }),
  ], { head: 'Try next · from your saves', cls: 'img-rows' })}
  ${grp([
    li({ img: 'lantern2', title: 'Lantern House', sub: 'Sat 22 Nov · 5 went · squared up', value: srcRating('4.5', ''), chev: true, go: 'booked' }),
    li({ img: 'kiko', title: "Kiko's Kitchen", sub: 'Fri 7 Nov · 4 went · KSh 950 each', value: srcRating('4.2', ''), chev: true, go: 'booked' }),
    li({ img: 'thornhill', title: 'Thornhill Gardens', sub: 'Sun 26 Oct · 5 went · brunch', value: srcRating('4.6', ''), chev: true, go: 'booked' }),
  ], { head: 'Past plans', cls: 'img-rows' })}
  ${grp([
    li({ lead: avStack(['Dev', 'Otieno', 'Halima'], 28), title: 'Office lunch gang', sub: '8 people · 6 plans · last Bean & Bloom', chev: true, go: 'crews' }),
    li({ lead: avStack(['Zara', 'Imani', 'Sami'], 28), title: 'Family Sundays', sub: '6 people · 9 plans · last Thornhill Gardens', chev: true, go: 'crews' }),
  ], { head: 'Other crews', cls: 'av-rows' })}
</div>${tabbar('plan')}${hbar()}`);
screen('crews-empty', { group: 'plan', name: 'Crews, empty: no crew yet' }, () => `
${plCrewsTop()}
<div class="main">
  ${plCrewsHead()}
  ${emptyState({ icon: 'users-three', title: 'No crews. Yet.', body: 'Plan twice with the same friends and Plansy keeps them as a crew. Their favourites and saves live here.', action: btn('Start a plan', { size: 'md', full: false, go: 'new-plan' }) })}
</div>${tabbar('plan')}${hbar()}`);
screen('crews-loading', { group: 'plan', name: 'Crews, loading' }, () => `
${plCrewsTop()}
<div class="main">
  ${plCrewsHead()}
  <div class="pad mt-6"><div class="row gap-1">${[1, 2, 3, 4, 5].map(() => '<span class="skel av pl-sk44"></span>').join('')}</div><div class="mt-3">${skeleton('text')}</div></div>
  <div class="mt-6">${skeleton('shelf', { n: 3, w: 150 })}</div>
  <div class="mt-6">${skeleton('row', { n: 3 })}</div>
</div>${tabbar('plan')}${hbar()}`);
screen('crews-error', { group: 'plan', name: "Crews, error: couldn't load" }, () => `
${plCrewsTop()}
<div class="main">
  ${plCrewsHead()}
  ${errorState({ title: "Couldn't load your crews", body: 'Your plans are safe. Pull down or try again.' })}
</div>${tabbar('plan')}${hbar()}`);

/* ================= Plan chat (Amani) ================= */
const plChatHead = () => `
${sbar()}<div class="pl-glass"></div>${nav({ back: 'plan-home', title: `<span class="pl-ct">${avStack(['Wanjiru', 'Kamau', 'Brian'], 24)}<span class="col"><b>${PL.title}</b><span>5 people · ${PL.day} · 8pm</span></span></span>`, collapses: false, right: gb('info') })}`;
const plSys = (t, icon = '', tone = '') => `<div class="pl-sys">${tag(`${icon ? IF(icon, tone) : ''}${t}`)}</div>`;
const plMsg = (who, inner, tilly = false, label = who) => `<div class="pl-msg">${tilly ? tillyAv(28) : av(who, 28)}<div class="grow"><div class="who ${tilly ? 'at' : ''}">${label}</div>${inner}</div></div>`;
const plChatComposer = () => composer({ placeholder: 'Message the crew', chips: [chip('Ask Tilly', { size: 'sm', icon: 'sparkle' }), chip('Poll', { size: 'sm', icon: 'chart-bar' }), chip('Running late', { size: 'sm', icon: 'clock' })] });
screen('plan-chat', { group: 'plan', name: 'Plan chat: Tilly card, a poll, system lines (Amani)' }, () => `
${plChatHead()}
<div class="pl-pin">${ph('saffron', { w: 36, h: 36, cls: 'pl-th36' })}<div class="grow"><div class="fn-em ell">Saffron Yard leads · 3 in</div><div class="cp mu">Picks close Fri 6pm</div></div>${btn('Vote', { kind: 'tinted', size: 'sm', full: false, go: 'vote-list' })}</div>
<div class="main no-tabs pl-chat"><div class="stack-3 pl-thread">
  ${plSys('Thu 5:10pm')}
  ${plSys('Amani started the plan · Dinner, Fri 8pm', 'calendar-plus')}
  ${plMsg('Tilly', kitCard(`<div class="sb">I picked 2 places that fit all 5 diets and everyone's budget.</div>
    ${[['saffron', 'Saffron Yard', 'KSh 2,400 · 10 to 21 min'], ['lantern', 'Lantern House', 'KSh 1,800 · 9 to 22 min']].map(([p, n, m]) => `<div class="pl-row" data-go="place">${ph(p, { w: 40, h: 40, cls: 'pl-th40' })}<div class="grow"><div class="fn-em">${n}</div><div class="cp mu">${m}</div></div>${I('caret-right', 'mu')}</div>`).join('')}`, { cls: 'pl-chatcard', pad: 'dense' }), true)}
  ${plSys('Wanjiru is in', 'check-circle', 'ok')}
  ${plMsg('Wanjiru', '<div class="bub-in">Saffron Yard. Their lamb chops are unreal.</div>')}
  ${plMsg('Kamau', kitCard(`<div class="fn-em">Start at 8:00 or 8:30?</div>
    <div class="pl-opt mine"><span class="fill pl-w60"></span>${IF('check-circle', 'pt')}<span class="grow">8:00pm</span><b class="tnum">3</b></div>
    <div class="pl-opt"><span class="fill pl-w40"></span><span class="grow">8:30pm</span><b class="tnum">2</b></div>
    <div class="cp mu mt-2">Poll closes 9pm tonight · counts only</div>`, { cls: 'pl-chatcard', pad: 'dense' }), false, 'Kamau · poll')}
  <div class="bub-out">8 it is. I'll book once picks close.</div>
  ${plSys('Picks close Fri 6pm · 1 still to vote', 'timer')}
</div></div>
${plChatComposer()}${hbar()}`);
screen('plan-chat-empty', { group: 'plan', name: 'Plan chat, empty: a new plan' }, () => `
${plChatHead()}
<div class="main no-tabs pl-chat"><div class="stack-3 pl-thread">
  ${plSys('Thu 5:10pm')}
  ${plSys('Amani started the plan · Dinner, Fri 8pm', 'calendar-plus')}
  ${emptyState({ icon: 'chat-circle-dots', title: 'Quiet so far', body: 'Say hi, start a poll, or ask Tilly for 2 places that fit everyone.' })}
</div></div>
${plChatComposer()}${hbar()}`);
screen('plan-chat-loading', { group: 'plan', name: 'Plan chat, loading' }, () => `
${plChatHead()}
<div class="main no-tabs pl-chat"><div class="stack-3 pl-thread">
  ${['62%', '48%', '70%'].map((w, i) => `<div class="row gap-2 ${i === 1 ? 'pl-me' : ''}">${i === 1 ? '' : '<span class="skel av pl-sk28"></span>'}<span class="skel pl-skb" style="width:${w}"></span></div>`).join('')}
</div></div>
${plChatComposer()}${hbar()}`);
screen('plan-chat-error', { group: 'plan', name: "Plan chat, error: a message didn't send" }, () => `
${plChatHead()}
<div class="main no-tabs pl-chat"><div class="stack-3 pl-thread">
  ${plSys('Thu 6:40pm')}
  ${plMsg('Wanjiru', '<div class="bub-in">Saffron Yard. Their lamb chops are unreal.</div>')}
  <div class="bub-out">8 it is. I'll book once picks close.</div>
  <div class="pl-fail">${statusText("Not sent · Tap to retry", { tone: 'er', icon: 'warning-circle' })}</div>
  ${offlineBar('Offline. Messages send when you reconnect.')}
</div></div>
${plChatComposer()}${hbar()}`);

/* ================= Invite states ================= */
screen('invite-empty', { group: 'plan', name: 'Invite, empty: first plan, no crews or recents' }, () => `
${sbar()}${nav({ back: 'new-plan', title: 'Invite', collapses: false, right: btn('Skip', { kind: 'plain', size: 'sm', full: false, go: 'plan-share' }) })}
<div class="main no-tabs">
  ${plTop()}${plInviteTop()}
  <div class="pad mt-4">${searchField({ placeholder: 'Name, number or @username' })}</div>
  ${emptyState({ icon: 'users-three', title: 'Your first crew starts here', body: 'Search a name or number, or drop a link in your WhatsApp group. No app needed to join.', action: btn('Share to WhatsApp', { kind: 'tinted', size: 'md', full: false, icon: 'whatsapp-logo' }) })}
</div>
${dock(btn('Send invites', { disabled: true }), 'Add at least 1 person, or share the link.')}${hbar()}`);
screen('invite-loading', { group: 'plan', name: 'Invite, loading crews and recents' }, () => `
${sbar()}${nav({ back: 'new-plan', title: 'Invite', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${plInviteTop()}
  <div class="pad mt-4">${searchField({ placeholder: 'Name, number or @username' })}</div>
  <div class="grp-h">Crews</div>${skeleton('row', { n: 2 })}
  <div class="grp-h">Recent</div>${skeleton('row', { n: 3 })}
</div>${hbar()}`);
screen('invite-error', { group: 'plan', name: "Invite, error: crews didn't load" }, () => `
${sbar()}${nav({ back: 'new-plan', title: 'Invite', collapses: false })}
<div class="main no-tabs">
  ${plTop()}${plInviteTop()}
  <div class="pad mt-4">${searchField({ placeholder: 'Name, number or @username' })}</div>
  ${errorState({ title: "Couldn't load your crews", body: 'Search and the WhatsApp link still work. People you add stay added.' })}
</div>${hbar()}`);

/* ================= Availability states ================= */
screen('availability-loading', { group: 'plan', name: 'Availability, loading' }, () => `
${sbar()}${nav({ back: 'plan-home', title: PL.title, collapses: false })}
<div class="main no-tabs">
  ${plTop()}
  <div class="pad">${kitCard(`<div class="row gap-3"><span class="skel th pl-sk56"></span><div class="grow">${skeleton('text')}</div></div>`)}</div>
  <div class="pad mt-6 stack-2">${[1, 2, 3].map(() => '<span class="skel pl-sk56 pl-wide"></span>').join('')}</div>
</div>${hbar()}`);
screen('availability-error', { group: 'plan', name: 'Availability, error: the plan was cancelled' }, () => `
${sbar()}${nav({ back: 'plans', title: PL.title, collapses: false })}
<div class="main no-tabs">
  ${plTop()}
  ${emptyState({ icon: 'calendar-x', title: 'Amani called this one off', body: 'Friday dinner was cancelled at 5:52pm. Nothing was booked or charged.', action: btn('See your plans', { kind: 'tinted', size: 'md', full: false, go: 'plans' }) })}
</div>${hbar()}`);
