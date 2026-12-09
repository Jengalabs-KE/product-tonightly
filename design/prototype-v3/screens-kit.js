/* Row 3.7: the kit, the Nairobi art set, light and dark, the switch in Me (F5, F6, T50). */
const ART = [
  ['rooftop', 'Rooftop bar at dusk', 'Rooftop bars, sundowners'],
  ['nyama-choma', 'Nyama choma', 'Grills, choma spots'],
  ['live-music', 'Live music', 'Bands, open mics, benga nights'],
  ['matatu-art', 'Matatu art', 'Lettering and stripes as pattern; bars, markets'],
  ['brunch', 'Weekend brunch', 'Cafés, chai, chapati'],
  ['garden', 'Garden restaurant', 'Karen and Lavington gardens'],
  ['dj-night', 'Late night', 'Clubs, DJ sets'],
  ['cover-jacaranda', 'Collection cover: jacaranda', 'Collections (sundowners, dates)'],
  ['cover-late-night', 'Collection cover: late night', 'Collections (after 11pm)'],
  ['empty-plans', 'Empty: no plans', 'Plans with nothing yet'],
  ['empty-search', 'Empty: no results', 'Search and map with nothing found'],
  ['empty-takes', 'Empty: no Takes', 'Takes with nothing yet'],
  ['offline', 'Offline', 'No connection'],
];

screen('kit', { t: 'Kit', row: '3.7', f: 'F5', d: 'Type, three button styles, chips, tags, cards and lists in one place. Apple-like: system type at Apple sizes, inset grouped lists, one filled button.' }, () => phone(`
  ${navBar('Kit', { back: 'me' })}
  <div class="pad"><p class="dsp">Everyone's in.</p><p class="t1 mt-2">Title 1</p><p class="t2 mt-1">Title 2</p><p class="hl mt-1">Headline 17</p><p class="sbd t-2 mt-1">Body 15, second lines and reasons</p><p class="fn mu mt-1">Footnote 13 · Caption 12 is the floor</p></div>
  <div class="pad sec"><div class="col" style="gap:8px">${btn('Filled: the one main action', { go: 'today' })}${btn('Tinted: second actions', { kind: 'tint', go: 'today' })}${btn('Plain: third actions', { kind: 'plain', go: 'today' })}</div></div>
  <div class="sec">${chips([chip('Tonight', { on: true }), chip('Open now', { icon: 'clock' }), chip('Under 2 km'), chip('KES', { down: true })])}</div>
  <div class="pad mt-3 row wrap">${tag('Live slot', 'ok')} ${tag('Asked venue', 'pri')} ${tag('Typical hours only')} ${tag('Tilly', 'tilly', 'sparkle')} ${tag('Few left (seller said)', 'wn')}</div>
  <div class="sec">${grp([li({ t: 'Appearance', val: 'System', chev: true, lead: tile('primary-fill', 'moon'), go: 'me-theme' }), li({ t: 'Low data', sw: true, lead: tile('switch-on', 'data') })], 'Inset grouped list')}</div>
  <div class="sec">${sh('Card with match score and reason')}<div class="shelf">${placeCard(P.mlima)}${placeCard(P.moto)}</div></div>
  <div class="pad sec mt-8 fn mu">Rules kept from v2 (KIT.md): tokens only, one filled button per screen, three button styles, one tag per card. Changes for v3 are listed in the README.</div>
`, { scroll: 0 }));

screen('art', { t: 'Art set', row: '3.7', f: 'F6', d: 'The Nairobi art set, drawn for Plansy as flat SVG in art/. It stands in for photos, and covers collections and empty states.' }, () => phone(`
  ${navBar('Nairobi art set', { back: 'me' })}
  <div class="pad fn t-2">Flat shapes, the logo's circle and stem, a dusk palette: night blue, Cobalt, Jacaranda and lamp amber for light only. No people's faces, no brands, no copied artwork. Each file is under 4 KB.</div>
  <div class="pad mt-4 tiles">${ART.map(([k, n, u]) => `<div class="tile art-t"><img src="${artSrc(k)}" alt=""><div><div class="lb ell">${n}</div><div class="cp mu ell">${u}</div></div></div>`).join('')}</div>
`, { scroll: 0 }));

screen('me', { t: 'Me', row: '3.7', f: 'F5, F4', d: 'Me, with Appearance (follows the phone by default) and Low data near the top.' }, () => phone(`
  ${largeTitle('Me', gb('share'))}
  <x-a class="row pad" data-go="profile-takes" style="gap:12px;padding-top:4px;padding-bottom:4px">${av('Amani K', 'lg')}<span class="grow"><span class="hl">Amani K</span><br><span class="fn mu">12 places visited · 4 Takes</span></span>${ic('chevR', 'sm')}</x-a>
  <div class="sec">${grp([
    li({ t: 'Want to go', val: '9', chev: true, lead: tile('primary-fill', 'save'), go: 'today-2' }),
    li({ t: 'Visited', val: '12', chev: true, lead: tile('switch-on', 'check'), go: 'today-2' }),
    li({ t: 'Your Takes', val: '4', chev: true, lead: tile('warning', 'star'), go: 'takes' }),
    MODE === 'friend' ? '' : li({ t: 'Groups', val: '3', chev: true, lead: tile('accent', 'users'), go: 'groups' }),
  ].filter(Boolean))}</div>
  <div class="sec">${grp([
    li({ t: 'Appearance', val: 'System', chev: true, lead: tile('text-muted', 'moon'), go: 'me-theme' }),
    li({ t: 'Low data', s: 'No photos until you tap; art stays', sw: false, lead: tile('text-muted', 'data'), go: 'me-theme' }),
    li({ t: 'Taste and food needs', chev: true, lead: tile('text-muted', 'leaf'), go: 'taste' }),
    li({ t: 'Privacy and consents', chev: true, lead: tile('text-muted', 'lock'), go: 'privacy' }),
  ], 'Settings')}</div>
  <div class="sec">${grp([li({ t: 'Kit', chev: true, go: 'kit' }), li({ t: 'Nairobi art set', chev: true, go: 'art' })], 'Design (prototype only)')}</div>
`, { tab: 'me' }));

screen('me-theme', { t: 'Appearance', row: '3.7', f: 'F5, T50', d: 'System, Light or Dark. System follows the phone. Low data turns photos off and keeps the art (under 4 KB each).' }, () => phone(`
  ${navBar('Appearance', { back: 'me' })}
  <div class="pad mt-2"><div class="tiles c3">
    ${['System', 'Light', 'Dark'].map((n, i) => `<x-a class="tile center ${i === 0 ? 'on' : ''}"${go('me')} style="padding:10px">${i === 0 ? `<span class="badge">${ic('check')}</span>` : ''}<div style="height:96px;border-radius:10px;overflow:hidden;display:flex">${i !== 2 ? `<div style="flex:1;background:var(--color-neutral-paper);padding:8px"><div style="height:8px;width:60%;border-radius:4px;background:var(--color-neutral-line)"></div><div style="height:34px;border-radius:6px;margin-top:6px;background:var(--color-brand-cobalt-100)"></div></div>` : ''}${i !== 1 ? `<div style="flex:1;background:var(--color-neutral-grey-950);padding:8px"><div style="height:8px;width:60%;border-radius:4px;background:var(--color-neutral-grey-700)"></div><div style="height:34px;border-radius:6px;margin-top:6px;background:var(--color-neutral-grey-800)"></div></div>` : ''}</div><div class="lb mt-2">${n}</div></x-a>`).join('')}
  </div></div>
  <div class="gf" style="padding-left:16px">System follows the phone's own light or dark setting. Dark is grey, never black.</div>
  <div class="sec">${grp([li({ t: 'Low data', s: 'Photos load only when you tap them. Art and lists stay. First screen stays under 300 KB.', sw: true }), li({ t: 'Lists kept for offline', val: 'Last 24 h', chev: true })], 'Data')}</div>
  <div class="sec">${grp([li({ t: 'Reduce motion', s: 'Follows the phone', sw: false })], 'Motion')}</div>
`));
