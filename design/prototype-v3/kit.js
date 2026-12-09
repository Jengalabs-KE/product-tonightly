/* Plansy prototype v3: shared parts and made-up data.
   Every person, venue, event, price and count here is made up. Art is the v3 Nairobi set in art/. */
const SCREENS = {};
const ORDER = [];
function screen(id, meta, fn) { SCREENS[id] = Object.assign({ id, fn }, meta); ORDER.push(id); }
/* Who is using the phone (pr3a fix2). '' is Amani, the organiser. 'guest' is a person with no account. 'friend' is someone Amani invited.
   The mode travels with every tap (app.js), and go() sends a link meant for Amani's screen to that person's own screen. */
let MODE = '';
const ROUTE = {
  guest: { today: 'today-guest', plans: 'guest-plans', activity: 'guest-activity', me: 'no-account-me', place: 'place-guest', 'plan-join': 'no-account-plan', join: 'guest-join',
    'add-to-plan': 'account-ask', 'book-tilly': 'account-ask', 'new-plan': 'account-ask', 'plans-empty': 'guest-plans', groups: 'no-account-me', 'take-new': 'account-ask', taste: 'account-ask' },
  friend: { today: 'today-friend', plans: 'friend-plans', activity: 'friend-activity', 'plan-join': 'plan-join-friend', 'plan-join-2': 'plan-join-friend', 'plan-tonight': 'still-coming',
    resize: 'still-coming', 'plan-calloff-ask': 'still-coming', 'vote-open': 'vote-open-friend', 'vote-list': 'vote-list-friend', 'vote-ended': 'vote-list-friend', 'vote-none': 'vote-list-friend',
    decided: 'decided-friend', 'book-entry-note': 'decided-friend', 'new-plan': 'friend-plans', groups: 'friend-plans', 'plans-empty': 'friend-plans', 'pitch-search': 'pitch-search-friend' },
};
const to = id => (MODE && ROUTE[MODE] && ROUTE[MODE][id]) || id;
let LOC = false; // true only on screens drawn after the person allowed location: distances show, otherwise areas only
const asLocated = f => () => { LOC = true; try { return f(); } finally { LOC = false; } };
const dist = p => (LOC ? ` · ${p.km}` : '');

/* ---------- icons: drawn here (24 grid, 1.8 stroke), no icon font, works offline ---------- */
const IC = {
  house: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.4 3-5 6-5s5.4 1.6 6 5"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14c2.6 0 4.4 1.4 5 4"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r=".8"/><circle cx="4" cy="12" r=".8"/><circle cx="4" cy="18" r=".8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevR: '<path d="M9 5l7 7-7 7"/>',
  chevL: '<path d="M15 5l-7 7 7 7"/>',
  chevD: '<path d="M6 9l6 6 6-6"/>',
  updown: '<path d="M8 9l4-4 4 4M8 15l4 4 4-4"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" fill="currentColor"/>',
  starO: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  heartF: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="currentColor"/>',
  save: '<path d="M6 4h12v17l-6-4-6 4z"/>',
  saveF: '<path d="M6 4h12v17l-6-4-6 4z" fill="currentColor"/>',
  share: '<path d="M12 15V3M7.5 7.5L12 3l4.5 4.5"/><path d="M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  flame: '<path d="M12 21c-4 0-6.5-2.6-6.5-6.2 0-3.6 3-5.6 3.5-9.3 2.5 1.6 3.5 3.8 3.5 5.5 1-.6 1.6-1.8 1.8-3 2 1.6 4.2 4 4.2 6.8 0 3.6-2.5 6.2-6.5 6.2z"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  wifiOff: '<path d="M3 3l18 18"/><path d="M8.5 13.5a5 5 0 0 1 6 0M5 10a10 10 0 0 1 4-2.2M19 10a10 10 0 0 0-5.5-2.6"/><circle cx="12" cy="18" r="1" fill="currentColor"/>',
  wifi: '<path d="M5 10a10 10 0 0 1 14 0M8.5 13.5a5 5 0 0 1 7 0"/><circle cx="12" cy="17.5" r="1" fill="currentColor"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  cards: '<rect x="6" y="3.5" width="12" height="17" rx="2.5"/><path d="M3.5 7v10M20.5 7v10"/>',
  send: '<path d="M4 12l16-8-6 17-3-7z"/><path d="M11 14l9-10"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  ticket: '<path d="M3.5 8a2 2 0 0 0 0 4v4h17v-4a2 2 0 0 1 0-4V4h-17z" transform="translate(0 2)"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  cup: '<path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/>',
  dots: '<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.5" r=".9" fill="currentColor"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v5h-5"/>',
  leaf: '<path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19l8-8"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M16 12.5h2"/><path d="M3 9h18"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/>',
  grill: '<path d="M4 10h16a8 8 0 0 1-16 0z"/><path d="M8 18l-2 3M16 18l2 3M8 6.5q-1-1.5 0-3M12 6.5q-1-1.5 0-3M16 6.5q-1-1.5 0-3"/>',
  glass: '<path d="M6 4h12l-6 8z"/><path d="M12 12v8M8.5 20.5h7"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  key: '<circle cx="8" cy="14" r="4"/><path d="M11 11l9-9M16 6l2 2"/>',
  hand: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7c-3 0-4.5-2-6-4l-1.8-3a1.5 1.5 0 0 1 2.6-1.5L8 15"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  locate: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
  data: '<path d="M4 18V14M9 18V10M14 18V6M19 18V3"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0"/><circle cx="9" cy="10" r=".9" fill="currentColor"/><circle cx="15" cy="10" r=".9" fill="currentColor"/>',
  dish: '<path d="M3 15h18M5 15a7 7 0 0 1 14 0M12 6V4.5"/><path d="M4 18h16"/>',
  thumb: '<path d="M7 11v9H4v-9zM7 11l4-7c1.5 0 2.5 1 2 3l-1 3.5h6a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 16.8 20H7"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  arrowR: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>',
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n] || IC.info}</svg>`;

/* ---------- small parts ---------- */
const go = id => id ? ` data-go="${to(id)}"` : '';
const btn = (label, o = {}) => `<x-a class="btn ${o.kind || 'fill'} ${o.size || ''} ${o.auto ? 'auto' : ''} ${o.cls || ''}"${go(o.go)}>${o.icon ? ic(o.icon) : ''}${label}</x-a>`;
const chip = (label, o = {}) => `<x-a class="chip ${o.on ? 'on' : ''} ${o.sm ? 'sm' : ''} ${o.line ? 'line' : ''} ${o.glass ? 'glass' : ''}"${go(o.go)}>${o.icon ? ic(o.icon) : ''}${label}${o.down ? ic('chevD', 'sm') : ''}</x-a>`;
const chips = (items, wrap) => `<div class="chips ${wrap ? 'wrap' : ''}">${items.join('')}</div>`;
const tag = (t, tone = '', icon) => `<span class="tag ${tone}">${tone === 'live' ? '<span class="live"></span>' : ''}${icon ? ic(icon) : ''}${t}</span>`;
const gb = (icon, o = {}) => `<x-a class="gb ${o.art ? 'on-art' : ''}"${go(o.go)}>${ic(icon, 'sm')}${o.dot ? '<span class="dot"></span>' : ''}</x-a>`;
const seg = (items, on) => `<div class="seg">${items.map((x, i) => { const [l, g] = Array.isArray(x) ? x : [x]; return `<span class="${i === on ? 'on' : ''}"${go(g)}>${l}</span>`; }).join('')}</div>`;
const sw = on => `<span class="sw ${on ? 'on' : ''}"></span>`;
const rad = on => `<span class="rad ${on ? 'on' : ''}"></span>`;
const ck = on => `<span class="ck ${on ? 'on' : ''}">${on ? ic('check') : ''}</span>`;
// art files live in art/; the one-file bundle (bundle.py) fills ART_SRC with data URIs instead
const artSrc = k => (window.ART_SRC && window.ART_SRC[k]) || `art/${k}.svg`;
const artImg = key => `<img src="${artSrc(key)}" alt="" loading="lazy">`;
const av = (name, cls = '') => `<span class="av ${cls}">${name.split(' ').map(w => w[0]).join('').slice(0, 2)}</span>`;
const avs = (names, more) => `<span class="avs">${names.map(n => av(n)).join('')}${more ? `<span class="av plus">+${more}</span>` : ''}</span>`;
const sh = (title, o = {}) => `<div class="sh-h"><span class="t2">${title}</span>${o.see ? `<x-a class="see"${go(o.see)}>${o.seeLabel || 'See all'}</x-a>` : ''}</div>${o.sub ? `<div class="sh-sub">${o.sub}</div>` : ''}`;
const li = o => `<x-a class="li ${o.lead ? 'lead' : ''}"${go(o.go)}>${o.lead || ''}<span class="tt"><b class="${o.hl ? 'hl' : ''}">${o.t}</b>${o.s ? `<span>${o.s}</span>` : ''}</span>${o.val ? `<span class="val">${o.val}</span>` : ''}${o.right || ''}${o.sw !== undefined ? sw(o.sw) : ''}${o.tick ? `<span class="tick">${ic('check')}</span>` : ''}${o.chev ? `<span class="chev">${ic('chevR', 'sm')}</span>` : ''}</x-a>`;
const grp = (rows, head, foot) => `${head ? `<div class="gh">${head}</div>` : ''}<div class="grp">${rows.join('')}</div>${foot ? `<div class="gf">${foot}</div>` : ''}`;
const tile = (c, i) => `<span class="icon-tile" style="background:var(--${c})">${ic(i)}</span>`;
const empty = (art, h, p, action) => `<div class="empty"><img src="${artSrc(art)}" alt="">${h ? `<h3>${h}</h3>` : ''}${p ? `<p>${p}</p>` : ''}${action ? `<div class="mt-4" style="width:100%">${action}</div>` : ''}</div>`;
const callout = (tone, icon, html) => `<div class="callout ${tone}">${ic(icon, 'sm')}<div>${html}</div></div>`;

/* ---------- phone frame ---------- */
const TABS = [
  { k: 'today', l: 'Today', i: 'house', go: 'today' },
  { k: 'explore', l: 'Explore', i: 'compass', go: 'explore' },
  { k: 'plans', l: 'Plans', i: 'users', go: 'plans', dot: true },
  { k: 'activity', l: 'Activity', i: 'bell', go: 'activity' },
  { k: 'me', l: 'Me', i: 'user', go: 'me' },
];
function statusBar(onArt) {
  return `<div class="sb ${onArt ? 'on-art' : ''}"><span>9:41</span><i>${ic('data', 'sm')}${ic('wifi', 'sm')}<svg viewBox="0 0 28 14" style="width:27px;height:13px"><rect x=".5" y=".5" width="23" height="13" rx="4" fill="none" stroke="currentColor" opacity=".4"/><rect x="2.5" y="2.5" width="17" height="9" rx="2" fill="currentColor"/><rect x="25" y="4.5" width="2" height="5" rx="1" fill="currentColor" opacity=".4"/></svg></i></div>`;
}
function tabBar(on) { // the tab targets follow the mode: a guest or a friend never lands on Amani's tabs
  return `<nav class="tb">${TABS.map(t => `<x-a class="${t.k === on ? 'on' : ''}"${go(t.go)}>${ic(t.i)}${t.l}${t.dot ? '<span class="dot"></span>' : ''}</x-a>`).join('')}</nav>`;
}
/* phone(body, {tab, dock, onArt, notop, white, over, scroll}) */
function phone(body, o = {}) {
  const cls = ['scr', o.notop ? 'notop' : '', o.tab ? 'tabbed' : '', o.dock ? 'docked' : ''].join(' ');
  const head = o.scroll ? `<div class="sticky-h">${o.title || (TABS.find(t => t.k === o.tab) || {}).l || ''}</div>` : '';
  return `<div class="ph ${o.white ? 'white' : ''}">${statusBar(o.onArt)}${head}<div class="scr ${cls}" data-scroll="${o.scroll || 0}">${body}</div>` +
    `${o.dock ? `<div class="dock ${o.tab ? 'tabbed' : ''}">${o.dock}</div>` : ''}${o.tab ? tabBar(o.tab) : ''}${o.over || ''}${o.tab ? '' : '<div class="home-ind"></div>'}</div>`;
}
const navBar = (title, o = {}) => `<div class="nb">${o.back !== false ? gb(o.close ? 'x' : 'chevL', { go: o.back || 'today', art: o.art }) : ''}<span class="ttl">${title || ''}</span><span class="sp"></span>${o.right || ''}</div>`;
const largeTitle = (t, right = '') => `<div class="lt"><h1>${t}</h1><div class="row">${right}</div></div>`;
const sheet = (body, o = {}) => `<div class="dim"${go(o.back)}></div><div class="sheet" style="${o.h ? `height:${o.h}px` : ''}"><div class="grab"></div><div class="sheet-body">${body}</div></div>`;

/* ---------- made-up places, events and people ---------- */
const P = {
  mlima: { id: 'mlima', n: 'Mlima Rooftop', k: 'Rooftop bar', a: 'Westlands', art: 'rooftop', price: 'KES 1,800 pp', km: '1.2 km', m: 92, why: '<b>4 friends saved it</b> · in Westlands · open till 1am', open: 'Open till 1am', book: ['Live slot', 'ok'] },
  moto: { id: 'moto', n: 'Moto Choma Garden', k: 'Nyama choma', a: 'Kilimani', art: 'nyama-choma', price: 'KES 1,200 pp', km: '2.4 km', m: 88, why: '<b>Your taste: grills</b> · groups of 6+ · open now', open: 'Open till midnight', book: ['Asked venue', 'pri'] },
  sauti: { id: 'sauti', n: 'Sauti Lounge', k: 'Live music bar', a: 'Westlands', art: 'live-music', price: 'KES 1,500 pp', km: '0.9 km', m: 85, why: '<b>Benga set at 9pm</b> · 2 friends went last week', open: 'Opens 6pm', book: ['Typical hours only', ''] },
  leaf: { id: 'leaf', n: 'Leaf Garden', k: 'Garden restaurant', a: 'Karen', art: 'garden', price: 'KES 2,600 pp', km: '11 km', m: 81, why: '<b>Quiet, outdoor</b> · good for dates', open: 'Open till 11pm', book: ['Live slot', 'ok'] },
  chapo: { id: 'chapo', n: 'Chai na Chapo', k: 'Brunch café', a: 'Kilimani', art: 'brunch', price: 'KES 900 pp', km: '2.0 km', m: 79, why: '<b>New this month</b> · on a budget', open: 'Opens 8am', book: ['Unknown', ''] },
  kona: { id: 'kona', n: 'Kona Late', k: 'Club', a: 'Westlands', art: 'dj-night', price: 'KES 1,000 entry', km: '1.4 km', m: 74, why: '<b>Late night</b> · DJ till 4am', open: 'Opens 10pm', book: ['Typical hours only', ''] },
  stage: { id: 'stage', n: 'Stage Nine Bar', k: 'Bar · matatu art', a: 'CBD', art: 'matatu-art', price: 'KES 800 pp', km: '3.1 km', m: 77, why: '<b>Rising this week</b> · cheap rounds', open: 'Open till 2am', book: ['Unknown', ''] },
};
const E = {
  benga: { n: 'Benga Thursday', at: 'Sauti Lounge', art: 'live-music', when: 'Thu 9pm', price: 'KES 1,000', m: 86 },
  sundown: { n: 'Sundowner set', at: 'Mlima Rooftop', art: 'rooftop', when: 'Fri 5pm', price: 'Free entry', m: 90 },
  market: { n: 'Night market', at: 'Stage Nine yard', art: 'matatu-art', when: 'Sat 6pm', price: 'Free', m: 80 },
  dj: { n: 'Gengetone night', at: 'Kona Late', art: 'dj-night', when: 'Sat 11pm', price: 'KES 1,000', m: 72 },
};
const PEOPLE = ['Amani K', 'Wanjiku M', 'Otieno O', 'Zawadi N', 'Kip R', 'Njeri W', 'Baraka T', 'Achieng A', 'Musa H', 'Lulu B', 'Tom G', 'Faith C'];

/* ---------- cards ---------- */
// placeCard(place, {size:'', 'tall','wide','sq', go, rank, tag})
function placeCard(p, o = {}) {
  const t = o.tag ? `<span class="tl">${o.tag}</span>` : '';
  return `<x-a class="pc ${o.size || ''}"${go(o.go || 'place')} style="position:relative"><div class="art">${artImg(p.art)}${o.size === 'tall' ? '<div class="scrim"></div>' : ''}${t}<span class="tr"><span class="match">${p.m}%</span></span>${o.size === 'tall' ? `<div class="ov"><div class="hl">${p.n}</div><div class="fn">${p.k} · ${p.a}</div></div>` : ''}</div>` +
    `${o.size === 'tall' ? `<div class="reason">${p.why}</div>` : `<div class="nm ell">${p.n}</div><div class="mt ell">${p.k} · ${p.a} · ${p.price}</div><div class="reason ell">${p.why}</div>`}</x-a>`;
}
function eventCard(e, o = {}) {
  return `<x-a class="pc ${o.size || ''}"${go(o.go || 'event')}><div class="art">${artImg(e.art)}<span class="tl">${tag(e.when, 'glass')}</span><span class="tr"><span class="match">${e.m}%</span></span></div><div class="nm ell">${e.n}</div><div class="mt ell">${e.at} · ${e.price}</div></x-a>`;
}
function listCard(p, o = {}) {
  return `<x-a class="li"${go(o.go || 'place')} style="align-items:flex-start;padding:10px 16px"><span class="art" style="width:72px;height:72px;border-radius:12px;flex:none">${artImg(p.art)}</span><span class="tt"><b class="hl ell">${p.n}</b><span>${p.k} · ${p.a}${dist(p)}</span><span class="reason" style="color:var(--text-2)">${p.why}</span></span><span class="match flat">${p.m}%</span></x-a>`;
}
const skelCard = (w = 220, h = 148) => `<div style="width:${w}px;flex:none"><div class="sk" style="height:${h}px;border-radius:16px"></div><div class="sk ln mt-2" style="width:70%"></div><div class="sk ln mt-2" style="width:45%"></div></div>`;
