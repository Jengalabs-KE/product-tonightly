/* Plansy prototype v2: board, player and solo view. */
const GROUPS = [
  ['core', 'Core 12 screens · iOS 26', 'The group loop from home to paying up. Large titles, a floating glass tab bar, sheets with detents, inset grouped lists and one main action per screen. Every screen in light and dark.'],
  ['android', 'Android · Material 3', 'The same structure with platform controls: navigation bar with a pill indicator, large top app bar, Material Symbols, Roboto Flex.'],
  ['rest', 'Onboarding and the rest', 'Onboarding cut to welcome, phone and code. Ask, Tilly, Take, Seen, profile and settings as grouped lists. A first-run home with no plan.'],
  ['discover', 'Onboarding extras and discovery', 'Onboarding extras and discovery: taste, allergies, permissions, search, filters, feed pages, Right Now, menu, reviews, event page, saves.'],
  ['plan', 'The full group plan', 'The full group plan: invite, availability, private needs, suggest, vote list, deciding, booking tracker, re-plan, crews.'],
  ['night', 'The night, parties and the rest', 'The night and after, parties and the rest: plan card, running late, home safe, review with voice draft, parties, submit, report, privacy.'],
  ['game', 'Play and rewards', 'Why people come back: streaks with your crew, Stamps, challenges, reactions, the 5pm drop and the big moments. Motion lives in motion.html.'],
  ['ops', 'Venue page and admin console', 'Venue page (web) and the admin console: claim, listing, menu and allergens, bookings, verification queue, takedowns, bookings desk.'],
  ['web', 'Web · 1440 and 390', 'Same structure as the app: calm home, place and the guest link. A centred column for plans and guests.'],
];
const MAIN_FLOW = ['plans', 'new-plan', 'plan-share', 'plan-home', 'its-on', 'booked', 'guest', 'guest-done', 'square-up', 'take'];
const byId = () => Object.fromEntries(SCREENS.map(s => [s.id, s]));
const qs = new URLSearchParams(location.search);

function frameHTML(s, theme) {
  THEME = theme;
  const inner = s.fn(theme);
  if (s.kind === 'desk') return `<div class="desk theme-${theme} ${s.cls || ''}" data-sid="${s.id}"><div class="chrome"><span class="d"></span><span class="d"></span><span class="d"></span><div class="url">${I('lock-simple')}${s.url || 'plansy.app'}</div></div><div class="dm">${inner}</div></div>`;
  if (s.kind === 'droid') return `<div class="droid" data-sid="${s.id}"><div class="scr theme-${theme} ${s.cls || ''}"><div class="punch"></div>${inner}<div class="gbar"></div></div></div>`;
  return `<div class="phone" data-sid="${s.id}"><div class="scr theme-${theme} ${s.cls || ''}"><div class="island"></div>${inner}</div></div>`;
}

function wireScroll(root = document) {
  root.querySelectorAll('.scr .main, .desk .dm').forEach(m => {
    if (m._w) return; m._w = 1;
    m.addEventListener('scroll', () => {
      const scr = m.closest('.scr') || m.closest('.desk');
      scr.classList.toggle('scrolled', m.scrollTop > 44);
      scr.classList.toggle('mini', m.scrollTop > 220);
    }, { passive: true });
  });
}

/* ---------- board ---------- */
let BOARD_THEME = 'both';
function renderBoard() {
  const S = SCREENS;
  let n = 0, html = '';
  GROUPS.forEach(([g, title, desc]) => {
    const list = S.filter(s => s.group === g);
    const items = list.map(s => {
      n++;
      const num = String(n).padStart(2, '0');
      const themes = BOARD_THEME === 'both' ? ['light', 'dark'] : [BOARD_THEME];
      return themes.map(t => `<figure class="fr ${s.kind === 'desk' ? 'wide' : ''}" data-open="${s.id}" data-theme="${t}"><figcaption><span class="num ${t}">${num}</span>${s.name}${t === 'dark' ? '<span class="dk">Dark</span>' : ''}</figcaption>${frameHTML(s, t)}</figure>`).join('');
    }).join('');
    html += `<section class="flow" id="g-${g}"><header class="fh"><div><h2>${title}</h2><p>${desc}</p></div></header><div class="board">${items}</div></section>`;
  });
  document.getElementById('boards').innerHTML = html;
  document.getElementById('count').textContent = `${S.filter(s => s.kind !== 'desk').length} phone screens · ${S.filter(s => s.kind === 'desk').length} desktop screens · each in light and dark`;
  wireScroll();
}

/* ---------- player ---------- */
const P = { seq: null, idx: 0, cur: null, theme: 'light' };
function openPlayer(id, theme = 'light', seq = null) { P.seq = seq; P.theme = theme; document.body.classList.add('playing'); go(id); }
function go(id) {
  const B = byId();
  if (!B[id]) return;
  P.cur = id;
  if (P.seq) { const i = P.seq.indexOf(id); if (i >= 0) P.idx = i; }
  const s = B[id];
  const st = document.getElementById('stage');
  st.innerHTML = frameHTML(s, P.theme);
  const f = st.firstElementChild;
  const H = window.innerHeight - 130, W = window.innerWidth - 80;
  f.style.zoom = s.kind === 'desk' ? Math.min(1, W / 1440, H / 960) : Math.min(1.1, H / (s.kind === 'droid' ? 912 : 876));
  document.getElementById('pl-title').textContent = s.name;
  document.getElementById('pl-step').textContent = P.seq ? `Main flow · ${P.idx + 1} of ${P.seq.length}` : GROUPS.find(g => g[0] === s.group)[1];
  document.getElementById('pl-theme').textContent = P.theme === 'light' ? 'Dark' : 'Light';
  wireScroll(st);
}
function step(d) {
  const B = byId();
  if (P.seq) { const i = P.idx + d; if (i >= 0 && i < P.seq.length) go(P.seq[i]); return; }
  const list = SCREENS.filter(s => s.group === B[P.cur].group);
  const i = list.findIndex(s => s.id === P.cur) + d;
  if (i >= 0 && i < list.length) go(list[i].id);
}
function closePlayer() { document.body.classList.remove('playing'); document.getElementById('stage').innerHTML = ''; }

document.addEventListener('click', e => {
  if (e.target.closest('[data-play]')) return openPlayer(MAIN_FLOW[0], 'light', MAIN_FLOW);
  if (e.target.closest('#pl-close')) return closePlayer();
  if (e.target.closest('#pl-next')) return step(1);
  if (e.target.closest('#pl-prev')) return step(-1);
  if (e.target.closest('#pl-theme')) { P.theme = P.theme === 'light' ? 'dark' : 'light'; return go(P.cur); }
  const tb = e.target.closest('[data-bt]');
  if (tb) { BOARD_THEME = tb.dataset.bt; document.querySelectorAll('[data-bt]').forEach(b => b.classList.toggle('on', b === tb)); return renderBoard(); }
  const link = e.target.closest('[data-go]');
  if (document.body.classList.contains('playing')) {
    if (link && e.target.closest('#stage')) go(link.dataset.go);
    else if (e.target.id === 'player' || e.target.id === 'stage') closePlayer();
    return;
  }
  const fr = e.target.closest('[data-open]');
  if (link && fr) return openPlayer(link.dataset.go, fr.dataset.theme);
  if (fr) return openPlayer(fr.dataset.open, fr.dataset.theme);
});
document.addEventListener('keydown', e => {
  if (!document.body.classList.contains('playing')) return;
  if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); step(1); }
  if (e.key === 'ArrowLeft') step(-1);
  if (e.key === 'Escape') closePlayer();
  if (e.key.toLowerCase() === 't') { P.theme = P.theme === 'light' ? 'dark' : 'light'; go(P.cur); }
});
window.addEventListener('resize', () => { if (P.cur && document.body.classList.contains('playing')) go(P.cur); });

/* ---------- start ---------- */
if (qs.get('tabs')) ACTIVE_TABS = TAB_SETS[qs.get('tabs')] || ACTIVE_TABS;
if (qs.get('screen')) {
  document.body.classList.add('solo');
  if (qs.get('shoot')) document.body.classList.add('shoot');
  const s = byId()[qs.get('screen')];
  const solo = document.getElementById('solo');
  solo.innerHTML = frameHTML(s, qs.get('theme') || 'light');
  document.body.style.background = (qs.get('theme') === 'dark') ? '#0B0B0D' : '#E9EAEE';
  wireScroll(solo);
  const sc = +qs.get('scroll');
  if (sc) { const m = solo.querySelector('.main, .dm'); m.scrollTop = sc; m.dispatchEvent(new Event('scroll')); }
} else {
  renderBoard();
  if (qs.get('play')) openPlayer(MAIN_FLOW[0], 'light', MAIN_FLOW);
}
