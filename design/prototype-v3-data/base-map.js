/* Map and chip helpers, copied from prototype v3 (row 3.2) so this board stands alone.
   the full place page with Add to plan and the Book with Tilly entry point (F10, F2, T23, T25, T26, T28, T31, T44). */
const quickChips = (on = []) => chips([
  chip('Filters', { icon: 'filter', go: 'explore-area' }),
  chip('Open now', { on: on.includes('open'), icon: 'clock', go: 'explore-area' }),
  chip('Under 2 km', { on: on.includes('km'), go: 'explore-area' }),
  chip('KES–KES KES', { down: true, go: 'explore-area' }),
  chip('4+', { icon: 'star', go: 'explore-area' })]);
const vibeChips = (on = []) => chips(['Live music', 'Rooftop', 'Chill', 'Dates', 'Big groups', 'Choma'].map(v => chip(v, { on: on.includes(v), line: !on.includes(v), sm: true, go: 'explore-area' })));

/* the drawn map: no paid tiles; areas, roads, parks and water drawn from theme tokens */
const mapSvg = () => `<svg viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <rect width="390" height="844" fill="var(--map-land)"/>
  <path d="M250 0h140v210q-60 20-120-10z" fill="var(--map-park)"/><text x="310" y="90" font-size="12" fill="var(--text-muted)" font-family="var(--font-body)">Forest</text>
  <path d="M0 690q120-40 220 0t170 10v144H0z" fill="var(--map-park)"/><text x="40" y="800" font-size="12" fill="var(--text-muted)" font-family="var(--font-body)">Park</text>
  <path d="M-10 560q90-30 160 10t250 0" stroke="var(--map-water)" stroke-width="10" fill="none"/>
  <g stroke="var(--map-road)" fill="none" stroke-linecap="round"><path d="M-10 300Q150 260 400 330" stroke-width="14"/><path d="M120 -10Q160 300 140 860" stroke-width="12"/><path d="M-10 470Q200 420 400 480" stroke-width="10"/><path d="M260 -10Q250 300 330 860" stroke-width="9"/><path d="M-10 160Q120 200 260 140" stroke-width="7"/><path d="M40 860Q60 600 -10 520" stroke-width="7"/><path d="M200 300L230 560" stroke-width="6"/></g>
  <g font-family="var(--font-body)" font-size="13" font-weight="600" fill="var(--text-2)" letter-spacing=".5"><text x="22" y="250">WESTLANDS</text><text x="170" y="420">CBD</text><text x="20" y="420">KILIMANI</text><text x="250" y="600">UPPER HILL</text><text x="60" y="650">LAVINGTON</text><text x="250" y="760">KAREN →</text></g></svg>`;
const pinAt = (p, x, y, o = {}) => `<x-a class="pin ${o.sel ? 'sel' : ''} ${o.ev ? 'ev' : ''}" style="left:${x}px;top:${y}px"${go(o.go || 'explore-map-pin')}><span class="pb">${artImg(p.art)}</span>${o.label !== false ? `<span class="pl">${o.lbl || p.n}</span>` : ''}</x-a>`;
const mapPins = sel => pinAt(P.mlima, 92, 230, { sel, go: sel ? 'place' : 'explore-map-pin', lbl: sel ? 'Mlima Rooftop · 92%' : '' }) + pinAt(P.sauti, 200, 300) + pinAt(P.kona, 70, 340, { label: false }) +
  pinAt(P.moto, 90, 470, { lbl: 'Moto Choma' }) + pinAt(P.stage, 250, 420, { label: false }) + pinAt(P.chapo, 40, 520, { label: false }) + pinAt({ art: 'live-music', n: 'Benga Thu' }, 300, 250, { ev: true }) +
  `<span class="dotpin" style="left:170px;top:520px"></span><span class="dotpin" style="left:330px;top:350px"></span><span class="dotpin" style="left:230px;top:200px"></span>`;
const mapChrome = (on = ['Open now']) => `<div style="position:absolute;top:54px;left:0;right:0;z-index:10"><div class="pad row">${gb('chevL', { go: 'explore' })}<x-a class="search glass grow" data-go="explore-area">${ic('search', 'sm')}Search places, food, areas</x-a></div>
  <div class="mt-3 chips">${chip('Open now', { glass: true, on: on.includes('Open now'), icon: 'clock' })}${chip('Tonight', { glass: true })}${chip('Live music', { glass: true, on: on.includes('Live music') })}${chip('Rooftop', { glass: true })}</div></div>
  <div style="position:absolute;right:16px;top:190px;z-index:10" class="col">${gb('layers')}${gb('locate')}</div>`;

