/* Plansy prototype v2 kit: shared parts for every screen.
   Icons: Phosphor Regular (MIT) as the SF Symbols stand-in on iOS and web; Material Symbols Rounded on Android.
   Logo files load from brand/v2/logo/ so they follow the brand. All people, venues and events are made up. */
const LOGO = '../../brand/v2/logo/';
const I = (n, c = '') => `<i class="ph ph-${n} ${c}"></i>`;
const IF = (n, c = '') => `<i class="ph-fill ph-${n} ${c}"></i>`;
const IB = (n, c = '') => `<i class="ph-bold ph-${n} ${c}"></i>`;
const MS = (n, fill = false, c = '') => `<span class="ms ${fill ? 'f' : ''} ${c}">${n}</span>`;
let THEME = 'light'; // set by the gallery while a screen renders, so logo files can switch
const wordmark = (h = 28, variant) => `<img class="wm" src="${LOGO}plansy-wordmark${variant ? '-' + variant : (THEME === 'dark' ? '-dark' : '')}.svg" style="height:${h}px;display:block" alt="Plansy">`;
const appIcon = (s = 60) => `<img src="${LOGO}plansy-icon-rounded.svg" style="width:${s}px;height:${s}px;display:block;border-radius:${Math.round(s * .2237)}px" alt="Plansy">`;
const markImg = (h = 24, variant) => `<img src="${LOGO}plansy-mark${variant ? '-' + variant : (THEME === 'dark' ? '-dark' : '')}.svg" style="height:${h}px;display:block" alt="">`;

/* ---------- photos and avatars ---------- */
function ph(key, { w = 300, h = 375, cls = 'r-lg', style = '', scrim = false, inner = '', top = false } = {}) {
  if (!key) return `<div class="pho none ${cls}" style="${style}"><div class="np">${I('image')}<span>No photo yet</span></div>${inner}</div>`;
  return `<div class="pho ${cls}" style="${style}"><img loading="lazy" src="${photoURL(key, w, h)}" alt="">${scrim ? `<div class="scrim"></div>` : ''}${top ? `<div class="scrim top"></div>` : ''}${inner}</div>`;
}
function av(name, s = 32, extra = '') {
  if (!PEOPLE[name]) return `<span class="av-i" style="width:${s}px;height:${s}px;font-size:${Math.round(s * .4)}px">${name[0]}</span>`;
  return `<img class="av" src="${faceURL(name, s)}" style="width:${s}px;height:${s}px" alt="${name}" ${extra}>`;
}
const avStack = (names, s = 28, { max = 5, out = [], ring = '' } = {}) => `<span class="avs" ${ring ? `style="--ring:${ring}"` : ''}>${names.slice(0, max).map(n => out.includes(n) ? `<span class="out">${av(n, s)}</span>` : av(n, s)).join('')}${names.length > max ? `<span class="more" style="width:${s}px;height:${s}px">+${names.length - max}</span>` : ''}</span>`;
const tillyAv = (s = 32) => `<span class="tilly" style="width:${s}px;height:${s}px;font-size:${s}px">${IF('sparkle')}</span>`;
const seal = () => IF('seal-check', 'seal');

/* ---------- chrome ---------- */
const sbar = (onPhoto = false) => `<div class="sbar ${onPhoto ? 'on-photo' : ''}"><span>6:42</span><span class="ic">${IF('cell-signal-full')}${IF('wifi-high')}${IF('battery-full')}</span></div>`;
const hbar = (onPhoto = false) => `<div class="hbar ${onPhoto ? 'on-photo' : ''}"></div>`;
function tabbar(on) {
  return `<nav class="tabbar">${ACTIVE_TABS.tabs.map(t => `<div class="tab ${on === t.key ? 'on' : ''}" data-go="${t.go}">${t.avatar ? `<img class="tav" src="${faceURL('Amani', 26)}" alt="">` : (on === t.key ? IF(t.icon) : I(t.icon))}${t.dot && on !== t.key ? '<span class="tdot"></span>' : ''}<span>${t.label}</span></div>`).join('')}</nav>`;
}
/* compact nav bar with glass buttons; title appears when the large title scrolls away */
function nav({ back = '', title = '', right = '', onPhoto = false, collapses = true, close = false } = {}) {
  const b = back ? `<div class="gb ${onPhoto ? 'on-photo' : ''}" data-go="${back}">${I(close ? 'x' : 'caret-left')}</div>` : '';
  return `<div class="sbar-bg"></div><div class="nav ${collapses ? 'collapses' : ''}">${b}<span class="ttl ${collapses ? '' : 'show'}">${title}</span><span class="sp"></span>${right}</div>`;
}
const gb = (icon, go = '', { onPhoto = false, dot = false, fill = false } = {}) => `<div class="gb ${onPhoto ? 'on-photo' : ''}" ${go ? `data-go="${go}"` : ''}>${fill ? IF(icon) : I(icon)}${dot ? '<span class="dot"></span>' : ''}</div>`;
const meBtn = () => `<div class="gb av-btn" data-go="me"><img src="${faceURL('Amani', 36)}" alt="Me"></div>`;
const largeTitle = (t, sub = '', right = '') => `<div class="ltb"><div class="ltb-row"><div><span class="lt">${t}</span>${sub}</div>${right}</div></div>`;

/* ---------- buttons ---------- */
const btn = (t, { kind = '', go = '', icon = '', full = true, style = '' } = {}) => `<button class="btn ${kind} ${full ? 'full' : ''}" ${go ? `data-go="${go}"` : ''} style="${style}">${icon ? I(icon) : ''}${t}</button>`;
const dock = (inner, note = '') => `<div class="dock">${inner}${note ? `<div class="note">${note}</div>` : ''}</div>`;
const tag = (t, k = '') => `<span class="tag ${k}">${t}</span>`;

/* ---------- lists ---------- */
function li({ icon = '', iconBg = '', plainIcon = '', img = '', avatar = '', title = '', sub = '', value = '', chev = false, sw = null, go = '', right = '', cls = '', titleCls = '' } = {}) {
  let lead = '';
  if (icon) lead = `<span class="ico" style="background:${iconBg || 'var(--primary)'}">${IF(icon)}</span>`;
  if (plainIcon) lead = `<span class="ico plain">${I(plainIcon)}</span>`;
  if (img) lead = ph(img, { w: 44, h: 44, cls: 'thumb' });
  if (avatar) lead = av(avatar, 40);
  return `<div class="li ${cls}" ${go ? `data-go="${go}"` : ''}>${lead}<div class="grow"><div class="ttl ${titleCls}">${title}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${value ? `<span class="val">${value}</span>` : ''}${right}${sw !== null ? `<span class="sw ${sw ? 'on' : ''}"></span>` : ''}${chev ? I('caret-right', 'chev') : ''}</div>`;
}
const grp = (rows, { head = '', foot = '', cls = '', bigHead = false } = {}) => `${head ? `<div class="grp-h ${bigHead ? 'big' : ''}">${head}</div>` : ''}<div class="grp ${cls}">${rows.join('')}</div>${foot ? `<div class="grp-f">${foot}</div>` : ''}`;
const shelfHead = (t, see = 'See all', go = '') => `<div class="shelf-h"><span class="t2">${t}</span>${see ? `<span class="see" ${go ? `data-go="${go}"` : ''}>${see}</span>` : ''}</div>`;

/* ---------- the one photo card (places and events) ---------- */
function pcard({ p, name, meta, w = 220, ratio = 5 / 4, go = 'place', tagHtml = '', onPhoto = false }) {
  const h = Math.round(w * ratio);
  if (onPhoto) return `<div class="pcard" data-go="${go}" style="width:${w}px">${ph(p, { w, h, scrim: true, style: `width:${w}px;height:${h}px`, inner: `${tagHtml ? `<div class="tl">${tagHtml}</div>` : ''}<div class="ov"><div class="hl">${name}</div><div class="fn" style="color:var(--on-photo-2)">${meta}</div></div>` })}</div>`;
  return `<div class="pcard" data-go="${go}" style="width:${w}px">${ph(p, { w, h, style: `width:${w}px;height:${h}px`, inner: tagHtml ? `<div class="tl">${tagHtml}</div>` : '' })}<div class="nm ell">${name}</div><div class="mt ell">${meta}</div></div>`;
}

/* ---------- stylised Nairobi map (made up), drawn from theme variables ---------- */
function mapArt() {
  const land = 'var(--surface-2)', road = 'var(--surface)', main = 'color-mix(in srgb,var(--warning) 22%,var(--surface))', park = 'color-mix(in srgb,var(--success) 18%,var(--surface-2))', water = 'color-mix(in srgb,var(--primary) 16%,var(--surface-2))', lab = 'var(--text-muted)';
  const t = (x, y, s) => `<text x="${x}" y="${y}" font-family="-apple-system,system-ui" font-weight="600" font-size="11" letter-spacing="1" fill="${lab}">${s}</text>`;
  return `<svg class="map" viewBox="0 0 393 852" preserveAspectRatio="xMidYMid slice"><rect width="393" height="852" style="fill:${land}"/>
  <path d="M-20 470 C60 430 120 510 200 480 S330 410 420 450" style="stroke:${water}" stroke-width="16" fill="none"/>
  <rect x="250" y="120" width="110" height="90" rx="18" style="fill:${park}"/><circle cx="80" cy="610" r="70" style="fill:${park}"/>
  ${[90, 170, 250, 330, 410, 520, 600, 680, 760].map(y => `<path d="M-10 ${y} L410 ${y + 30}" style="stroke:${road}" stroke-width="6"/>`).join('')}
  ${[40, 120, 200, 290, 360].map(x => `<path d="M${x} -10 L${x - 40} 860" style="stroke:${road}" stroke-width="6"/>`).join('')}
  <path d="M-20 290 C80 270 160 340 240 310 S360 240 420 260" style="stroke:${main}" stroke-width="11" fill="none"/>
  <path d="M170 -20 C190 150 150 320 210 480 S230 700 200 870" style="stroke:${main}" stroke-width="11" fill="none"/>
  ${t(22, 330, 'WESTLANDS')}${t(262, 110, 'PARKLANDS')}${t(222, 380, 'KILELESHWA')}${t(30, 540, 'LAVINGTON')}${t(250, 560, 'KILIMANI')}</svg>`;
}

/* ---------- content shared by screens (made up) ---------- */
const CREW = ['Amani', 'Wanjiru', 'Kamau', 'Brian', 'Achieng'];
const PLACES = {
  saffron: { name: 'Saffron Yard', meta: 'Indian grill · Westlands · KSh 2,400', short: 'Indian grill · Westlands' },
  lantern: { name: 'Lantern House', meta: 'Rooftop grill · Westlands · KSh 1,800', short: 'Rooftop grill · Westlands' },
  kiko: { name: "Kiko's Kitchen", meta: 'Street food · Westlands · KSh 900', short: 'Street food · Westlands' },
  mercato: { name: 'Mercato Verde', meta: 'Italian · Kilimani · KSh 2,000', short: 'Italian · Kilimani' },
  kanzi: { name: 'Kanzi Rooftop', meta: 'Cocktails · Kilimani · KSh 2,000', short: 'Cocktails · Kilimani' },
  skyline: { name: 'Skyline Terrace', meta: 'Grill and shisha · Westlands · KSh 1,600', short: 'Grill · Westlands' },
  bean: { name: 'Bean & Bloom', meta: 'Café · Kilimani · KSh 1,200', short: 'Café · Kilimani' },
};
