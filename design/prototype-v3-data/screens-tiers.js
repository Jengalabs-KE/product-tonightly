/* Plan 19, row B2: free and paid tiers. What a free user sees near and at the Tilly limit and the group-size limit,
   the plan comparison, the upgrade screen and its one end, "Payment is not open yet". Every limit and price is an
   example until Nilay answers the B2 decision row (task pbb1). No payment screen: paying by M-Pesa is row B3. */
const EX = '<span class="tag">Example</span>';
/* Examples only. Follows option B of the B2 decision row: a limit is on how many people Tilly reminds in a plan, never on who joins, votes or decides. */
const LIM = { tilly: 10, remind: 15, plusTilly: 60, plusRemind: 40 };

screen('plans', { t: 'Plans', row: 'B2', f: 'Plans tab', d: 'The plans list, so the tab bar has a home. Starting a plan is never limited.' }, () => phone(`
  ${largeTitle('Plans', gb('plus', { go: 'plan-people-near' }))}
  <div class="grp">${li({ t: 'Friday choma night', s: '15 people · pitching till 6pm', lead: `<span class="art" style="width:44px;height:44px;border-radius:10px;flex:none">${artImg('nyama-choma')}</span>`, chev: true, go: 'plan-people-near' })}${li({ t: 'Saturday brunch', s: 'Decided: Chai na Chapo', lead: `<span class="art" style="width:44px;height:44px;border-radius:10px;flex:none">${artImg('brunch')}</span>`, val: 'Done' })}</div>
  <div class="pad mt-4">${btn('New plan', { icon: 'plus', go: 'plan-people-near' })}</div>`, { tab: 'plans' }));

screen('plan-people-near', { t: 'Group size, nearly at the limit', row: 'B2', f: 'B2 group limit, near', d: 'Adding people: a quiet line says Tilly reminds up to 15 people on a free plan. 15 are added. Everyone still joins and votes; nothing is blocked.' }, () => phone(`
  ${navBar('Add people', { back: 'plans', right: `<x-a class="fn-em" data-go="plans">Done</x-a>` })}
  <div class="pad"><x-a class="search">${ic('search', 'sm')}Name or number</x-a></div>
  <div class="pad mt-3 row" style="gap:6px"><span class="fn mu grow">15 added · Tilly reminds up to ${LIM.remind} on a free plan</span>${EX}</div>
  <div class="grp mt-2">${PEOPLE.slice(0, 5).map(n => li({ t: n, lead: av(n), right: ck(true) })).join('')}${li({ t: 'Faith C', lead: av('Faith C'), right: ck(false), go: 'plan-people-limit' })}</div>`, {}));

screen('plan-people-limit', { t: 'Group size, at the limit', row: 'B2', f: 'B2 group limit, at', d: 'The 16th person: they join, see the plan and vote like everyone. Tilly does not send them reminders; the organiser shares the link. Plus is offered, not forced.' }, () => phone(`
  ${navBar('Add people', { back: 'plans' })}<div class="pad sbd mu">16 people in this plan. Tilly reminds the first 15.</div>`, {
  over: sheet(`<div class="pad"><div class="row">${EX}</div><div class="t2 mt-2">Faith is the 16th person</div>
  <p class="sbd">Faith joins and votes like everyone else. On a free plan Tilly sends reminders to the first ${LIM.remind} people, so share the plan link with Faith yourself. The plan decides as normal.</p>
  <div class="mt-3">${btn('Add Faith', { go: 'plans' })}</div>${btn(`Let Tilly remind up to ${LIM.plusRemind} with Plus`, { kind: 'plain', go: 'plus-compare' })}</div>`, { back: 'plan-people-near' }),
}));

const tillyChat = (left, at) => `${navBar('Tilly', { back: 'plans' })}
  <div class="pad col" style="gap:10px">
    <div class="card" style="align-self:flex-end;max-width:80%;background:var(--primary-fill)">Somewhere with live music in Westlands for 6 on Friday?</div>
    <div class="card" style="max-width:85%">${tag('Tilly', 'tilly', 'sparkle')}<p class="sbd mt-2" style="margin:0">Sauti Lounge has a benga set at 9pm and tables for 6. Mlima Rooftop is quieter. Want me to add both to Friday choma night?</p></div>
  </div>
  <div class="pad mt-3 row" style="gap:6px"><span class="fn ${at ? '' : 'mu'} grow">${at ? 'No asks left today' : `${left} asks left today`}</span>${EX}</div>`;
screen('tilly-near', { t: 'Tilly, near the daily limit', row: 'B2', f: 'B2 Tilly limit, near', d: 'Two asks left today: a quiet line above the box. Answers are not cut short.' }, () => phone(tillyChat(2, false), {
  dock: `<div class="pad row" style="gap:8px"><x-a class="search grow">Ask Tilly</x-a>${gb('send', { go: 'tilly-limit' })}</div>` }));
screen('tilly-limit', { t: 'Tilly, at the daily limit', row: 'B2', f: 'B2 Tilly limit, at', d: 'Today’s asks are used. Plans still work: vote, decide, invite, book by tap. Asks come back at midnight. Plus offered.' }, () => phone(tillyChat(0, true), {
  over: sheet(`<div class="pad"><div class="row">${EX}</div><div class="t2 mt-2">You’ve used today’s ${LIM.tilly} asks</div>
  <p class="sbd">Tilly answers again from midnight. Your plans keep working: voting, deciding, inviting and Book by tap don’t use asks.</p>
  <div class="mt-3">${btn(`Get ${LIM.plusTilly} asks a day with Plus`, { go: 'plus-compare' })}</div>${btn('Back to my plan', { kind: 'plain', go: 'plans' })}</div>`, { back: 'tilly-near' }),
}));

const cmpRow = (t, a, b, c) => `<div class="row" style="padding:10px 16px;border-top:.5px solid var(--hair);gap:8px"><span class="grow sbd">${t}</span><span class="fn" style="width:58px;text-align:center">${a}</span><span class="fn" style="width:58px;text-align:center">${b}</span><span class="fn" style="width:58px;text-align:center">${c}</span></div>`;
screen('plus-compare', { t: 'Compare plans', row: 'B2', f: 'B2 comparison', d: 'Free, Plus and Plus Group side by side; every number marked Example. Free keeps plans, the full group flow and Explore; a limit never stops anyone joining or voting.' }, () => phone(`
  ${navBar('Plansy plans', { back: 'me-plus', close: true })}
  <div class="pad row">${EX}<span class="cp mu" style="margin-left:6px">Prices and limits are examples, not decided yet</span></div>
  <div class="card mt-3" style="margin:12px 16px;padding:0">
  <div class="row" style="padding:12px 16px;gap:8px"><span class="grow"></span>${['Free', 'Plus', 'Group'].map(h => `<b class="fn" style="width:58px;text-align:center">${h}</b>`).join('')}</div>
  ${cmpRow('Price a month', 'KES 0', 'KES 299', 'KES 799')}${cmpRow('Plans, voting, deciding', 'Yes', 'Yes', 'Yes')}${cmpRow('Explore and trending', 'Yes', 'Yes', 'Yes')}${cmpRow('Tilly asks a day', LIM.tilly, LIM.plusTilly, LIM.plusTilly)}${cmpRow('Tilly reminds, people in a plan', LIM.remind, LIM.plusRemind, LIM.plusRemind)}${cmpRow('Priority booking', '—', 'Yes', 'Yes')}${cmpRow('Promoted cards', 'Some', 'None', 'None')}${cmpRow('Perks for your crew', '—', '—', 'Yes')}</div>
  <div class="pad cp mu">Ratings, the order of places and Tilly’s picks are the same on every plan. Money never buys a better score.</div>
  <div class="pad mt-3">${btn('Choose Plus', { go: 'plus-upgrade' })}</div>`, {}));
screen('plus-upgrade', { t: 'Upgrade to Plus', row: 'B2', f: 'B2 upgrade screen', d: 'Monthly or yearly, what you get, and Continue. It ends at “Payment is not open yet”; no payment screen (B3 designs paying).' }, () => phone(`
  ${navBar('Plansy Plus', { back: 'plus-compare' })}
  <div class="pad"><div class="row">${EX}</div><h1 class="t1 mt-2">More Tilly, bigger plans</h1></div>
  <div class="pad col mt-3" style="gap:10px">${[['Monthly', 'KES 299 a month', true], ['Yearly', 'KES 2,500 a year · about 2 months free', false]].map(([t, s, on]) => `<x-a class="card row" style="gap:12px;${on ? 'box-shadow:0 0 0 2px var(--primary)' : ''}">${rad(on)}<span class="grow"><b class="hl">${t}</b><br><span class="fn mu">${s}</span></span></x-a>`).join('')}</div>
  <div class="mt-4">${grp([li({ t: `${LIM.plusTilly} Tilly asks a day`, lead: tile('primary-fill', 'sparkle') }), li({ t: `Tilly reminds up to ${LIM.plusRemind} people in a plan`, lead: tile('primary-fill', 'users') }), li({ t: 'Priority booking on busy nights', lead: tile('primary-fill', 'bolt') }), li({ t: 'No promoted cards', lead: tile('primary-fill', 'ban') })])}</div>
  <div class="pad cp mu mt-2">It doesn’t renew by itself. You can stay on Free and keep every plan.</div>
  <div class="pad mt-3">${btn('Continue', { go: 'plus-not-open' })}</div>`, {}));
screen('plus-not-open', { t: 'Payment is not open yet', row: 'B2', f: 'B2 end of the upgrade', d: 'The one end of every upgrade tap. No money, no number asked, no payment state. Paying by M-Pesa is row B3 (design in docs/product/23).' }, () => phone(`
  ${navBar('', { back: 'plus-upgrade', close: true })}
  <div class="pad mt-4">${empty('empty-plans', 'Payment is not open yet', 'Plus isn’t on sale yet. Nothing has been charged. We can tell you in the app when it opens.')}</div>
  <div class="pad">${btn('Tell me when it opens', { go: 'me-plus' })}</div><div class="pad">${btn('Back to Plansy', { kind: 'plain', go: 'today' })}</div>`, {}));

screen('me', { t: 'Me', row: 'B2', f: 'Me', d: 'Me with the plan row (Free) and Low data. The way into Plansy Plus from settings.' }, () => phone(`
  ${largeTitle('Me')}
  <div class="pad row" style="gap:12px">${av('Amani K', 'lg')}<span class="grow"><b class="hl">Amani K</b><br><span class="fn mu">Westlands</span></span></div>
  <div class="mt-4">${grp([li({ t: 'Plansy plan', val: 'Free', lead: tile('primary-fill', 'sparkle'), chev: true, go: 'me-plus' }), li({ t: 'Low data', s: 'Photos load when tapped', lead: tile('primary-fill', 'data'), sw: false, go: 'low-data' }), li({ t: 'Where the data comes from', lead: tile('primary-fill', 'info'), chev: true, go: 'sources' })])}</div>`, { tab: 'me' }));
screen('me-plus', { t: 'Plansy plan, free user', row: 'B2', f: 'B2 settings', d: 'What the free plan gives and today’s use, with the comparison one tap away.' }, () => phone(`
  ${navBar('Plansy plan', { back: 'me' })}
  <div class="pad"><b class="t2">Free</b> ${EX}</div>
  <div class="mt-3">${grp([li({ t: 'Tilly asks today', val: `8 of ${LIM.tilly}` }), li({ t: 'Tilly reminds people in a plan', val: `Up to ${LIM.remind}` }), li({ t: 'Plans, voting, Explore', val: 'Unlimited' })], 'Your plan', 'Asks come back at midnight, Nairobi time.')}</div>
  <div class="pad mt-3">${btn('Compare plans', { kind: 'tint', go: 'plus-compare' })}</div>`, {}));
screen('activity', { t: 'Activity', row: 'B2', f: 'Activity tab', d: 'Notifications, so the tab bar has a home; includes a gentle limit note, never a sales push.' }, () => phone(`
  ${largeTitle('Activity')}
  <div class="grp">${li({ t: 'Benga Thursday is tonight', s: 'Sauti Lounge · 9pm', lead: tile('primary-fill', 'music'), chev: true, go: 'event' })}${li({ t: 'Mlima Rooftop changed its hours', s: 'Now open till 1am on Thursdays · checked 8 Dec', lead: tile('primary-fill', 'clock'), chev: true, go: 'place' })}${li({ t: 'Tilly’s asks are back', s: 'You have 10 for today (example)', lead: tile('primary-fill', 'sparkle'), chev: true, go: 'tilly-near' })}</div>`, { tab: 'activity' }));
