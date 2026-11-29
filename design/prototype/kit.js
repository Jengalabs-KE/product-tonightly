/* Tonightly prototype kit: icons, logo, illustrations, avatars and shared components.
   All venues, people and events are made up. */
let UID = 0;
const I = (n, c = '') => `<i class="ph ph-${n} ${c}"></i>`;
const IF = (n, c = '') => `<i class="ph-fill ph-${n} ${c}"></i>`;
const IB = (n, c = '') => `<i class="ph-bold ph-${n} ${c}"></i>`;

/* ---------- logo ---------- */
const CRESCENT = 'M247.1 640.8 A300 300 0 1 1 353.0 754.4 Q317.0 820.4 218.0 794.0 Q253.1 730.8 247.1 640.8Z';
function moonDefs(id) {
  return `<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC95C"/><stop offset="1" stop-color="#FF7A45"/></linearGradient><mask id="${id}k" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><rect width="1024" height="1024" fill="#fff"/><circle cx="512" cy="360" r="300" fill="#000"/></mask>`;
}
function mark(size, disc = '#7B5CF0', op = .3) {
  const id = 'mk' + (++UID);
  return `<svg width="${size}" height="${size}" viewBox="182 170 660 660" aria-hidden="true"><defs>${moonDefs(id)}</defs><circle cx="512" cy="500" r="300" fill="${disc}" fill-opacity="${op}"/><path d="${CRESCENT}" fill="url(#${id}g)" mask="url(#${id}k)"/></svg>`;
}
function appIcon(size) {
  const id = 'ai' + (++UID);
  return `<svg width="${size}" height="${size}" viewBox="0 0 1024 1024" aria-label="Tonightly"><defs><linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A2140"/><stop offset="1" stop-color="#4A2A90"/></linearGradient>${moonDefs(id)}</defs><rect width="1024" height="1024" rx="228" fill="url(#${id}b)"/><g transform="translate(512 512) scale(.92) translate(-512 -505)"><circle cx="512" cy="500" r="300" fill="#C7B4FF" fill-opacity="0.24"/><path d="${CRESCENT}" fill="url(#${id}g)" mask="url(#${id}k)"/></g></svg>`;
}
const WM_PATH = 'M128.0 42V86A14 14 0 0 0 142.0 100 M120.0 60H143.0 M161.0 80A20 20 0 1 0 201.0 80A20 20 0 1 0 161.0 80Z M221.0 60V100 M221.0 100V78A18 18 0 0 1 257.0 78V100 M278.0 62V100 M299.0 80A20 20 0 1 0 339.0 80A20 20 0 1 0 299.0 80Z M339.0 60V102A18 18 0 0 1 307.2 113.6 M360.0 40V100 M360.0 100V78A18 18 0 0 1 396.0 78V100 M425.0 42V86A14 14 0 0 0 439.0 100 M417.0 60H440.0 M461.0 40V88A12 12 0 0 0 473.0 100 M492.0 60V82A18 18 0 0 0 528.0 82 M528.0 60V102A18 18 0 0 1 496.2 113.6';
function wordmark(h, dark) {
  const id = 'wm' + (++UID);
  const ink = dark ? '#F7F3EE' : '#221C2B', dot = dark ? '#FFB54F' : '#FF8A4C', disc = dark ? '#B9A4FF' : '#7B5CF0';
  return `<svg height="${h}" viewBox="-8 20 550 112" aria-label="Tonightly"><defs>${moonDefs(id)}</defs><g transform="translate(-28 6) scale(0.14)"><circle cx="512" cy="500" r="300" fill="${disc}" fill-opacity="0.3"/><path d="${CRESCENT}" fill="url(#${id}g)" mask="url(#${id}k)"/></g><path d="${WM_PATH}" fill="none" stroke="${ink}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><circle cx="278" cy="41" r="7.5" fill="${dot}"/></svg>`;
}
/* Tilly: the moon bubble with two dot eyes */
function tillyAv(size = 32) {
  const id = 'tl' + (++UID);
  return `<div class="tilly-av" style="width:${size}px;height:${size}px"><svg width="${size * .82}" height="${size * .82}" viewBox="182 170 660 660" aria-label="Tilly"><defs>${moonDefs(id)}</defs><circle cx="512" cy="500" r="300" fill="#C7B4FF" fill-opacity="0.28"/><path d="${CRESCENT}" fill="url(#${id}g)" mask="url(#${id}k)"/><circle cx="440" cy="470" r="34" fill="#FAF7F2"/><circle cx="590" cy="470" r="34" fill="#FAF7F2"/></svg></div>`;
}

/* ---------- avatars (made-up people) ---------- */
const AVC = { Amani: '#5B2EDB', Wanjiru: '#C8245F', Kamau: '#0E7A50', Brian: '#B2490F', Achieng: '#4A2A90', Zara: '#A35400', Dev: '#2A2140', Halima: '#C8245F', Otieno: '#5B2EDB', Nia: '#0E7A50', Liam: '#4A2A90', Imani: '#B2490F', Sami: '#0E7A50' };
function av(name, s = 32, extra = '') {
  return `<span class="av" style="width:${s}px;height:${s}px;background:${AVC[name] || '#5B2EDB'};font-size:${Math.round(s * .42)}px">${name[0]}${extra}</span>`;
}
const avs = (names, s = 28) => `<span class="avs">${names.map(n => av(n, s)).join('')}</span>`;

/* ---------- small components ---------- */
const fresh = (t, cls = '') => `<span class="fresh ${cls}"><span class="fd"></span>${t}</span>`;
const vmark = (t = 'Verified by venue', cls = '') => `<span class="vmark ${cls}">${IF('seal-check')}${t}</span>`;
const badge = (t, k = 'b-dusk', ic = '') => `<span class="badge ${k}">${ic ? I(ic) : ''}${t}</span>`;
const chip = (t, on = false, ic = '', cls = '') => `<span class="chip ${on ? 'on' : ''} ${cls}">${ic ? I(ic) : ''}${t}</span>`;
const sb = (dark) => `<div class="sb ${dark ? 'on-dark' : ''}"><span>6:42</span><span class="ic">${IF('cell-signal-full')}${IF('wifi-high')}${IF('battery-high')}</span></div>`;
const hb = (light) => `<div class="hb ${light ? 'light' : ''}"></div>`;
function tabbar(on) {
  const t = [['tonight', 'moon-stars', 'Tonight', 'home'], ['explore', 'compass', 'Explore', 'explore'], ['plans', 'users-three', 'Plans', 'crews'], ['seen', 'eyes', 'Seen', 'seen'], ['me', 'user-circle', 'Me', 'profile']];
  return `<nav class="tabbar">${t.map(([k, ic, l, go]) => `<div class="tab ${on === k ? 'on' : ''}" data-go="${go}">${on === k ? IF(ic) : I(ic)}${k === 'plans' && on !== 'plans' ? '<span class="tdot"></span>' : ''}${l}</div>`).join('')}</nav>`;
}
function hdr(title, { back = 'home', right = '', sub = '', close = false } = {}) {
  return `<div class="hdr"><div class="ibtn" data-go="${back}">${I(close ? 'x' : 'caret-left')}</div><div class="grow">${sub ? `<div class="cap mu">${sub}</div>` : ''}<div class="t3 ell">${title}</div></div>${right}</div>`;
}
function tillySays(html, { tint = false, who = true, size = 32 } = {}) {
  return `<div class="tb">${tillyAv(size)}<div class="grow"><div class="bub ${tint ? 'tint' : ''}">${who ? `<div class="who">Tilly</div>` : ''}${html}</div></div></div>`;
}
const stars = (n, s = 14) => `<span style="color:var(--glow);font-size:${s}px;letter-spacing:-1px">${[1, 2, 3, 4, 5].map(i => i <= Math.floor(n) ? IF('star') : `<i class="ph-fill ph-star" style="color:var(--line)"></i>`).join('')}</span>`;

/* ---------- illustrations (flat shapes, brand colours, one gradient each) ---------- */
function art(kind, v = 0) {
  const id = 'ar' + (++UID);
  const S = (inner, defs = '') => `<svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs>${defs}</defs>${inner}</svg>`;
  const lg = (stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map((c, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const bulbs = (y0, amp, n, col = '#FFC95C') => { let o = `<path d="M-10 ${y0} Q100 ${y0 + amp} 200 ${y0 + 4} T410 ${y0 + 6}" stroke="#ffffff40" stroke-width="1.5" fill="none"/>`; for (let i = 0; i < n; i++) { const x = 10 + i * (390 / n); const t = x / 410; const y = y0 + Math.sin(t * Math.PI * 2) * amp * .45 + amp * .35; o += `<circle cx="${x}" cy="${y + 4}" r="11" fill="${col}" opacity=".22"/><circle cx="${x}" cy="${y + 4}" r="4" fill="${col}"/>`; } return o; };
  const crowd = (y, col = '#221C2B', n = 11) => { let o = ''; for (let i = 0; i < n; i++) { const x = i * (420 / n) + (i % 2 ? 8 : -4); const hh = y + (i % 3) * 6; o += `<circle cx="${x}" cy="${hh}" r="14" fill="${col}"/><rect x="${x - 24}" y="${hh + 12}" width="48" height="80" rx="22" fill="${col}"/>`; if (i % 4 === 1) o += `<path d="M${x + 10} ${hh + 16} L${x + 26} ${hh - 30}" stroke="${col}" stroke-width="10" stroke-linecap="round"/>`; } return o; };
  switch (kind) {
    case 'dinner': {
      const top = ['#2A2140', '#3A1E4A', '#2A2140'][v % 3], bot = ['#7A2E5E', '#B2490F', '#4A2A90'][v % 3];
      return S(`<rect width="400" height="260" fill="url(#${id})"/>
      <rect x="40" y="56" width="70" height="110" rx="35" fill="#ffffff0d"/><rect x="290" y="56" width="70" height="110" rx="35" fill="#ffffff0d"/>
      ${bulbs(20, 40, 9)}
      <ellipse cx="200" cy="270" rx="280" ry="80" fill="#1C1A21" opacity=".45"/>
      <ellipse cx="200" cy="250" rx="240" ry="62" fill="#F1EDF4" opacity=".12"/>
      <circle cx="200" cy="196" r="42" fill="#FFB54F" opacity=".18"/>
      <rect x="195" y="186" width="10" height="34" rx="3" fill="#FAF7F2"/><ellipse cx="200" cy="180" rx="5" ry="9" fill="#FFC95C"/>
      <ellipse cx="118" cy="232" rx="50" ry="15" fill="#FAF7F2"/><ellipse cx="118" cy="229" rx="28" ry="8" fill="#FF8A4C"/><circle cx="108" cy="226" r="5" fill="#3DD68C"/>
      <ellipse cx="286" cy="234" rx="50" ry="15" fill="#FAF7F2"/><ellipse cx="286" cy="231" rx="28" ry="8" fill="#C8245F"/><circle cx="296" cy="228" r="5" fill="#FFC95C"/>
      <path d="M160 170 h18 l-3 34 h-12z" fill="#ffffff35"/><path d="M162.5 186 h13 l-1.5 18 h-10z" fill="#FF4F8B"/>
      <path d="M236 168 h18 l-3 36 h-12z" fill="#ffffff35"/><path d="M238.5 184 h13 l-1.5 20 h-10z" fill="#FFB54F"/>`, lg([top, bot]));
    }
    case 'rooftop': {
      let win = ''; const bl = [[0, 150, 46, 110], [44, 120, 40, 140], [82, 170, 54, 90], [134, 96, 34, 164], [166, 140, 58, 120], [222, 110, 40, 150], [260, 160, 50, 100], [308, 128, 44, 132], [350, 150, 60, 110]];
      bl.forEach(([x, y, w, h], i) => { for (let r = y + 10; r < 230; r += 16) for (let c = x + 8; c < x + w - 8; c += 12) if ((r * c + i) % 5 < 2) win += `<rect x="${c}" y="${r}" width="5" height="7" rx="1" fill="#FFC95C" opacity=".75"/>`; });
      return S(`<rect width="400" height="260" fill="url(#${id})"/>
      ${[[30, 30], [80, 60], [150, 22], [220, 48], [360, 30], [250, 16], [120, 80]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="#fff" opacity=".8"/>`).join('')}
      <circle cx="${v ? 90 : 310}" cy="64" r="44" fill="#FFC95C" opacity=".18"/><circle cx="${v ? 90 : 310}" cy="64" r="24" fill="#FFC95C"/>
      ${bl.map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#221C2B"/>`).join('')}${win}
      <rect x="0" y="222" width="400" height="40" fill="#2A2140"/><rect x="0" y="218" width="400" height="5" rx="2" fill="#4A2A90"/>
      ${bulbs(180, 26, 10)}`, lg(['#2A2140', '#5B2EDB', '#FF7A45']));
    }
    case 'music': {
      const c1 = ['#FF4F8B', '#A68FFF', '#FFB54F'][v % 3];
      return S(`<rect width="400" height="260" fill="url(#${id})"/>
      <polygon points="80,0 100,0 190,230 10,230" fill="${c1}" opacity=".22"/><polygon points="300,0 320,0 390,230 210,230" fill="#FFB54F" opacity=".2"/><polygon points="196,0 208,0 280,230 120,230" fill="#A68FFF" opacity=".18"/>
      ${[[40, 40, '#FFC95C'], [120, 70, '#FF4F8B'], [260, 40, '#A68FFF'], [340, 80, '#FFC95C'], [200, 100, '#FF7AA8'], [70, 120, '#A68FFF'], [330, 140, '#FF4F8B']].map(([x, y, c]) => `<rect x="${x}" y="${y}" width="7" height="7" rx="2" fill="${c}" transform="rotate(${x % 50} ${x} ${y})"/>`).join('')}
      <rect x="150" y="128" width="100" height="44" rx="8" fill="#2A2140"/><circle cx="200" cy="104" r="14" fill="#2A2140"/><rect x="182" y="116" width="36" height="20" rx="10" fill="#2A2140"/>
      <circle cx="172" cy="144" r="8" fill="#FF4F8B" opacity=".8"/><circle cx="228" cy="144" r="8" fill="#A68FFF" opacity=".8"/>
      ${crowd(196, '#1C1A21')}`, lg(['#1C1A21', '#4A2A90']));
    }
    case 'comedy':
      return S(`<rect width="400" height="260" fill="url(#${id})"/><ellipse cx="200" cy="240" rx="150" ry="30" fill="#FFC95C" opacity=".25"/><polygon points="180,0 220,0 330,240 70,240" fill="#FFC95C" opacity=".14"/>
      <rect x="196" y="110" width="8" height="130" rx="4" fill="#221C2B"/><rect x="186" y="74" width="28" height="44" rx="14" fill="#221C2B"/><rect x="190" y="78" width="20" height="18" rx="9" fill="#4A4454"/>
      <path d="M150 240 q50 -18 100 0" stroke="#221C2B" stroke-width="8" fill="none"/>
      <circle cx="60" cy="70" r="26" fill="#FF4F8B" opacity=".25"/><circle cx="340" cy="60" r="18" fill="#A68FFF" opacity=".3"/>`, lg(['#4A2A90', '#C8245F']));
    case 'brunch':
      return S(`<rect width="400" height="260" fill="url(#${id})"/>
      <circle cx="330" cy="50" r="60" fill="#FFC95C" opacity=".35"/><circle cx="330" cy="50" r="30" fill="#FFC95C"/>
      <ellipse cx="30" cy="120" rx="16" ry="44" fill="#0E7A50" opacity=".75" transform="rotate(-20 30 120)"/><ellipse cx="60" cy="110" rx="12" ry="40" fill="#3DD68C" opacity=".7" transform="rotate(15 60 110)"/>
      <rect x="0" y="160" width="400" height="100" fill="#F4E4D2"/><rect x="0" y="160" width="400" height="6" fill="#E9CDB0"/>
      <ellipse cx="130" cy="206" rx="64" ry="26" fill="#fff"/><ellipse cx="114" cy="204" rx="20" ry="11" fill="#FAF7F2" stroke="#F1EDF4"/><circle cx="114" cy="203" r="7" fill="#FFB54F"/><ellipse cx="150" cy="206" rx="20" ry="9" fill="#B2490F"/><ellipse cx="150" cy="200" rx="20" ry="9" fill="#FF8A4C"/>
      <ellipse cx="262" cy="210" rx="52" ry="22" fill="#fff"/><circle cx="250" cy="208" r="9" fill="#FF4F8B"/><circle cx="270" cy="204" r="8" fill="#A68FFF"/><circle cx="276" cy="216" r="7" fill="#3DD68C"/>
      <rect x="330" y="160" width="28" height="44" rx="5" fill="#FF8A4C" opacity=".9"/><rect x="330" y="160" width="28" height="10" rx="3" fill="#FFC95C"/>
      <ellipse cx="200" cy="184" rx="18" ry="7" fill="#fff"/><rect x="186" y="168" width="28" height="18" rx="6" fill="#4A2A90"/>`, lg(['#FFE9D6', '#FFC9A8']));
    case 'pool':
      return S(`<rect width="400" height="260" fill="url(#${id})"/>
      <circle cx="80" cy="56" r="26" fill="#FFC95C"/>
      <rect x="0" y="130" width="400" height="130" fill="#FAF7F2"/>
      <path d="M30 156 h340 a10 10 0 0 1 10 10 v70 h-360 v-70 a10 10 0 0 1 10-10z" fill="#7B5CF0"/>
      ${[176, 196, 216].map(y => `<path d="M40 ${y} q20 -6 40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0 t40 0" stroke="#fff" stroke-width="2.5" fill="none" opacity=".45"/>`).join('')}
      <rect x="292" y="106" width="70" height="16" rx="8" fill="#FF8A4C"/><rect x="300" y="122" width="4" height="12" fill="#B2490F"/><rect x="350" y="122" width="4" height="12" fill="#B2490F"/>
      <path d="M300 70 L370 70 L335 40 Z" fill="#FF4F8B"/><rect x="333" y="70" width="4" height="40" fill="#4A4454"/>
      <path d="M40 132 C60 80 70 60 64 30" stroke="#2A2140" stroke-width="6" fill="none"/><path d="M64 32 q-30 -6 -44 14 M64 32 q26 -12 46 6 M64 32 q-12 -22 -36 -24 M64 32 q14 -22 40 -20" stroke="#2A2140" stroke-width="7" fill="none" stroke-linecap="round"/>`, lg(['#A68FFF', '#FFC95C']));
    case 'expo':
      return S(`<rect width="400" height="260" fill="url(#${id})"/>
      <rect x="90" y="26" width="220" height="124" rx="10" fill="#1C1A21"/><path d="M110 120 L150 100 L190 110 L230 70 L270 80 L292 50" stroke="#FFB54F" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${[[150, 100], [230, 70], [292, 50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#FF4F8B"/>`).join('')}
      <rect x="30" y="40" width="34" height="150" rx="6" fill="#FF4F8B" opacity=".85"/><rect x="336" y="40" width="34" height="150" rx="6" fill="#FFB54F" opacity=".85"/>
      <rect x="0" y="162" width="400" height="16" fill="#4A2A90"/>
      ${crowd(200, '#221C2B', 12)}`, lg(['#2A2140', '#5B2EDB']));
    case 'grill':
      return S(`<rect width="400" height="260" fill="url(#${id})"/>
      ${[60, 130, 200, 270, 340].map((x, i) => `<path d="M${x} 250 q-26 -50 0 -${80 + i % 2 * 30} q26 50 0 ${80 + i % 2 * 30}" fill="#FF8A4C" opacity=".7"/><path d="M${x} 250 q-14 -30 0 -${48 + i % 2 * 16} q14 30 0 ${48 + i % 2 * 16}" fill="#FFC95C"/>`).join('')}
      <rect x="0" y="236" width="400" height="24" fill="#221C2B"/>
      ${[110, 150].map(y => `<line x1="20" y1="${y}" x2="380" y2="${y - 10}" stroke="#D4CFDB" stroke-width="3"/>${[60, 120, 180, 240, 300].map(x => `<rect x="${x}" y="${y - 18 - (x / 36)}" width="40" height="28" rx="10" fill="#4A2A55"/>`).join('')}`).join('')}`, lg(['#2A2140', '#B2490F']));
    case 'cafe':
      return S(`<rect width="400" height="260" fill="url(#${id})"/>
      <circle cx="320" cy="60" r="70" fill="#fff" opacity=".35"/>
      <rect x="0" y="180" width="400" height="80" fill="#E4DFE8"/>
      <path d="M150 120 h100 v50 a40 40 0 0 1 -40 40 h-20 a40 40 0 0 1 -40 -40z" fill="#5B2EDB"/><path d="M250 132 h14 a18 18 0 0 1 0 36 h-14" stroke="#5B2EDB" stroke-width="10" fill="none"/>
      <ellipse cx="200" cy="122" rx="50" ry="8" fill="#B2490F"/>
      <path d="M180 100 q-10 -16 0 -30 M200 96 q-10 -18 0 -36 M220 100 q-10 -16 0 -30" stroke="#A68FFF" stroke-width="5" fill="none" stroke-linecap="round"/>
      <ellipse cx="200" cy="214" rx="90" ry="10" fill="#C7B4FF"/>`, lg(['#F1EDF4', '#E9E3FF']));
  }
  return S(`<rect width="400" height="260" fill="#2A2140"/>`);
}
const artBox = (kind, v, style = '', inner = '') => `<div class="art" style="${style}">${art(kind, v)}${inner}</div>`;

/* Group of friends under the moon (onboarding, empty states) */
function crewArt(w = 353, h = 300) {
  const id = 'cr' + (++UID);
  const skin = ['#8D5524', '#C68642', '#5C3A21', '#E0AC69', '#A0673A'];
  const body = ['#5B2EDB', '#FF4F8B', '#FFB54F', '#A68FFF', '#FF8A4C'];
  const fig = (x, y, i, arm) => `<g><rect x="${x - 26}" y="${y}" width="52" height="96" rx="26" fill="${body[i]}"/><circle cx="${x}" cy="${y - 18}" r="22" fill="${skin[i]}"/>${i === 1 ? `<path d="M${x - 22} ${y - 22} a22 22 0 0 1 44 0 q-6 -16 -22 -16 q-16 0 -22 16z" fill="#221C2B"/>` : i === 3 ? `<circle cx="${x}" cy="${y - 38}" r="12" fill="#221C2B"/>` : ''}<circle cx="${x - 7}" cy="${y - 18}" r="2.6" fill="#221C2B"/><circle cx="${x + 7}" cy="${y - 18}" r="2.6" fill="#221C2B"/>${arm ? `<path d="M${x + 18} ${y + 20} L${x + 34} ${y - 22}" stroke="${body[i]}" stroke-width="13" stroke-linecap="round"/><path d="M${x + 27} ${y - 46} h16 l-3 22 h-10z" fill="#FAF7F2" opacity=".85"/><path d="M${x + 29} ${y - 36} h12 l-2 12 h-8z" fill="#FF4F8B"/>` : ''}</g>`;
  return `<svg width="${w}" height="${h}" viewBox="0 0 353 300" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC95C"/><stop offset="1" stop-color="#FF7A45"/></linearGradient></defs>
  <circle cx="176" cy="118" r="104" fill="#FFC95C" opacity=".12"/><circle cx="176" cy="118" r="74" fill="url(#${id})"/>
  ${[[40, 40], [300, 60], [70, 150], [320, 170], [250, 20], [110, 18]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2" fill="#FAF7F2" opacity=".8"/>`).join('')}
  ${fig(70, 196, 0, false)}${fig(140, 176, 1, true)}${fig(214, 180, 2, false)}${fig(284, 198, 3, true)}
  <rect x="20" y="262" width="313" height="16" rx="8" fill="#FAF7F2" opacity=".18"/></svg>`;
}

/* ---------- Nairobi map (stylised, made up) ---------- */
function mapArt(dark) {
  const land = dark ? '#26232D' : '#F1EDF4', road = dark ? '#3A3644' : '#FFFFFF', main = dark ? '#4A4454' : '#FFE1CC', park = dark ? '#1F3A2E' : '#D9F0E2', water = dark ? '#2C3550' : '#DCD3FF', lab = dark ? '#A9A3B2' : '#6E6778';
  return `<svg viewBox="0 0 393 700" preserveAspectRatio="xMidYMid slice" style="position:absolute;inset:0;width:100%;height:100%"><rect width="393" height="700" fill="${land}"/>
  <path d="M-20 420 C60 380 120 460 200 430 S330 360 420 400" stroke="${water}" stroke-width="14" fill="none"/>
  <path d="M250 90 h110 v90 h-110z" rx="20" fill="${park}"/><circle cx="90" cy="560" r="70" fill="${park}"/><rect x="300" y="520" width="120" height="110" rx="24" fill="${park}"/>
  ${[60, 140, 220, 300, 380, 470, 560, 640].map(y => `<path d="M-10 ${y} L410 ${y + 30}" stroke="${road}" stroke-width="6"/>`).join('')}
  ${[40, 120, 200, 290, 360].map(x => `<path d="M${x} -10 L${x - 40} 710" stroke="${road}" stroke-width="6"/>`).join('')}
  <path d="M-20 250 C80 230 160 300 240 270 S360 200 420 220" stroke="${main}" stroke-width="12" fill="none"/>
  <path d="M170 -20 C190 150 150 300 210 450 S230 640 200 720" stroke="${main}" stroke-width="12" fill="none"/>
  <text x="30" y="200" font-family="Plus Jakarta Sans" font-weight="700" font-size="11" letter-spacing="1.5" fill="${lab}">WESTLANDS</text>
  <text x="262" y="74" font-family="Plus Jakarta Sans" font-weight="700" font-size="11" letter-spacing="1.5" fill="${lab}">PARKLANDS</text>
  <text x="220" y="330" font-family="Plus Jakarta Sans" font-weight="700" font-size="11" letter-spacing="1.5" fill="${lab}">KILELESHWA</text>
  <text x="40" y="480" font-family="Plus Jakarta Sans" font-weight="700" font-size="11" letter-spacing="1.5" fill="${lab}">LAVINGTON</text>
  <text x="250" y="500" font-family="Plus Jakarta Sans" font-weight="700" font-size="11" letter-spacing="1.5" fill="${lab}">KILIMANI</text></svg>`;
}

/* ---------- reusable cards ---------- */
function eventCard(e, w = 240) {
  return `<div class="card" style="width:${w}px;flex:none;overflow:hidden" data-go="${e.go || 'event'}">${artBox(e.art, e.v || 0, 'height:136px', `<div class="ov-tl">${e.badge || ''}</div><div class="ov-tr"><span class="ibtn glass" style="width:34px;height:34px;font-size:17px">${I('heart')}</span></div>`)}
  <div style="padding:12px 14px 14px"><div class="ov ${e.ovc || 'act'}" style="margin-bottom:4px">${e.when}</div><div class="t3 ell">${e.name}</div><div class="cap mu ell" style="margin-top:2px">${e.where}</div>
  <div class="row between" style="margin-top:10px"><span class="lbl">${e.price}</span>${e.fresh ? fresh(e.fresh) : ''}</div></div></div>`;
}
function placeCard(p, w = 200) {
  return `<div class="card" style="width:${w}px;flex:none;overflow:hidden" data-go="${p.go || 'place'}">${artBox(p.art, p.v || 0, 'height:120px', `<div class="ov-tl">${p.badge || ''}</div>`)}
  <div style="padding:11px 13px 13px"><div class="lbl ell" style="font-size:15px">${p.name}</div><div class="cap mu ell" style="margin-top:2px">${p.meta}</div>${p.foot ? `<div style="margin-top:8px">${p.foot}</div>` : ''}</div></div>`;
}
