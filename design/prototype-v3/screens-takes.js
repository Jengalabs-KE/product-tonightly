/* Row 3.8: Takes, with the same ideas as Today and Explore: art, a reason, vibe tags, a dish, quick reactions (F22, T26, T31).
   P0's own review (0.5) is not in the repo, so nothing from it is drawn here. */
const reacts = (on) => `<div class="row mt-3" style="gap:6px">${[['thumb', 'Agree', 8], ['save', 'Want to go', 5], ['bolt', 'Useful', 3]].map(([i, l, n], k) => `<x-a class="chip sm ${k === on ? 'on' : ''}" data-go="takes">${ic(i)}${l} <span class="tnum">${n + (k === on ? 1 : 0)}</span></x-a>`).join('')}</div>`;
const takeCard = (who, p, stars, text, vibes, dish, on) => `<div class="card"><div class="row" style="gap:10px">${av(who)}<span class="grow"><span class="fn-em">${who.split(' ')[0]}</span> <span class="fn mu">at</span> <x-a class="fn-em pt" data-go="place">${p.n}</x-a><br><span class="cp mu">2 days ago · ${p.a}</span></span><span class="row" style="gap:1px;color:var(--rating)">${ic('star', 'sm').repeat(stars)}</span></div>
  <x-a data-go="place" style="display:block" class="mt-3"><div class="art" style="height:150px">${artImg(p.art)}<span class="tl">${tag('Stand-in art', 'glass')}</span></div></x-a>
  <p class="sbd" style="margin:10px 0 0">${text}</p><div class="row wrap mt-2" style="gap:6px">${dish ? `<span class="fn-em row" style="gap:4px">${ic('dish', 'sm')}${dish}</span>` : ''}${vibes.map(v => `<span class="fn mu">#${v}</span>`).join(' ')}</div>${reacts(on)}</div>`;

screen('activity', { t: 'Activity', row: '3.8', f: 'F22, T34', d: 'Needs you first: a plan to join, a vote closing, a Take to leave after last night.' }, () => phone(`
  ${largeTitle('Activity')}
  ${grp([
    li({ t: 'Amani invited you: Friday choma night', s: 'Join and pitch by 6pm', lead: tile('primary-fill', 'users'), chev: true, go: 'join' }),
    li({ t: 'Voting closes at 7pm', s: 'Friday choma night · Moto Choma Garden is ahead', lead: tile('accent', 'timer'), chev: true, go: 'vote-open' }),
    li({ t: 'Voting closes at noon', s: 'Work Friday lunch · 3 people', lead: tile('accent', 'timer'), chev: true, go: 'vote-open-3' }),
    li({ t: 'Voting closes Sat 9pm', s: 'Choma Sundays · 12 people', lead: tile('accent', 'timer'), chev: true, go: 'vote-open-12' }),
    li({ t: 'Still coming tonight?', s: 'Friday choma night · tonight 8pm', lead: tile('switch-on', 'clock'), chev: true, go: 'still-coming' }),
    li({ t: 'How was Moto Choma Garden?', s: 'Leave a Take: 20 seconds', lead: tile('warning', 'star'), chev: true, go: 'take-new' })], 'Needs you')}
  <div class="sec">${grp([
    li({ t: 'Zawadi reacted “Useful” to your Take', s: 'Sauti Lounge · yesterday', lead: av('Zawadi N'), go: 'takes' }),
    li({ t: 'A table freed up at Mlima Rooftop', s: 'Fri 8pm for 6 · you asked to be told', lead: tile('switch-on', 'bell'), go: 'place' }),
    li({ t: 'Saturday brunch is on', s: 'Chai na Chapo · 4 going', lead: tile('switch-on', 'check'), go: 'decided' })], 'Earlier')}</div>`, { tab: 'activity' }));

screen('takes', { t: 'Takes', row: '3.8', f: 'F22, T26, T31', d: 'Takes as a feed: art or photo, stars, a dish, vibe tags and quick reactions. Friends first; Near you second.' }, () => phone(`
  ${navBar('Takes', { back: 'today', right: gb('plus', { go: 'take-new' }) })}
  <div class="pad">${seg([['Friends', 'takes'], ['Near you', 'takes'], ['Yours', 'profile-takes']], 0)}</div>
  <div class="mt-3">${chips(['Live music', 'Choma', 'Rooftop', 'Dates', 'Cheap'].map(v => chip(v, { sm: true, line: true, go: 'explore-filtered' })))}</div>
  <div class="pad mt-4 col" style="gap:12px">
    ${takeCard('Zawadi N', P.sauti, 5, 'The benga band was so good. Get there by 9 for a seat. Loud, in a good way.', ['livemusic', 'loud'], 'Pilau', 0)}
    ${takeCard('Kip R', P.moto, 4, 'Huge platters, fast service. Ask for the kachumbari on the side.', ['groups', 'choma'], 'Mbuzi choma', -1)}
  </div>`, { tab: 'me' }));

screen('take-new', { t: 'Leave a Take', row: '3.8', f: 'F22, T26, T31', d: 'Twenty seconds: stars, vibe tags, a dish, a few words. A photo is optional and never of people without their yes.' }, () => phone(`
  ${navBar('Your Take', { back: 'activity', close: true })}
  <div class="pad row" style="gap:12px"><span class="art" style="width:56px;height:56px;border-radius:12px;flex:none">${artImg('nyama-choma')}</span><span><span class="hl">Moto Choma Garden</span><br><span class="fn mu">Last night · with Uni crew</span></span></div>
  <div class="pad mt-6 center"><div class="stars" style="justify-content:center">${ic('star').repeat(4)}<span class="off">${ic('star')}</span></div><div class="fn mu mt-2">Really good</div></div>
  <div class="pad mt-6"><div class="fn-em">Vibe</div></div><div class="mt-2">${chips(['Loud', 'Chill', 'Good for groups', 'Dates', 'Fast service', 'Slow service', 'Cheap'].map((v, i) => chip(v, { on: [0, 2, 4].includes(i), sm: true })), true)}</div>
  <div class="mt-4">${grp([li({ t: 'Tag a dish', val: 'Mbuzi choma', chev: true, lead: tile('warning', 'dish'), go: 'take-dish' }), li({ t: 'Add a photo', s: 'Optional · no faces without their yes', chev: true, lead: tile('text-muted', 'plus') })])}</div>
  <div class="pad mt-4"><div class="field multi"><span>Huge platters, fast service. Ask for the kachumbari on the side.</span></div></div>`, { white: true, dock: btn('Post Take', { go: 'take-posted' }) }));

screen('take-dish', { t: 'Tag a dish', row: '3.8', f: 'T31', d: 'Pick what you had from what others tagged, or type it. Tagged dishes build the place’s Popular here strip.' }, () => phone(`
  ${navBar('Tag a dish', { back: 'take-new', right: btn('Done', { kind: 'plain', size: 'sm', go: 'take-new' }) })}
  <div class="pad"><div class="search">${ic('search', 'sm')}What did you have?</div></div>
  <div class="sec">${grp([li({ t: 'Mbuzi choma', s: 'Tagged in 21 Takes', tick: true, go: 'take-new' }), li({ t: 'Kuku choma', s: 'Tagged in 12 Takes', go: 'take-new' }), li({ t: 'Ugali and sukuma', s: 'Tagged in 9 Takes', go: 'take-new' }), li({ t: 'Kachumbari', s: 'Tagged in 6 Takes', go: 'take-new' })], 'Popular here')}</div>
  <div class="sec">${grp([li({ t: 'Add “Tusker-battered fish”', s: 'Type your own (made-up example)', lead: tile('primary-fill', 'plus'), go: 'take-new' })])}</div>`));

const MOTO_TAKES = `<div class="card"><div class="row">${av('Amani K')}<span class="grow"><span class="fn-em">Amani</span> <span class="fn mu">· just now</span></span><span class="row" style="gap:2px;color:var(--rating)">${ic('star', 'sm').repeat(4)}</span></div><p class="sbd mt-2" style="margin-bottom:0">Huge platters, fast service. Ask for the kachumbari on the side.</p><div class="row mt-2">${tag('Mbuzi choma', '', 'dish')}<span class="grow"></span><span class="fn mu">#loud #goodforgroups #fastservice</span></div></div>
  <div class="card"><div class="row">${av('Kip R')}<span class="grow"><span class="fn-em">Kip</span> <span class="fn mu">· 2 days ago</span></span><span class="row" style="gap:2px;color:var(--rating)">${ic('star', 'sm').repeat(4)}</span></div><p class="sbd mt-2" style="margin-bottom:0">Huge platters, fast service. Ask for the kachumbari on the side.</p><div class="row mt-2">${tag('Mbuzi choma', '', 'dish')}<span class="grow"></span><span class="fn mu row" style="gap:4px">${ic('heart', 'sm')}8</span></div></div>`;
const motoPage = () => placeBody(P.moto, {
  popular: [['Mbuzi choma', '22 Takes', 'grill'], ['Kuku choma', '12 Takes', 'grill'], ['Ugali and sukuma', '9 Takes', 'dish']],
  takes: MOTO_TAKES, allTakes: 'All 25', hours: '11am–midnight', address: 'Ngong Road, a made-up spot, Kilimani', noEvents: true,
  vibes: ['Choma', 'Good for groups', 'Loud', 'Fast service'], bookTxt: 'You asked the venue for 6 at 8pm. No answer yet.' });
screen('take-posted', { t: 'Take posted', row: '3.8', f: 'F22, T31', d: 'Back on Moto Choma Garden’s page: your Take is first, and Mbuzi choma now counts 22 Takes in Popular here. Undo for 10 seconds.' }, () => phone(motoPage(), {
  notop: true, scroll: 560, title: 'Moto Choma Garden', over:`<div class="toast">${ic('check', 'sm')}<span class="grow"><b>Your Take is up.</b> Friends see it in Takes.</span><x-a class="pt fn-em" data-go="take-new">Undo</x-a></div>`
}));

screen('takes-empty', { t: 'Takes, empty', row: '3.8', f: 'F22', d: 'No Takes yet: a short reason to write the first one.' }, () => phone(`
  ${navBar('Takes', { back: 'today' })}
  <div class="pad">${seg([['Friends', 'takes'], ['Near you', 'takes'], ['Yours', 'profile-takes']], 0)}</div>
  ${empty('empty-takes', 'No Takes from friends yet', 'After a night out, a Take takes 20 seconds and helps your crew pick next time.', btn('Leave a Take', { go: 'take-new' }))}`, { tab: 'me' }));

screen('profile-takes', { t: 'Your Takes', row: '3.8', f: 'F22', d: 'Your Takes, newest first, with reactions; edit or delete any of them.' }, () => phone(`
  ${navBar('Your Takes', { back: 'me' })}
  <div class="pad">${seg([['Friends', 'takes'], ['Near you', 'takes'], ['Yours', 'profile-takes']], 2)}</div>
  <div class="pad mt-4 col" style="gap:12px">${takeCard('Amani K', P.sauti, 5, 'Best live band night in Westlands. Gets full after 10.', ['livemusic'], 'Dawa cocktail', 2)}</div>
  <div class="pad mt-3 fn"><x-a class="pt" data-go="takes-empty">What a new person sees</x-a></div>`, { tab: 'me' }));
