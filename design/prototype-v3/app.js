/* Plansy prototype v3: the board, the solo view and tap-through.
   index.html                          board of every screen (light, dark or both)
   index.html#<id>--dark               one screen at phone size (390 x 844); taps move between screens
   index.html?screen=<id>&theme=dark&shoot=1   the same, no side panel (used by shoot.py and check.py) */
const Q = new URLSearchParams(location.search);
const GROUPS = [
  ['3.7', 'Kit, art and theme', 'Light and dark, the Apple-like clean-up and the Nairobi art set (F5, F6).'],
  ['3.1', 'Today', 'Immersive rows that change with the time and the day (F7, T22 to T25, T27 to T29).'],
  ['3.2', 'Explore', 'Trending, picks, the drawn map, search as you type and the full place page (F10, T23, T25, T26, T28, T31, T44).'],
  ['3.3', 'Plan', 'Time slots, people and groups, Join and pitch, list or swipe, Simply decide with the second best, guests (F12, F13, F16, F18, F20, T34 to T38).'],
  ['3.5', 'Entry points only (Tilly booking, getting home)', 'Stand-ins for row 3.5, drawn in another session: the booking entry note, getting home and the “home safe?” ping (T42). That session may replace them.'],
  ['3.6', 'Sign-up and no-account mode', 'Create account, sign in, use it without an account, the taste pick (F4, T7, T38).'],
  ['3.8', 'Takes', 'Takes everywhere: vibe tags, a dish, quick reactions (F22, T26, T31).'],
];
const JOURNEYS = [
  ['First open to Today with no account', ['welcome', 'today-guest', 'place-guest', 'account-ask', 'no-account-me', 'today-guest']],
  ['Sign-up (keeps what was saved on the phone)', ['welcome', 'signup-phone', 'signup-code', 'signup-name', 'taste', 'taste-needs', 'move-done', 'today']],
  ['Sign-in (a returning person goes straight to Today)', ['welcome', 'signin', 'signin-code', 'today-back']],
  ['Explore to place page to Add to plan', ['explore', 'explore-map', 'explore-map-pin', 'place', 'add-to-plan', 'plan-join']],
  ['Simply decide, keep the first pick', ['plans', 'new-plan', 'add-people', 'new-plan', 'simply-decide', 'simply-sent', 'decided-pick']],
  ['Simply decide, a no, and the second best (the group answers)', ['simply-sent', 'second-best', 'second-best-asked', 'decided-second']],
  ['Simply decide, the second best rejected too', ['simply-sent', 'second-best', 'second-best-asked', 'second-best-no', 'simply-decide']],
  ['Group of 1: Simply decide alone', ['plans', 'plans-empty', 'plan-solo', 'decided-solo']],
  ['Full vote: organiser sets up Join and pitch', ['plans', 'new-plan', 'time-picker', 'new-plan', 'new-plan-vote', 'plan-join', 'pitch-search', 'plan-join-2', 'vote-preview']],
  ['Full vote: voting is open, the organiser votes', ['activity', 'vote-open', 'vote-list', 'decided']],
  ['Full vote: a friend joins and pitches (the preview is read-only)', ['activity', 'join', 'pitch-search-friend', 'plan-join-friend', 'vote-preview-friend']],
  ['Full vote: a friend votes (voting is open)', ['activity', 'vote-open', 'vote-list', 'vote-swipe', 'match', 'vote-list', 'decided']],
  ['Simply decide, the second option (Mlima Rooftop) is sent', ['simply-decide', 'simply-decide-mlima', 'simply-sent-mlima', 'decided-pick-mlima']],
  ['Simply decide, the third option (Stage Nine Bar) is sent', ['simply-decide', 'simply-decide-stage', 'simply-sent-stage', 'decided-pick-stage']],
  ['Simply decide, Pick myself locks the plan in (no vote)', ['simply-sent', 'second-best', 'pick-myself', 'decided-own-sauti']],
  ['Group of 3: Join and pitch (3 pitches each)', ['plans', 'new-plan-3', 'new-plan-3-vote', 'plan-3', 'pitch-search-3', 'plan-3-after', 'vote-preview-3']],
  ['Group of 3: voting and its result', ['activity', 'vote-open-3', 'vote-3', 'decided-3']],
  ['Group of 12: voting and its result', ['activity', 'vote-open-12', 'vote-12', 'decided-12']],
  ['Group of 12: preview is read-only', ['plan-12-after', 'vote-preview-12']],
  ['The night: the friend answers (Yes, Late, No)', ['activity', 'still-coming', 'coming-yes', 'plans']],
  ['The night: the organiser, getting home and square up', ['plans', 'plan-tonight', 'getting-home', 'home-safe']],
  ['The night: the organiser resizes the table (if confirmed)', ['plan-tonight', 'resize', 'book-entry-note', 'plans']],
  ['Square up later is a plain note', ['decided', 'square-up-note', 'plans']],
  ['Me: Privacy (contacts, location, health facts)', ['me', 'privacy', 'privacy-ask', 'privacy-health-off']],
  ['No account: run a kept plan, and the guest tabs', ['place-guest', 'account-ask', 'no-account-me', 'no-account-plan', 'no-account-me', 'guest-plans', 'guest-activity']],
  ['Late link: voting open, vote closed, decided, called off', ['guest-activity', 'guest-late-voting', 'guest-vote', 'guest-done']],
  ['Ask Tilly (entry only)', ['today', 'tilly-entry', 'tilly-not-drawn', 'today']],
  ['Ask Tilly as a guest (entry only)', ['guest-join', 'guest-tilly', 'guest-tilly-not-drawn', 'guest-join']],
  ['Friend joins with a food need (health facts asked first)', ['activity', 'join', 'join-needs', 'health-consent-join', 'join-needs-ticked', 'join-ticked', 'pitch-search-friend', 'plan-join-friend']],
  ['Friend joins, food needs declined (nothing saved, joining goes on)', ['activity', 'join', 'join-needs', 'health-consent-join', 'join-needs-declined', 'join', 'pitch-search-friend', 'plan-join-friend']],
  ['Group of 12: pitch your one spot (1 each, merged)', ['plans', 'plan-12', 'pitch-search-12', 'plan-12-after']],
  ['Time up with a tie: the organiser picks', ['vote-open', 'vote-list', 'vote-ended', 'decided-tie']],
  ['Time up with no votes', ['vote-open', 'vote-list', 'vote-none']],
  ['Nobody has joined yet', ['plan-join', 'plan-nobody']],
  ['Organiser calls the plan off, then undoes it (F17)', ['plan-join', 'plan-calloff-ask', 'plan-called-off', 'plan-join']],
  ['Guest join (no app, no account): pitch, then the vote comes at 6pm', ['guest-join', 'guest-pitch', 'guest-pitched']],
  ['Leave a Take', ['activity', 'take-new', 'take-dish', 'take-new', 'take-posted', 'takes']],
  ['Location asked first: Near me and Right now', ['today', 'area-switch', 'location-consent', 'area-switch', 'today', 'location-consent-now', 'today-late']],
  ['Sign-up with a food need (health facts asked first)', ['welcome', 'signup-phone', 'signup-code', 'signup-name', 'taste', 'taste-needs', 'health-consent', 'taste-needs-ticked', 'move-done']],
  ['Sign-up, food needs declined (nothing saved, sign-up goes on)', ['welcome', 'signup-phone', 'signup-code', 'signup-name', 'taste', 'taste-needs', 'health-consent', 'taste-needs-declined', 'move-done']],
  ['Health facts have their own yes', ['taste-needs', 'health-consent', 'taste-needs']],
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
  let html = `<header class="top"><b>Plansy prototype v3</b><span class="mu">${ORDER.length} screens · light and dark · 390 × 844</span><span style="flex:1"></span>` +
    ['both', 'light', 'dark'].map(t => `<a class="tg ${t === want ? 'on' : ''}" href="${link('', t)}">${t === 'both' ? 'Light + dark' : t[0].toUpperCase() + t.slice(1)}</a>`).join('') + `</header>`;
  html += `<section class="intro"><h1>Everyone's in.</h1><p>Prototype v3 for review. Open a screen, then tap through it. Every person, place, event, price and social count is made up; social numbers are examples. The art is drawn for Plansy. The README in design/prototype-v3 has the journeys, the choices and the open questions.</p>`;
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
