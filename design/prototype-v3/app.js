/* Plansy prototype v3: the board, the solo view and tap-through.
   index.html                       board of every screen (light, dark or both)
   index.html?screen=<id>&theme=dark  one screen at phone size (390 x 844); taps move between screens
   &shoot=1                          no side panel (used by shoot.py) */
const Q = new URLSearchParams(location.search);
const GROUPS = [
  ['3.7', 'Kit, art and theme', 'Light and dark, the Apple-like clean-up and the Nairobi art set (F5, F6).'],
  ['3.1', 'Today', 'Immersive rows that change with the time and the day (F7, T22 to T25, T27 to T29).'],
  ['3.2', 'Explore', 'Trending, picks, the drawn map, search as you type and the full place page (F10, T23, T25, T26, T28, T31, T44).'],
  ['3.3', 'Plan', 'Time slots, people and groups, Join and pitch, list or swipe, Simply decide with the second best, guests (F12, F13, F16, F18, F20, T34 to T38).'],
  ['3.6', 'Sign-up and no-account mode', 'Create account, sign in, use it without an account, the taste pick (F4, T7, T38).'],
  ['3.8', 'Takes', 'Takes everywhere: vibe tags, a dish, quick reactions (F22, T26, T31).'],
];
const JOURNEYS = [
  ['First open to Today with no account', ['welcome', 'today-guest', 'place-guest', 'account-ask', 'no-account-me', 'today-guest']],
  ['Sign-up (keeps what was saved on the phone)', ['welcome', 'signup-phone', 'signup-code', 'signup-name', 'taste', 'taste-needs', 'move-done', 'today']],
  ['Explore to place page to Add to plan', ['explore', 'explore-map', 'explore-map-pin', 'place', 'add-to-plan', 'plan-join']],
  ['Simply decide, with a rejection and the second best', ['plans', 'new-plan', 'add-people', 'new-plan', 'simply-decide', 'simply-sent', 'second-best', 'decided']],
  ['Full vote: organiser sets up Join and pitch', ['plans', 'new-plan', 'time-picker', 'new-plan', 'new-plan-vote', 'plan-join', 'pitch-search', 'plan-join', 'vote-list']],
  ['Full vote: a friend joins, pitches and votes', ['activity', 'join', 'pitch-search', 'plan-join', 'vote-list', 'vote-swipe', 'match', 'vote-list', 'decided', 'still-coming']],
  ['Guest join (no app, no account)', ['guest-join', 'guest-pitch', 'guest-vote', 'guest-done']],
  ['Leave a Take', ['activity', 'take-new', 'take-dish', 'take-new', 'take-posted', 'takes']],
];

function themeOf(t) {
  if (t === 'dark' || t === 'light') return t;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function render(id, theme) {
  const s = SCREENS[id];
  if (!s) return `<div style="padding:40px;font:16px sans-serif">Unknown screen: ${id}</div>`;
  return `<div class="theme-${theme}" style="display:inline-block">${s.fn()}</div>`;
}
function applyScroll(root) {
  root.querySelectorAll('.scr[data-scroll]').forEach(el => { const v = +el.dataset.scroll; if (v) el.scrollTop = v; });
}

if (Q.get('screen')) {
  const id = Q.get('screen'), theme = themeOf(Q.get('theme')), shoot = Q.get('shoot');
  document.body.className = `solo theme-${theme} ${shoot ? 'shoot' : ''}`;
  const s = SCREENS[id] || {};
  const idx = ORDER.indexOf(id);
  const link = (sid, t) => `index.html?screen=${sid}&theme=${t}`;
  document.body.innerHTML = `<div id="solo">${render(id, theme)}</div>` + (shoot ? '' :
    `<aside class="side"><a href="index.html">← All screens</a><h2>${s.t || id}</h2><p>${s.row ? 'Row ' + s.row + ' · ' : ''}${s.f || ''}</p><p class="mu">${s.d || ''}</p>` +
    `<p><a href="${link(id, theme === 'dark' ? 'light' : 'dark')}">Switch to ${theme === 'dark' ? 'light' : 'dark'}</a></p>` +
    `<p>${idx > 0 ? `<a href="${link(ORDER[idx - 1], theme)}">← ${ORDER[idx - 1]}</a>` : ''}  ${idx < ORDER.length - 1 ? `<a href="${link(ORDER[idx + 1], theme)}">${ORDER[idx + 1]} →</a>` : ''}</p>` +
    `<p class="mu">Tap anything that looks tappable. Every person, place, price and count is made up.</p></aside>`);
  applyScroll(document);
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-go]');
    if (a) { e.preventDefault(); location.href = link(a.dataset.go, theme); }
  });
} else {
  const want = Q.get('theme') || 'both';
  const themes = want === 'both' ? ['light', 'dark'] : [want];
  const pageTheme = themeOf(want === 'both' ? 'light' : want);
  document.body.className = `board theme-${pageTheme}`;
  const fig = (id, t) => `<figure class="fr"><figcaption><b>${id}</b> <span>${SCREENS[id].t}</span>${t === 'dark' ? ' <i>dark</i>' : ''}</figcaption><a href="index.html?screen=${id}&theme=${t}" class="frm">${render(id, t)}</a></figure>`;
  let html = `<header class="top"><b>Plansy prototype v3</b><span class="mu">${ORDER.length} screens · light and dark · 390 × 844</span><span style="flex:1"></span>` +
    ['both', 'light', 'dark'].map(t => `<a class="tg ${t === want ? 'on' : ''}" href="index.html?theme=${t}">${t === 'both' ? 'Light + dark' : t[0].toUpperCase() + t.slice(1)}</a>`).join('') + `</header>`;
  html += `<section class="intro"><h1>Everyone's in.</h1><p>Prototype v3 for review. Open a screen, then tap through it. Every person, place, event, price and social count is made up; social numbers are examples. Art is drawn for Plansy (art/). Read README.md for the journeys, the choices and the open questions.</p>`;
  html += `<h2>Journeys</h2><ol class="jr">${JOURNEYS.map(([n, ids]) => `<li><b>${n}</b>: ${ids.map(i => `<a href="index.html?screen=${i}&theme=light">${i}</a>`).join(' → ')}</li>`).join('')}</ol></section>`;
  for (const [row, name, note] of GROUPS) {
    const ids = ORDER.filter(i => SCREENS[i].row === row);
    html += `<section class="grp-b"><h2>${row} ${name}</h2><p>${note}</p><div class="board-row">${ids.map(i => themes.map(t => fig(i, t)).join('')).join('')}</div></section>`;
  }
  document.body.innerHTML = html;
  applyScroll(document);
}
