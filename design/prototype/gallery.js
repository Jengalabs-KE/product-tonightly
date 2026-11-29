/* Design board, click-through player and "Play flow" mode. */
const FLOWS = [
  ['start', '1. First open and onboarding', 'Three taps to a taste profile: persona, diet and allergies, budget and areas. Consent is asked in plain words, with Kenya DPA rights.'],
  ['tonight', '2. Tonight, Ask and Explore', 'Home is about tonight and your crews. The Ask bar finds anything; Tilly answers with options, sources and freshness.'],
  ['detail', '3. Place, event, deal and expo pages', 'Trust first: credential mark, freshness badge, ratings by source, allergy warnings, and honest link-outs.'],
  ['decide', '4. Group decision: Plan, Pitch, Huddle, It\'s on', 'The heart of Tonightly. Pick an occasion and a time range, pitch within a limit, vote or swipe before the deadline.'],
  ['book', '5. Tilly books it', 'Calm and exact. Tilly shows every detail before asking the venue on WhatsApp, tracks the reply and falls back when full.'],
  ['night', '6. On the night and after', 'Reminders, leave-now, ride home, can\'t make it. Then Square up by M-Pesa and a 20-second Take.'],
  ['social', '7. Seen, profile, Tilly and settings', 'Friends\' Seen feed, Stamps, the year-in-review teaser, notifications, chat with Tilly and privacy controls.'],
  ['web', '8. Web app, guest link, venue page and admin', 'Desktop at 1440. Guests vote from a link with no app; venues claim and fix their page; the team checks what the agents found.'],
];
const MAIN_FLOW = ['home', 'ask', 'plan-new', 'invite', 'pitch', 'huddle', 'swipe', 'its-on', 'book-ask', 'book-wait', 'book-done', 'plan-day', 'square', 'take', 'seen'];
const byId = Object.fromEntries(SCREENS.map(s => [s.id, s]));
const qs = new URLSearchParams(location.search);

function frameHTML(s, theme) {
  if (s.kind === 'desk') return `<div class="desk theme-${theme}" data-sid="${s.id}">${s.fn()}</div>`;
  return `<div class="phone" data-sid="${s.id}"><div class="scr theme-${theme}"><div class="island"></div>${s.fn()}</div></div>`;
}

/* ---------- board ---------- */
function renderBoard() {
  const only = qs.get('flow');
  let n = 0, html = '';
  FLOWS.forEach(([fk, title, desc]) => {
    const list = SCREENS.filter(s => s.flow === fk);
    const start = n;
    const items = list.map(s => {
      n++;
      const num = String(n).padStart(2, '0');
      let out = `<figure class="fr" data-open="${s.id}" data-theme="light"><figcaption><span class="num">${num}</span>${s.name}${s.next ? `<span class="to">→ ${byId[s.next] ? byId[s.next].name.split(' (')[0] : s.next}</span>` : ''}</figcaption>${frameHTML(s, 'light')}</figure>`;
      if (s.dark) out += `<figure class="fr" data-open="${s.id}" data-theme="dark"><figcaption><span class="num dk">${num}</span>${s.name.split(' (')[0]} <b class="dk-tag">Dark</b><span class="to">Same screen, dark theme</span></figcaption>${frameHTML(s, 'dark')}</figure>`;
      return out;
    }).join('');
    if (only && only !== fk) return;
    html += `<section class="flow" id="flow-${fk}"><header class="fh"><div><h2>${title}</h2><p>${desc}</p></div><button class="gbtn" data-play="${fk}">${IF('play')} Play this flow</button></header><div class="board ${fk === 'web' ? 'web' : ''}">${items}</div></section>`;
  });
  document.getElementById('boards').innerHTML = html;
  document.getElementById('count').textContent = `${SCREENS.filter(s => s.kind === 'phone').length} app screens · ${SCREENS.filter(s => s.kind === 'desk').length} web screens · ${SCREENS.filter(s => s.dark).length} dark versions`;
}

/* ---------- player ---------- */
const P = { seq: null, idx: 0, cur: null, theme: 'light', label: '' };
function openPlayer(id, theme = 'light', seq = null, label = '') {
  P.seq = seq; P.theme = theme; P.label = label;
  document.body.classList.add('playing');
  go(id, true);
}
function go(id, flash) {
  if (!byId[id]) return;
  P.cur = id;
  if (P.seq) { const i = P.seq.indexOf(id); if (i >= 0) P.idx = i; }
  const s = byId[id];
  const st = document.getElementById('stage');
  st.innerHTML = frameHTML(s, P.theme);
  const f = st.firstElementChild;
  const H = window.innerHeight - 150, W = window.innerWidth - 80;
  const z = s.kind === 'desk' ? Math.min(1, W / 1440, H / 960) : Math.min(1.1, H / 876);
  f.style.zoom = z;
  document.getElementById('pl-title').textContent = s.name;
  document.getElementById('pl-step').textContent = P.seq ? `${P.label} · ${P.idx + 1} of ${P.seq.length}` : FLOWS.find(f => f[0] === s.flow)[1];
  document.getElementById('pl-prog').style.width = P.seq ? `${(P.idx + 1) / P.seq.length * 100}%` : '0%';
  document.getElementById('pl-theme').innerHTML = P.theme === 'light' ? `${I('moon')} Dark` : `${I('sun')} Light`;
  if (flash) { st.classList.add('hint'); setTimeout(() => st.classList.remove('hint'), 1400); }
}
function step(d) {
  if (P.seq) { const i = P.idx + d; if (i >= 0 && i < P.seq.length) go(P.seq[i]); return; }
  if (d > 0 && byId[P.cur].next) go(byId[P.cur].next);
  if (d < 0) { const prev = SCREENS.find(s => s.next === P.cur && s.flow === byId[P.cur].flow); if (prev) go(prev.id); }
}
function closePlayer() { document.body.classList.remove('playing'); document.getElementById('stage').innerHTML = ''; }

document.addEventListener('click', e => {
  const play = e.target.closest('[data-play]');
  if (play) { const k = play.dataset.play; const seq = k === 'main' ? MAIN_FLOW : SCREENS.filter(s => s.flow === k).map(s => s.id); openPlayer(seq[0], 'light', seq, k === 'main' ? 'Main flow: Tonight to Take' : FLOWS.find(f => f[0] === k)[1]); return; }
  if (e.target.closest('#pl-close')) return closePlayer();
  if (e.target.closest('#pl-next')) return step(1);
  if (e.target.closest('#pl-prev')) return step(-1);
  if (e.target.closest('#pl-hint')) { document.getElementById('stage').classList.toggle('hint'); return; }
  if (e.target.closest('#pl-theme')) { P.theme = P.theme === 'light' ? 'dark' : 'light'; go(P.cur); return; }
  if (e.target.closest('.zoom button')) { const z = e.target.closest('button').dataset.z; document.documentElement.style.setProperty('--z', z); document.querySelectorAll('.zoom button').forEach(b => b.classList.toggle('on', b.dataset.z === z)); return; }
  const link = e.target.closest('[data-go]');
  if (document.body.classList.contains('playing')) {
    if (link && e.target.closest('#stage')) go(link.dataset.go);
    else if (e.target.id === 'player') closePlayer();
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
  if (e.key.toLowerCase() === 'h') document.getElementById('stage').classList.toggle('hint');
  if (e.key.toLowerCase() === 't') { P.theme = P.theme === 'light' ? 'dark' : 'light'; go(P.cur); }
});
window.addEventListener('resize', () => { if (P.cur && document.body.classList.contains('playing')) go(P.cur); });

/* ---------- start ---------- */
if (qs.get('screen')) {
  document.body.classList.add('solo');
  document.getElementById('solo').innerHTML = frameHTML(byId[qs.get('screen')], qs.get('theme') || 'light');
} else {
  renderBoard();
  if (qs.get('zoom')) document.documentElement.style.setProperty('--z', qs.get('zoom'));
  if (qs.get('play')) document.querySelector(`[data-play="${qs.get('play')}"]`)?.click();
}
