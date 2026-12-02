/* Plansy prototype v2 kit (v3, G0, 2 Dec 2026): shared parts for every screen. Reference: KIT.md.
   Icons: Phosphor Regular (MIT) as the SF Symbols stand-in on iOS and web; Material Symbols Rounded on Android.
   Logo files load from brand/v2/logo/ so they follow the brand. All people, venues and events are made up.
   Names that screen files already declare at top level (card, stars, whoIn, radio, meter, step, cdown,
   sheetBehind, go, oc, ob, src) are NOT used here, so every file still loads. */
const LOGO = '../../brand/v2/logo/';
const I = (n, c = '') => `<i class="ph ph-${n} ${c}"></i>`;
const IF = (n, c = '') => `<i class="ph-fill ph-${n} ${c}"></i>`;
const IB = (n, c = '') => `<i class="ph-bold ph-${n} ${c}"></i>`;
const MS = (n, fill = false, c = '') => `<span class="ms ${fill ? 'f' : ''} ${c}">${n}</span>`;
let THEME = 'light'; // set by the gallery while a screen renders, so logo files can switch
const wordmark = (h = 28, variant) => `<img class="wm" src="${LOGO}plansy-wordmark${variant ? '-' + variant : (THEME === 'dark' ? '-dark' : '')}.svg" style="height:${h}px;display:block" alt="Plansy">`;
const appIcon = (s = 60) => `<img src="${LOGO}plansy-icon-rounded.svg" style="width:${s}px;height:${s}px;display:block;border-radius:${Math.round(s * .2237)}px" alt="Plansy">`;
const markImg = (h = 24, variant) => `<img src="${LOGO}plansy-mark${variant ? '-' + variant : (THEME === 'dark' ? '-dark' : '')}.svg" style="height:${h}px;display:block" alt="">`;
const cx = (...c) => c.filter(Boolean).join(' ');
const goAttr = go => go ? ` data-go="${go}"` : '';

/* Allergen icon slot. G3 draws the set (one line weight, Phosphor style). Until then: a neutral glyph.
   Register drawn icons as ALLERGEN_ICONS.peanut = '<svg …>' and every helper picks them up. */
const ALLERGEN_ICONS = {};
const allergenIcon = key => ALLERGEN_ICONS[key] || I('warning-diamond');

/* ---------- photos and avatars ---------- */
/* scrim: true (soft, 62% high) · 'strong' (3+ lines of text, 78% high) · 'full' · 'side' (wide web heroes; add a bottom one too with both:true)
   pos: object-position, e.g. 'center 30%' to lift the subject away from the text */
function ph(key, { w = 300, h = 375, cls = 'r-lg', style = '', scrim = false, inner = '', top = false, pos = '', both = false } = {}) {
  if (!key) return `<div class="pho none ${cls}" style="${style}"><div class="np">${I('image')}<span>No photo yet</span></div>${inner}</div>`;
  const s = scrim === true ? '' : scrim;
  const scr = scrim ? `<div class="scrim ${s}"></div>${both && s === 'side' ? '<div class="scrim strong"></div>' : ''}` : '';
  return `<div class="pho ${cls}" style="${style}"><img loading="lazy" src="${photoURL(key, w, h)}" alt=""${pos ? ` style="object-position:${pos}"` : ''}>${scr}${top ? `<div class="scrim top"></div>` : ''}${inner}</div>`;
}
function av(name, s = 32, extra = '') {
  if (!PEOPLE[name]) return `<span class="av-i" style="width:${s}px;height:${s}px;font-size:${Math.round(s * .4)}px">${name[0]}</span>`;
  return `<img class="av" src="${faceURL(name, s)}" style="width:${s}px;height:${s}px" alt="${name}" ${extra}>`;
}
const avStack = (names, s = 28, { max = 5, out = [], ring = '', more = 0 } = {}) => { const extra = (names.length > max ? names.length - max : 0) + more; return `<span class="avs" ${ring ? `style="--ring:${ring}"` : ''}>${names.slice(0, max).map(n => out.includes(n) ? `<span class="out">${av(n, s)}</span>` : av(n, s)).join('')}${extra ? `<span class="more" style="width:${s}px;height:${s}px">+${extra}</span>` : ''}</span>`; };
const tillyAv = (s = 32) => `<span class="tilly" style="width:${s}px;height:${s}px;font-size:${s}px">${IF('sparkle')}</span>`;
const seal = () => IF('seal-check', 'seal');

/* ---------- chrome ---------- */
const sbar = (onPhoto = false, time = '6:42') => `<div class="sbar ${onPhoto ? 'on-photo' : ''}"><span>${time}</span><span class="ic">${IF('cell-signal-full')}${IF('wifi-high')}${IF('battery-full')}</span></div>`;
const hbar = (onPhoto = false) => `<div class="hbar ${onPhoto ? 'on-photo' : ''}"></div>`;
function tabbar(on) {
  return `<nav class="tabbar">${ACTIVE_TABS.tabs.map(t => `<div class="tab ${on === t.key ? 'on' : ''}" data-go="${t.go}">${t.avatar ? `<img class="tav" src="${faceURL('Amani', 26)}" alt="">` : (on === t.key ? IF(t.icon) : I(t.icon))}${t.dot && on !== t.key ? '<span class="tdot"></span>' : ''}<span>${t.label}</span></div>`).join('')}</nav>`;
}
/* compact nav bar with glass buttons; title appears when the large title scrolls away */
function nav({ back = '', title = '', right = '', onPhoto = false, collapses = true, close = false } = {}) {
  const b = back ? `<div class="gb ${onPhoto ? 'on-photo' : ''}" data-go="${back}">${I(close ? 'x' : 'caret-left')}</div>` : '';
  return `<div class="sbar-bg"></div><div class="nav ${collapses ? 'collapses' : ''}">${b}<span class="ttl ${collapses ? '' : 'show'}">${title}</span><span class="sp"></span>${right}</div>`;
}
/* glass icon button, 44pt (size:'sm' = 36 inside sheets and bars) */
const gb = (icon, go = '', { onPhoto = false, dot = false, fill = false, size = '', pill = '' } = {}) => `<div class="${cx('gb', onPhoto && 'on-photo', size, pill && 'pill')}"${goAttr(go)}>${fill ? IF(icon) : I(icon)}${pill ? ` ${pill}` : ''}${dot ? '<span class="dot"></span>' : ''}</div>`;
const iconBtn = (icon, opts = {}) => gb(icon, opts.go || '', opts);
const meBtn = () => `<div class="gb av-btn" data-go="me"><img src="${faceURL('Amani', 36)}" alt="Me"></div>`;
const largeTitle = (t, sub = '', right = '') => `<div class="ltb"><div class="ltb-row"><div><span class="lt">${t}</span>${sub}</div>${right}</div></div>`;

/* ---------- buttons ----------
   btn(label, {kind, size, icon, iconAfter, full, go, disabled, loading})
   kind: '' (filled) · 'tinted' · 'plain' · 'ghost' · 'danger' · 'plain danger' · 'on-photo' · 'tinted on-photo'
   size: 'lg' (50, default, the one main action) · 'md' (44, inline) · 'sm' (34 drawn, 44 hit; in rows). Old calls with kind:'tinted sm' still work. */
const btn = (t, { kind = '', size = '', go = '', icon = '', iconAfter = '', full = true, style = '', disabled = false, loading = false } = {}) =>
  `<button class="${cx('btn', kind, size !== 'lg' && size, full && 'full', disabled && 'disabled', !t && 'icon')}"${goAttr(go)}${style ? ` style="${style}"` : ''}${disabled ? ' disabled' : ''}>${loading ? '<span class="spin"></span>' : icon ? I(icon) : ''}${t}${iconAfter ? I(iconAfter) : ''}</button>`;
const btnRow = (...btns) => `<div class="btns">${btns.join('')}</div>`;
const dock = (inner, note = '') => `<div class="dock">${inner}${note ? `<div class="note">${note}</div>` : ''}</div>`;

/* ---------- tags and status ----------
   tag(text, tone) — old form, tone a string. Or tag(text, {tone, icon, size:'sm', live, glass})
   tones: '' neutral · pri (new, buzz) · live · ok · wn · er · tilly (Tilly and Maybe only) · line · age · glass
   Limits: one tag per card, row or photo; three at most in a page header (tags() enforces it). */
const tag = (t, o = '') => {
  if (typeof o === 'string') return `<span class="tag ${o}">${t}</span>`;
  const { tone = '', icon = '', size = '', live = false, glass = false, fill = true } = o;
  return `<span class="${cx('tag', tone, size, live && 'live', glass && 'glass')}">${icon ? (fill ? IF(icon) : I(icon)) : ''}${t}</span>`;
};
const tags = (items, max = 3) => `<div class="tags">${items.slice(0, max).join('')}</div>`;
/* inline status with no fill: statusText('Open till 11pm', {tone:'ok', icon:'clock'}). dot:true draws a dot instead of an icon */
const statusText = (t, { tone = '', icon = '', dot = false } = {}) => `<span class="${cx('stx', tone, dot && 'dot')}">${icon ? IF(icon) : ''}${t}</span>`;
const countBadge = (n, tone = '') => `<span class="cnt ${tone}">${n}</span>`;
const kbd = k => `<span class="kbd-h">${k}</span>`;
const codeText = t => `<span class="code-t">${t}</span>`;
/* kept for older calls: small fact badge on a page (now the same family as tag). k: pri, ok, wn, er, tilly, age, line, sm */
const factBadge = (t, { icon = '', k = '', fill = true } = {}) => `<span class="bdg ${k}">${icon ? (fill ? IF(icon) : I(icon)) : ''}${t}</span>`;
const factBadges = (items, style = '') => `<div class="bdgs" style="${style}">${items.join('')}</div>`;
const unreadDot = () => '<span class="udot"></span>';

/* ---------- fields ----------
   field({label, value, placeholder, helper, error, icon, trailing, focus, disabled, float, multiline, size})
   Label above (footnote-em), field 52 high, helper under. error: a string shows red helper text. float: label inside, 56 high. */
function field({ label = '', value = '', placeholder = '', helper = '', error = '', icon = '', trailing = '', focus = false, disabled = false, float = false, multiline = false, size = '', caret = focus } = {}) {
  const txt = value ? `<span class="fv">${value}${caret ? '<span class="caret" style="height:20px;margin-left:1px"></span>' : ''}</span>` : `<span class="fv ph-t">${caret ? '<span class="caret" style="height:20px;margin-right:1px"></span>' : ''}${placeholder}</span>`;
  const box = `<div class="${cx('field', focus && 'focus', error && 'err', disabled && 'dis', float && 'float', multiline && 'area', size)}">${icon ? I(icon) : ''}${float ? `<span class="fl-l">${label}</span>` : ''}${txt}${trailing ? `<span class="tr-a">${trailing}</span>` : ''}</div>`;
  const help = error ? `<div class="tf-h">${IF('warning-circle')}${error}</div>` : helper ? `<div class="tf-h">${helper}</div>` : '';
  return `<div class="${cx('tf', error && 'err')}">${label && !float ? `<div class="tf-l">${label}</div>` : ''}${box}${help}</div>`;
}
/* phone field with the Kenya code; same in onboarding, party guest and booking */
const phoneField = ({ label = 'Phone number', value = '', placeholder = '712 345 678', helper = '', error = '', focus = false, cc = '+254', country = 'KE' } = {}) =>
  `<div class="${cx('tf', error && 'err')}">${label ? `<div class="tf-l">${label}</div>` : ''}<div class="${cx('field phone', focus && 'focus', error && 'err')}"><span class="cc"><span class="fg">${country}</span>${cc}${I('caret-down')}</span>${value ? `<span class="fv tnum">${value}${focus ? '<span class="caret" style="height:20px;margin-left:1px"></span>' : ''}</span>` : `<span class="fv ph-t">${placeholder}</span>`}</div>${error ? `<div class="tf-h">${IF('warning-circle')}${error}</div>` : helper ? `<div class="tf-h">${helper}</div>` : ''}</div>`;
/* search field. size: '' (40) · 'lg' (48, over maps and photos with glass:true) · 'desk' (36). cancel:true adds the plain Cancel */
const searchField = ({ placeholder = 'Search', value = '', size = '', glass = false, mic = false, clear = false, cancel = false, go = '', icon = 'magnifying-glass' } = {}) => {
  const f = `<div class="${cx('search', size, glass && 'glass', value && 'filled')}"${goAttr(go)}>${I(icon)}<span class="q">${value || placeholder}</span>${clear && value ? IF('x-circle', 'clear') : ''}${mic && !value ? I('microphone', 'mic') : ''}</div>`;
  return cancel ? `<div class="search-wrap"><div class="grow">${f}</div><span class="cancel">Cancel</span></div>` : f;
};
/* code entry: otp('48', 2) shows 4 and 8 with the cursor on the third cell */
const otp = (digits = '', cur = digits.length, n = 6) => `<div class="code">${Array.from({ length: n }, (_, i) => `<span class="${i === cur ? 'cur' : ''}">${digits[i] || (i === cur ? '<span class="caret"></span>' : '')}</span>`).join('')}</div>`;
/* a form row that opens a picker: selectRow('Party size', '5 people') */
const selectRow = (title, value, { go = '', icon = '', iconBg = '', sub = '' } = {}) => li({ title, sub, value, icon, iconBg, go, right: I('caret-up-down', 'chev') });
/* inline sort or filter menu: menuBtn('Best match') */
const menuBtn = (label, go = '') => `<span class="menu-btn"${goAttr(go)}>${label}${IB('caret-up-down')}</span>`;

/* ---------- controls ---------- */
/* segmented control: seg(['Plans','Crews'], 0, {size:'sm', inline:true}). items may be [label, icon] */
const seg = (items, on = 0, { size = '', inline = false, cls = '', style = '' } = {}) => `<div class="${cx('seg', size, inline && 'inline', cls)}"${style ? ` style="${style}"` : ''}>${items.map((it, i) => { const [t, ic] = Array.isArray(it) ? it : [it]; return `<div class="${i === on ? 'on' : ''}">${ic ? I(ic) : ''}${t}</div>`; }).join('')}</div>`;
/* chip(label, {on, icon, count, check, x, add, out, glass, size:'sm', react, go}). Selected = ink; check:true adds the tick for multi-select */
const chip = (t, { on = false, icon = '', count = '', check = false, x = false, add = false, out = false, glass = false, size = '', react = false, dis = false, go = '' } = {}) =>
  `<span class="${cx('chip', on && 'on', glass && 'glass', size, add && 'add', out && 'out', x && 'x', react && 'react', dis && 'dis')}"${goAttr(go)}>${add ? I('plus') : on && check ? IB('check') : icon ? (on ? IF(icon) : I(icon)) : ''}${t}${count !== '' ? ` <b>${count}</b>` : ''}${x ? I('x') : ''}</span>`;
const chips = (items, { wrap = false, style = '' } = {}) => `<div class="${cx('chips', wrap && 'wrap')}"${style ? ` style="${style}"` : ''}>${items.join('')}</div>`;
/* switch: toggle(true) · toggle(false, {size:'sm'}) */
const toggle = (on = false, { size = '', disabled = false } = {}) => `<span class="${cx('sw', on && 'on', size, disabled && 'dis')}"></span>`;
/* checkbox / radio: check(true) circle 24 · check(false, {shape:'square'}) · check(true, {done:true}) green */
const check = (on = false, { shape = 'circle', done = false, disabled = false } = {}) => `<span class="${cx('check', on && (done ? 'done' : 'on'), shape === 'square' && 'sq', disabled && 'dis')}">${IB('check')}</span>`;
/* choice tile: tile({label, sub, icon, value, photo, on, allergen, lg, center}). Grid: tiles([...], 3) */
const tile = ({ label = '', sub = '', icon = '', value = '', photo = '', on = false, allergen = '', lg = false, center = false, go = '', badge = true } = {}) =>
  `<div class="${cx('tile', on && 'on', lg && 'lg', center && 'center', photo && 'photo')}"${goAttr(go)}>${photo ? ph(photo, { w: 240, h: 240, cls: '', scrim: 'strong' }) : ''}${on && badge ? `<span class="selbadge">${IB('check')}</span>` : ''}${allergen ? `<span class="ic">${allergenIcon(allergen)}</span>` : icon ? `<span class="ic">${on ? IF(icon) : I(icon)}</span>` : ''}${value ? `<span class="val">${value}</span>` : ''}${label ? `<span class="lab">${label}</span>` : ''}${sub ? `<span class="sub">${sub}</span>` : ''}</div>`;
const tiles = (items, cols = 2, style = '') => `<div class="tiles" style="--cols:${cols};${style}">${items.join('')}</div>`;
/* choice card: a selectable row card with a radio on the right (Re-plan, booking method, new plan) */
const choice = ({ title = '', sub = '', lead = '', on = false, go = '', multi = false } = {}) => `<div class="${cx('choice', on && 'on')}"${goAttr(go)}>${lead}<div class="grow"><div class="ttl">${title}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${check(on, { shape: multi ? 'square' : 'circle' })}</div>`;
/* slider: slider({value:.6}) or range slider({range:[.2,.7]}); ticks: ['7pm','8pm','9pm'] spread evenly; on: index of the bold tick */
function slider({ value = .5, range = null, ticks = [], on = -1 } = {}) {
  const [a, b] = range || [0, value];
  const kn = p => `<span class="kn" style="left:${p * 100}%"></span>`;
  return `<div class="sld"><span class="tr"></span><span class="fl" style="${range ? `left:${a * 100}%;width:${(b - a) * 100}%` : `left:-14px;width:calc(${b * 100}% + 14px)`}"></span>${range ? kn(a) : ''}${kn(b)}</div>${ticks.length ? `<div class="sld-ticks">${ticks.map((t, i) => `<span class="${i === on ? 'on' : ''}" style="left:${ticks.length > 1 ? i / (ticks.length - 1) * 100 : 0}%">${t}</span>`).join('')}</div>` : ''}`;
}
/* stepper: stepper(5, {min:1, max:12}) */
const stepper = (v, { min = -Infinity, max = Infinity } = {}) => `<span class="stp"><span class="b ${v <= min ? 'off' : ''}">${I('minus')}</span><span class="v">${v}</span><span class="b ${v >= max ? 'off' : ''}">${I('plus')}</span></span>`;

/* ---------- lists ----------
   li({lead, icon, iconBg, iconNeutral, plainIcon, img, imgLg, avatar, avatarBadge, title, sub, value, value2, chev, sw, check, rank, go, right, cls, titleCls, top, danger})
   lead: raw HTML for the leading slot (e.g. withBadge(av('Brian',40),'car')). value2: [big, small] two-line value.
   check: true shows the iOS trailing checkmark (single choice in a list). */
function li({ lead = '', icon = '', iconBg = '', iconNeutral = false, plainIcon = '', img = '', imgLg = false, avatar = '', avatarBadge = '', avatarBadgeBg = 'var(--primary-fill)', title = '', sub = '', value = '', value2 = null, chev = false, sw = null, check: ck = false, rank = '', go = '', right = '', cls = '', titleCls = '', top = false, danger = false } = {}) {
  let L = lead;
  if (!L && icon) L = `<span class="ico ${iconNeutral ? 'neutral' : ''}" style="background:${iconBg || 'var(--primary-fill)'}">${IF(icon)}</span>`;
  if (!L && plainIcon) L = `<span class="ico plain">${I(plainIcon)}</span>`;
  if (!L && img) L = ph(img, { w: imgLg ? 72 : 44, h: imgLg ? 72 : 44, cls: `thumb ${imgLg ? 'lg' : ''}` });
  if (!L && avatar) L = avatarBadge ? withBadge(av(avatar, 40), avatarBadge, avatarBadgeBg) : av(avatar, 40);
  return `<div class="${cx('li', cls, top && 'top', danger && 'danger')}"${goAttr(go)}>${rank !== '' ? `<span class="rank">${rank}</span>` : ''}${L}<div class="grow"><div class="ttl ${titleCls}">${title}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${value ? `<span class="val">${value}</span>` : ''}${value2 ? `<span class="v2"><b>${value2[0]}</b><span>${value2[1] || ''}</span></span>` : ''}${right}${sw !== null ? toggle(sw) : ''}${ck ? IB('check', 'ckm') : ''}${chev ? I('caret-right', 'chev') : ''}</div>`;
}
/* grouped list. head: footnote header; bigHead:true = section title (Title 2). style: layout only (margins) */
const grp = (rows, { head = '', foot = '', cls = '', bigHead = false, style = '' } = {}) => `${head ? `<div class="grp-h ${bigHead ? 'big' : ''}">${head}</div>` : ''}<div class="grp ${cls}"${style ? ` style="${style}"` : ''}>${rows.join('')}</div>${foot ? `<div class="grp-f">${foot}</div>` : ''}`;
/* section header, two styles only: 'shelf' (Title 2 + See all) and 'group' (footnote above a grouped list) */
const shelfHead = (t, see = 'See all', go = '') => `<div class="shelf-h"><span class="t2">${t}</span>${see ? `<span class="see" ${go ? `data-go="${go}"` : ''}>${see}</span>` : ''}</div>`;
const secHead = (t, { level = 'shelf', see = '', go = '', sub = '' } = {}) => level === 'group' ? `<div class="grp-h">${t}</div>` : `<div class="sec-h"><div><span class="t2">${t}</span>${sub ? `<span class="sub">${sub}</span>` : ''}</div>${see ? `<span class="see"${goAttr(go)}>${see}</span>` : ''}</div>`;

/* ---------- containers: three kinds of card ----------
   kitCard(inner, {pad:'dense'|'flush', sel, lead, hero, raised, go})   plain surface, r16, 16 padding, one surface step from its parent
   callout({icon, title, body, tone})                                  tinted note: pri, ok, wn, er, tilly, '' neutral
   hero: r24 pass or poster card (with raised:true when it floats over a photo or map) */
const kitCard = (inner, { pad = '', sel = false, lead = false, hero = false, raised = false, go = '', cls = '', style = '' } = {}) => `<div class="${cx('card', pad, sel && 'sel', lead && 'lead', hero && 'hero', raised && 'raised', cls)}"${goAttr(go)}${style ? ` style="${style}"` : ''}>${inner}</div>`;
const callout = ({ icon = 'info', title = '', body = '', tone = '', action = '' } = {}) => `<div class="${cx('callout', tone)}">${IF(icon)}<div class="grow">${title ? `<div class="ct">${title}</div>` : ''}${body ? `<div class="cb">${body}</div>` : ''}${action ? `<div class="mt-2">${action}</div>` : ''}</div></div>`;
const hr = () => '<div class="hr"></div>';
/* stats: stats([['14','plans'],['11','booked'],['4.4','avg', 'star']], {tiles:false}) */
const stat = (v, l, icon = '') => `<div class="stat"><div class="v">${icon ? IF(icon) : ''}${v}</div><div class="l">${l}</div></div>`;
const stats = (cells, { tiles: tl = false, style = '' } = {}) => `<div class="${cx('stats', tl && 'tiles')}" style="--cols:${cells.length};${style}">${cells.map(([v, l, ic]) => stat(v, l, ic)).join('')}</div>`;

/* ---------- the one photo card (places and events) ----------
   Rule: name, one meta line, one social or rating line (sub). Freshness only on Trending, Place and Ask. */
function pcard({ p, name, meta, w = 220, ratio = 5 / 4, go = 'place', tagHtml = '', onPhoto = false, sub = '' }) {
  const h = Math.round(w * ratio);
  if (onPhoto) return `<div class="pcard" data-go="${go}" style="width:${w}px">${ph(p, { w, h, scrim: 'strong', style: `width:${w}px;height:${h}px`, inner: `${tagHtml ? `<div class="tl">${tagHtml}</div>` : ''}<div class="ov"><div class="hl">${name}</div><div class="fn" style="color:var(--on-photo-2)">${meta}</div></div>` })}${sub ? `<div class="pc-sub">${sub}</div>` : ''}</div>`;
  return `<div class="pcard" data-go="${go}" style="width:${w}px">${ph(p, { w, h, style: `width:${w}px;height:${h}px`, inner: tagHtml ? `<div class="tl">${tagHtml}</div>` : '' })}<div class="nm ell">${name}</div><div class="mt ell">${meta}</div>${sub ? `<div class="pc-sub">${sub}</div>` : ''}</div>`;
}

/* ---------- sheets ---------- */
/* sheetHead({title, sub, left:'close'|'back'|'', back:'screen-id', right:'Done'|html, rightGo}). Close is always on the left */
const sheetHead = ({ title = '', sub = '', left = 'close', back = '', right = '', rightGo = '', grab = true } = {}) =>
  `${grab ? '<div class="grab"></div>' : ''}<div class="sheet-h">${left ? `<div class="gb"${goAttr(back)}>${I(left === 'back' ? 'caret-left' : 'x')}</div>` : '<span class="spacer"></span>'}<span class="ttl">${title}${sub ? `<span class="s">${sub}</span>` : ''}</span>${right ? (right.startsWith('<') ? right : `<span class="act-r"${goAttr(rightGo)}>${right}</span>`) : '<span class="spacer"></span>'}</div>`;

/* ---------- Tilly: one line style everywhere ---------- */
/* tillyLine('Saffron Yard fits all 5 diets.') · tillyLine(text, {card:true}) for a tinted note */
const tillyLine = (t, { card = false, style = '' } = {}) => `<div class="${cx('tl-line', card && 'card')}"${style ? ` style="${style}"` : ''}>${tillyAv(28)}<div class="grow">${t}</div></div>`;
/* chat composer: composer({placeholder, chips:[chip(...)]}) */
const composer = ({ placeholder = 'Message', chips: ch = [], plus = true } = {}) => `<div class="composer">${ch.length ? `<div class="chips" style="padding:0">${ch.join('')}</div>` : ''}<div class="bar-r">${plus ? `<span class="cb">${I('plus')}</span>` : ''}<span class="fld">${placeholder}</span><span class="cb send">${IB('arrow-up')}</span></div></div>`;

/* ---------- people ---------- */
/* avatar with a status ring and a word under it. state: in, maybe, wait, out.
   PRIVACY: on shared screens only In is shown by name. Use crewIn() there; ringAv(name,'maybe'|'out') only on your own private view. */
const ringAv = (name, state = 'in', s = 44, label = '') => `<div class="rav ${state}"><span class="r">${av(name, s)}</span><span class="n ell">${name}</span><span class="st">${label || { in: 'In', maybe: 'Maybe', wait: 'Waiting', out: "Can't come" }[state]}</span></div>`;
/* a count bubble in the same row as ringAv: ringCount(2, 'Waiting') */
const ringCount = (n, label = 'More', s = 44) => `<div class="rav wait"><span class="r"><span class="cnt-c" style="width:${s}px;height:${s}px">+${n}</span></span><span class="n ell">${n} more</span><span class="st">${label}</span></div>`;
/* small icon on the corner of an avatar or tile (activity type, status) */
const withBadge = (lead, icon, bg = 'var(--primary-fill)') => `<span class="av-wrap">${lead}<span class="st" style="background:${bg}">${IF(icon)}</span></span>`;

/* ---------- progress ---------- */
/* barProgress(.25) · barProgress(.25, '', {tone:'ok', size:'md'}) */
const barProgress = (f, style = '', { tone = '', size = '' } = {}) => `<div class="${cx('bar', tone, size)}" style="${style}"><span style="width:${Math.round(f * 100)}%"></span></div>`;
const barSeg = (n, of, { tone = '', size = '' } = {}) => `<div class="${cx('bar-seg', tone, size)}">${Array.from({ length: of }, (_, i) => `<span class="${i < n ? 'on' : ''}"></span>`).join('')}</div>`;
/* tally([in, maybe, pass]) — counts only, never names */
const tally = ([a = 0, b = 0, c = 0]) => { const t = a + b + c || 1; return `<div class="tally">${a ? `<span class="in" style="width:${a / t * 100}%"></span>` : ''}${b ? `<span class="maybe" style="width:${b / t * 100}%"></span>` : ''}${c ? `<span class="pass" style="width:${c / t * 100}%"></span>` : ''}</div>`; };
/* ringProgress(.6, {size:72, stroke:8, inner:'<b class="num">7</b>'}). No glow */
const ringProgress = (f, { size = 64, stroke = 8, tone = '', inner = '' } = {}) => { const r = (size - stroke) / 2, c = 2 * Math.PI * r; return `<span class="${cx('ring', tone)}" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}"><circle class="trk" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}"/><circle class="arc" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c * f} ${c}"/></svg><span class="in">${inner}</span></span>`; };
const spinner = (s = 18) => `<span class="spin" style="width:${s}px;height:${s}px"></span>`;
/* the one step bar for plan screens. stepBar(cur) uses the Simple-mode steps; stepBar(cur, {steps: PLAN_STEPS_FULL}).
   steps may be strings or [label, sub]; locked: indexes drawn locked (level ladder) */
const PLAN_STEPS = ['Picks', "It's on", 'Booked'];
const PLAN_STEPS_FULL = ['Time', 'Suggest', 'Vote', 'Decided', 'Book'];
const stepBar = (cur, { steps = PLAN_STEPS, locked = [], style = '' } = {}) => `<div class="steps"${style ? ` style="${style}"` : ''}>${steps.map((s, i) => { const [t, sub] = Array.isArray(s) ? s : [s]; const lk = locked.includes(i); return `<div class="s ${i < cur ? 'done' : i === cur ? 'now' : ''} ${lk ? 'locked' : ''}"><span class="d">${i < cur ? IB('check') : lk ? IF('lock-simple') : ''}</span>${t}${sub ? `<span class="sub">${sub}</span>` : ''}</div>`; }).join('')}</div>`;
/* older name, same component */
const planSteps = (steps, cur, style = '') => stepBar(cur, { steps, style });
/* countdown: one inline line, never boxed digits. countdown('Picks close 6pm', '2h 18m') */
const countdown = (t, left = '', { tone = '', icon = 'timer' } = {}) => `<span class="${cx('cd', tone)}">${I(icon)}${t}${left ? ` <span class="mu">· ${left}</span>` : ''}</span>`;

/* ---------- ratings: ink stars (a rating is not a button) ---------- */
/* stars, with halves: starRow(4.5) */
const starRow = (n, size = 13) => `<span class="pstars" style="font-size:${size}px">${[1, 2, 3, 4, 5].map(i => i <= n ? IF('star') : (i - .5 <= n ? IF('star-half') : `<span class="off">${IF('star')}</span>`)).join('')}</span>`;
/* the tappable Take input: Cobalt, 40, gap 8 */
const starInput = (n, size = 40) => `<span class="pstars input" style="font-size:${size}px">${[1, 2, 3, 4, 5].map(i => i <= n ? IF('star') : `<span class="off">${IF('star')}</span>`).join('')}</span>`;
/* one rating with its source, inline: "★ 4.6 Google (1.2k)". Never blended (docs/product/06). */
const srcRating = (val, src, count = '') => `<span class="srcr">${IF('star')}<b>${val}</b> ${src}${count ? ` <span class="mu">(${count})</span>` : ''}</span>`;
/* ratings by source as separate cells: [[val, source, count], ...] */
const ratingCells = (cells, style = '') => `<div class="rsrc" style="${style}">${cells.map(([v, s, c]) => `<div><div class="v">${IF('star')}${v}</div><div class="s ell"><b>${s}</b>${c ? ` · ${c}` : ''}</div></div>`).join('')}</div>`;
/* freshness and source in one small line (Place, Ask and Trending only). tone:'wn' for stale */
const freshLine = (when, src = '', { icon = 'clock-counter-clockwise', onPhoto = false, cls = '', tone = '' } = {}) => `<div class="${cx('fresh', onPhoto && 'on-photo', tone, cls)}">${I(icon)}<span class="ell">${when}${src ? ` · ${src}` : ''}</span></div>`;
/* Ask labels (docs/product/17): verified, found, unconfirmed (same family as statusText) */
const vLabel = k => ({ verified: `<span class="vl v">${IF('seal-check')}Verified</span>`, found: `<span class="vl f">${IF('globe-simple')}Found</span>`, unconfirmed: `<span class="vl u">${IF('question')}Unconfirmed</span>` })[k];

/* ---------- place page parts ---------- */
/* round action buttons with labels: [[icon, label, go], ...]. Three at most */
const actionRow = (items, style = '') => `<div class="acts" style="${style}">${items.map(([ic, t, go]) => `<div class="act" ${go ? `data-go="${go}"` : ''}><span class="c">${I(ic)}</span>${t}</div>`).join('')}</div>`;
/* page tabs with an underline: pageTabs([['Overview'], ['Menu', 42]], 0) */
const pageTabs = (tabs, on = 0, style = '') => `<div class="ptabs" style="${style}">${tabs.map(([t, n], i) => `<span class="${i === on ? 'on' : ''}">${t}${n ? `<span class="n">${n}</span>` : ''}</span>`).join('')}</div>`;

/* ---------- states: empty, loading, error, offline, toast ---------- */
const emptyState = ({ icon = 'calendar-blank', title = '', body = '', action = '' } = {}) => `<div class="empty"><span class="disc">${I(icon)}</span><div class="et">${title}</div>${body ? `<div class="eb">${body}</div>` : ''}${action}</div>`;
const errorState = ({ title = "Couldn't load this", body = 'Check your connection and try again.', retry = 'Try again', icon = 'warning-circle' } = {}) => `<div class="empty err"><span class="disc">${I(icon)}</span><div class="et">${title}</div><div class="eb">${body}</div>${retry ? btn(retry, { kind: 'tinted', size: 'md', full: false }) : ''}</div>`;
const inlineEmpty = (t, { icon = 'info', link = '' } = {}) => `<div class="empty inline">${I(icon)}<span>${t}${link ? ` <span class="pt">${link}</span>` : ''}</span></div>`;
/* skeleton('card'|'row'|'text'|'shelf', {n}) — shimmer is off in shots and under Reduce Motion */
function skeleton(kind = 'row', { n = 3, w = 220 } = {}) {
  const t = (wd, cls = 't') => `<span class="skel ${cls}" style="width:${wd}"></span>`;
  const rowS = () => `<div class="li"><span class="skel th" style="width:44px;height:44px"></span><div class="grow">${t('62%', 'h')}${t('40%')}</div></div>`;
  const cardS = () => `<div style="width:${w}px;flex:none"><span class="skel ph" style="width:${w}px;height:${Math.round(w * 1.25)}px"></span><div class="mt-2">${t('70%', 'h')}${t('50%')}</div></div>`;
  if (kind === 'text') return `<div>${t('100%')}${t('92%')}${t('60%')}</div>`;
  if (kind === 'card') return cardS();
  if (kind === 'shelf') return `<div class="hs">${Array.from({ length: n }, cardS).join('')}</div>`;
  return `<div class="grp">${Array.from({ length: n }, rowS).join('')}</div>`;
}
const offlineBar = (t = "You're offline. Showing what was saved at 6:12pm.") => `<div class="offline">${I('wifi-slash')}<span class="grow">${t}</span><b>Retry</b></div>`;
/* toast('Saved to Want to go', {icon:'check-circle', action:'Undo'}) */
const toast = (t, { icon = 'check-circle', action = '', top = false } = {}) => `<div class="${cx('toast', top && 'top')}">${icon ? IF(icon, 'ok-i') : ''}<span>${t}</span>${action ? `<span class="ta">${action}</span>` : ''}</div>`;

/* ---------- desktop table ----------
   table({cols:[['Guest'],['Party','n'],...], rows:[[cell, cell, ...], ...], sel: index})  'n' = numeric (right, tabular) */
const table = ({ cols = [], rows = [], sel = -1 } = {}) => `<table class="tbl"><thead><tr>${cols.map(([t, k]) => `<th class="${k || ''}">${t}</th>`).join('')}</tr></thead><tbody>${rows.map((r, i) => `<tr class="${i === sel ? 'sel' : ''}">${r.map((c, j) => `<td class="${(cols[j] || [])[1] || ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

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
  ${t(22, 330, 'Westlands')}${t(262, 110, 'Parklands')}${t(222, 380, 'Kileleshwa')}${t(30, 540, 'Lavington')}${t(250, 560, 'Kilimani')}</svg>`;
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

/* ---------- the Friday dinner storyline: one source of truth for every plan screen ----------
   Amani (the app user, organiser) plans Friday dinner at Saffron Yard, Fri 5 Dec, 8:00pm, table for 5.
   PRIVACY RULE: on shared screens only In is shown by name. Maybe, Pass, Can't and No reply are counts only.
   Stages: picks (Fri before 6pm) → huddle (full vote, More options) → itsOn (6pm, everyone in) → booked → squareUp (after dinner). */
const FRIDAY = {
  title: 'Friday dinner', crewName: "Amani's crew", organiser: 'Amani', me: 'Amani',
  place: 'saffron', placeName: 'Saffron Yard', runnerUp: 'lantern', runnerUpName: 'Lantern House',
  day: 'Fri 5 Dec', dayShort: 'Friday', time: '8:00pm', table: 5, picksClose: '6pm', timeLeft: '2h 18m',
  code: 'PLN-48K2', tableNo: '12', deposit: 'None', freeCancel: 'Free cancellation until 4pm Fri',
  stages: {
    /* Simple mode, picks open: 4 in (their tap is their pick), 1 has not replied */
    picks: { in: ['Amani', 'Wanjiru', 'Kamau', 'Achieng'], maybe: 0, cant: 0, waiting: 1, picks: { saffron: ['Amani', 'Wanjiru', 'Kamau'], lantern: ['Achieng'] } },
    /* full Huddle (More options): In by name per option; Maybe and Pass as counts */
    huddle: { voted: 4, of: 5, options: { saffron: { in: ['Amani', 'Wanjiru', 'Kamau'], maybe: 1, pass: 0 }, lantern: { in: ['Achieng'], maybe: 1, pass: 2 }, kiko: { in: [], maybe: 2, pass: 2 } } },
    /* picks closed at 6pm; Brian said In at 5:40pm, so everyone is in */
    itsOn: { in: ['Amani', 'Wanjiru', 'Kamau', 'Brian', 'Achieng'], maybe: 0, cant: 0, waiting: 0, why: 'Most In votes (3 of 4 picks), fits all 5 diets' },
    booked: { in: ['Amani', 'Wanjiru', 'Kamau', 'Brian', 'Achieng'] },
  },
  /* the bill: Wanjiru paid KSh 14,600; split evenly by 5 = KSh 2,920 each; she gets back KSh 11,680 */
  bill: { total: 'KSh 14,600', share: 'KSh 2,920', split: 5, payer: 'Wanjiru', getsBack: 'KSh 11,680',
    paid: [['Kamau', 'M-Pesa 10:42pm'], ['Brian', 'M-Pesa 10:51pm']], waitingPin: ['Achieng'], notPaid: ['Amani'] },
};
/* who's in, by name; everyone else as a count. crewIn('picks') → faces + "4 in · 1 waiting" */
function crewCounts(stage = 'picks') {
  const s = FRIDAY.stages[stage] || FRIDAY.stages.picks, bits = [`${s.in.length} in`];
  if (s.maybe) bits.push(`${s.maybe} maybe`); if (s.cant) bits.push(`${s.cant} can't`); if (s.waiting) bits.push(`${s.waiting} waiting`);
  return bits.join(' · ');
}
const crewIn = (stage = 'picks', { size = 28, ring = 'var(--surface)', names = true } = {}) => {
  const s = FRIDAY.stages[stage] || FRIDAY.stages.picks, ns = s.in.map(n => n === FRIDAY.me ? 'you' : n);
  const list = ns.length > 1 ? `${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}` : ns[0];
  return `<div class="row gap-3">${avStack(s.in, size, { ring })}<div class="grow"><div class="fn"><b class="semi">${crewCounts(stage)}</b></div>${names ? `<div class="fn mu ell">In: ${list}</div>` : ''}</div></div>`;
};
