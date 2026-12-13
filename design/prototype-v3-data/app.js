/* Plansy prototype v3, full data and tiers: the board, the solo view and tap-through.
   index.html                          board of every screen (light, dark or both)
   index.html#<id>--dark               one screen at phone size (390 x 844); taps move between screens
   index.html?screen=<id>&theme=dark&shoot=1   the same, no side panel (used by shoot.py and check.py) */
const Q = new URLSearchParams(location.search);
const GROUPS = [
  ['U1', 'UI on the full data', 'Today, the trending feed, Explore by area, the map, the place page full and bare with checked dates, the events list for 14 days, and the empty, stale, error, offline and low-data states (plan 19 row U1).'],
  ['B2', 'Free and paid tiers', 'Near and at the Tilly and group-size limits, the comparison, the upgrade screen and its one end, Payment is not open yet. Every limit and price is an example (plan 19 row B2).'],
];
const JOURNEYS = [
  ['Today to a trending place and its sources', ['today', 'trending', 'trending-why', 'place', 'place-sources']],
  ['Explore by area to the map to a place', ['explore', 'explore-area', 'explore-map', 'explore-map-pin', 'place']],
  ['What’s on: the events list to a place', ['today', 'events', 'event', 'place']],
  ['Tilly limit to the end of the upgrade', ['tilly-near', 'tilly-limit', 'plus-compare', 'plus-upgrade', 'plus-not-open']],
  ['Group-size limit (joining is never blocked)', ['plans', 'plan-people-near', 'plan-people-limit', 'plus-compare']],
  ['Settings to the plan comparison', ['me', 'me-plus', 'plus-compare', 'plus-upgrade', 'plus-not-open']],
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

/* Where we are: #<screen-id>--<theme> or #all--<theme> (taps move by the hash, so the one-file page works too);
   ?screen=<id>&theme=<theme> also works (shoot.py and check.py use it). */
function route() {
  const h = location.hash.slice(1);
  if (h) { const [id, t] = h.split('--'); return { id: id === 'all' ? '' : id, theme: t || 'light', shoot: '' }; }
  return { id: Q.get('screen') || '', theme: Q.get('theme') || (Q.get('screen') ? 'light' : 'both'), shoot: Q.get('shoot') || '' };
}
const link = (sid, t) => `#${sid || 'all'}--${t}`;
function main() {
  const r = route();
  window.scrollTo(0, 0);
  if (r.id) {
    const id = r.id, theme = themeOf(r.theme), shoot = r.shoot;
    document.body.className = `solo theme-${theme} ${shoot ? 'shoot' : ''}`;
    const s = SCREENS[id] || {};
    const idx = ORDER.indexOf(id);
    document.body.innerHTML = `<div id="solo">${render(id, theme)}</div>` + (shoot ? '' :
      `<aside class="side"><a href="${link('', 'both')}">← All screens</a><h2>${s.t || id}</h2><p>${s.row ? 'Row ' + s.row + ' · ' : ''}${s.f || ''}</p><p class="mu">${s.d || ''}</p>` +
      `<p><a href="${link(id, theme === 'dark' ? 'light' : 'dark')}">Switch to ${theme === 'dark' ? 'light' : 'dark'}</a></p>` +
      `<p>${idx > 0 ? `<a href="${link(ORDER[idx - 1], theme)}">← ${ORDER[idx - 1]}</a>` : ''}  ${idx < ORDER.length - 1 ? `<a href="${link(ORDER[idx + 1], theme)}">${ORDER[idx + 1]} →</a>` : ''}</p>` +
      `<p class="mu">Tap anything that looks tappable. Every person, place, price and count is made up.</p></aside>`);
    applyScroll(document);
    return;
  }
  const want = r.theme;
  const themes = want === 'both' ? ['light', 'dark'] : [want];
  document.body.className = `board theme-${themeOf(want === 'both' ? 'light' : want)}`;
  const fig = (id, t) => `<figure class="fr"><figcaption><b>${id}</b> <span>${SCREENS[id].t}</span>${t === 'dark' ? ' <i>dark</i>' : ''}</figcaption><a href="${link(id, t)}" class="frm">${render(id, t)}</a></figure>`;
  let html = `<header class="top"><b>Plansy prototype v3, full data and tiers</b><span class="mu">${ORDER.length} screens · light and dark · 390 × 844</span><span style="flex:1"></span>` +
    ['both', 'light', 'dark'].map(t => `<a class="tg ${t === want ? 'on' : ''}" href="${link('', t)}">${t === 'both' ? 'Light + dark' : t[0].toUpperCase() + t.slice(1)}</a>`).join('') + `</header>`;
  html += `<section class="intro"><h1>The full data, and Plus.</h1><p>Plan 19 rows U1 and B2, in the style of prototype v3. Open a screen, then tap through it. Every person, place, event, price and social count is made up; social numbers are examples. The art is drawn for Plansy. The README in design/prototype-v3-data has the journeys, the choices and the open questions.</p>`;
  html += `<h2>Journeys</h2><ol class="jr">${JOURNEYS.map(([n, ids]) => `<li><b>${n}</b>: ${ids.map(i => `<a href="${link(i, 'light')}">${i}</a>`).join(' → ')}</li>`).join('')}</ol></section>`;
  for (const [row, name, note] of GROUPS) {
    const ids = ORDER.filter(i => SCREENS[i].row === row);
    html += `<section class="grp-b"><h2>${row} ${name}</h2><p>${note}</p><div class="board-row">${ids.map(i => themes.map(t => fig(i, t)).join('')).join('')}</div></section>`;
  }
  document.body.innerHTML = html;
  applyScroll(document);
}
document.addEventListener('click', e => {
  const a = e.target.closest('[data-go]');
  if (a) { e.preventDefault(); location.hash = link(a.dataset.go, themeOf(route().theme)); }
});
window.addEventListener('hashchange', main);
if (document.body) main(); else document.addEventListener('DOMContentLoaded', main);
