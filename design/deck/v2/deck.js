/* Plansy deck engine: scaling, navigation, staged motion, phone flows. Shared by both decks. */
{
  const D = document, root = D.documentElement;
  root.classList.add('js');
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const WIDE = matchMedia('(min-width: 960px) and (min-height: 540px)');
  const deck = D.querySelector('.deck');
  const slides = [...D.querySelectorAll('.slide')];
  const n = slides.length;
  slides.forEach((s, i) => { s.id = 's' + (i + 1); s.setAttribute('aria-label', 'Slide ' + (i + 1) + ' of ' + n); });

  /* scale the 1600 x 900 canvas to the window */
  const fit = () => root.style.setProperty('--k', Math.min(innerWidth / 1600, innerHeight / 900).toFixed(4));
  fit();
  addEventListener('resize', fit);

  /* chrome: progress bar, counter, prev/next, notes */
  const bar = D.createElement('div'); bar.className = 'progress'; D.body.appendChild(bar);
  const chrome = D.createElement('nav'); chrome.className = 'chrome'; chrome.setAttribute('aria-label', 'Slides');
  chrome.innerHTML = '<button type="button" data-go="-1" aria-label="Previous slide">&#8593;</button><span class="count" aria-live="polite"></span><button type="button" data-go="1" aria-label="Next slide">&#8595;</button>';
  D.body.appendChild(chrome);
  const hint = D.createElement('div'); hint.className = 'hint'; hint.textContent = 'Arrow keys to move · N for speaker notes'; D.body.appendChild(hint);
  setTimeout(() => { hint.style.transition = 'opacity .6s'; hint.style.opacity = '0'; }, 6000);
  const notes = D.createElement('div'); notes.className = 'notes-panel'; notes.hidden = true; D.body.appendChild(notes);
  const count = chrome.querySelector('.count');
  let cur = -1;

  const go = i => {
    i = Math.max(0, Math.min(n - 1, i));
    slides[i].scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth', block: 'start' });
  };
  chrome.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(cur + +b.dataset.go); });
  addEventListener('keydown', e => {
    if (e.target.closest('input, textarea, select')) return;
    const k = e.key;
    if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(k)) { e.preventDefault(); go(cur + 1); }
    else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(k)) { e.preventDefault(); go(cur - 1); }
    else if (k === 'Home') { e.preventDefault(); go(0); }
    else if (k === 'End') { e.preventDefault(); go(n - 1); }
    else if (k.toLowerCase() === 'n') { notes.hidden = !notes.hidden; showNotes(); }
  });
  const showNotes = () => {
    if (notes.hidden || cur < 0) return;
    const a = slides[cur].querySelector('.notes');
    notes.textContent = a ? a.textContent.trim() : 'No notes for this slide.';
  };

  /* timelines: [data-at] elements get .go at their time after the slide arrives */
  const timers = new WeakMap();
  const runTimeline = s => {
    const list = [];
    s.querySelectorAll('[data-at]').forEach(el => {
      const fire = () => { el.classList.add('go'); if (el.dataset.text != null) { el.dataset.orig ??= el.textContent; el.textContent = el.dataset.text; } };
      if (RM.matches) fire(); else list.push(setTimeout(fire, +el.dataset.at));
    });
    timers.set(s, list);
  };
  const clearTimeline = s => {
    (timers.get(s) || []).forEach(clearTimeout);
    s.querySelectorAll('[data-at]').forEach(el => { el.classList.remove('go'); if (el.dataset.orig != null) el.textContent = el.dataset.orig; });
  };

  /* flows: a phone that steps through screens; steps[i] says where you tap on screen i */
  class Flow {
    constructor(el) {
      this.el = el; this.t = null; this.i = 0;
      this.shots = [...el.querySelectorAll('.shot')];
      this.items = [...el.querySelectorAll('.steps li')];
      this.tap = el.querySelector('.tap');
      this.items.forEach((li, k) => {
        li.tabIndex = 0; li.setAttribute('role', 'button');
        const pick = () => { this.stop(); this.show(k); };
        li.addEventListener('click', pick);
        li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pick(); } });
      });
      const r = el.querySelector('.replay');
      if (r) r.addEventListener('click', () => { this.stop(); this.show(0); if (!RM.matches) this.t = setTimeout(() => this.play(), 500); });
      this.show(0);
    }
    show(i) {
      this.i = i;
      this.shots.forEach((s, k) => { s.classList.toggle('cur', k === i); s.classList.toggle('prev', k < i); });
      this.items.forEach((li, k) => { li.classList.toggle('cur', k === i); li.classList.toggle('done', k < i); });
      this.el.classList.toggle('end', i === this.shots.length - 1);
      this.el.dispatchEvent(new CustomEvent('step', { detail: i }));
    }
    start() { this.stop(); this.show(0); if (!RM.matches) this.t = setTimeout(() => this.play(), +(this.el.dataset.delay || 1400)); }
    play() {
      if (this.i >= this.shots.length - 1) { this.t = null; return; }
      const li = this.items[this.i], tp = li && li.dataset.tap;
      if (tp && this.tap) {
        const [x, y] = tp.split(',');
        this.tap.style.left = x + '%'; this.tap.style.top = y + '%';
        this.tap.classList.remove('hit'); void this.tap.offsetWidth; this.tap.classList.add('hit');
      }
      this.t = setTimeout(() => { this.show(this.i + 1); this.t = setTimeout(() => this.play(), +(this.el.dataset.dwell || 2700)); }, tp ? 620 : 0);
    }
    stop() { clearTimeout(this.t); this.t = null; }
  }
  D.querySelectorAll('[data-flow]').forEach(el => { el._flow = new Flow(el); });

  const enter = s => { s.classList.add('on'); runTimeline(s); s.querySelectorAll('[data-flow]').forEach(f => f._flow.start()); };
  const leave = s => { s.classList.remove('on'); clearTimeline(s); s.querySelectorAll('[data-flow]').forEach(f => { f._flow.stop(); f._flow.show(0); }); };

  /* the slide crossing the middle band of the window is the current one.
     Wide: only that slide is "on", so motion replays when you come back.
     Narrow (phone): a slide turns "on" as soon as it scrolls into view and stays on,
     so nothing goes blank while it is still on screen. */
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      const s = en.target, i = slides.indexOf(s);
      if (en.isIntersecting) {
        if (!s.classList.contains('on')) enter(s);
        cur = i;
        count.textContent = (i + 1) + ' / ' + n;
        bar.style.setProperty('--p', ((i + 1) / n).toFixed(4));
        try { history.replaceState(null, '', '#s' + (i + 1)); } catch (e) {}
        showNotes();
      } else if (s.classList.contains('on') && WIDE.matches) leave(s);
    });
  }, { root: null, rootMargin: '-45% 0px -45% 0px', threshold: 0 });
  const seen = new IntersectionObserver(entries => {
    entries.forEach(en => { if (en.isIntersecting && !WIDE.matches && !en.target.classList.contains('on')) enter(en.target); });
  }, { root: null, rootMargin: '0px 0px -12% 0px', threshold: 0 });
  slides.forEach(s => seen.observe(s));
  slides.forEach(s => io.observe(s));

  const start = () => {
    const m = /^#s(\d+)$/.exec(location.hash);
    if (m) { const i = +m[1] - 1; if (slides[i]) slides[i].scrollIntoView({ block: 'start' }); }
  };
  start();
}

/* live (HTML-drawn) phone screens are laid out at 393 x 852 and scaled to the frame */
{
  const ro = new ResizeObserver(es => es.forEach(e => e.target.style.setProperty('--ps', (e.target.clientWidth / 393).toFixed(4))));
  document.querySelectorAll('.scr').forEach(s => { if (s.querySelector('.live')) ro.observe(s); });
}
