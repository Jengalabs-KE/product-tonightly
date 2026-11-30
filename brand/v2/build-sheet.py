"""Builds brand/v2/brand-sheet.html from the logo SVGs (inlined as data URIs, so the page is one file).
Run: python3 brand/v2/logo/build.py && python3 brand/v2/build-sheet.py
External at view time: Figtree from Google Fonts, sample photos from picsum.photos (Unsplash licence, placeholders only)."""
import base64, os
HERE = os.path.dirname(os.path.abspath(__file__))
LOGO = os.path.join(HERE, 'logo')

def uri(name):
    with open(os.path.join(LOGO, name), 'rb') as f:
        return 'data:image/svg+xml;base64,' + base64.b64encode(f.read()).decode()

def ph(i, w=800, h=600):
    return f'https://picsum.photos/id/{i}/{w}/{h}'

ICON = uri('plansy-icon.svg'); ICON_DARK = uri('plansy-icon-dark.svg')
WM = uri('plansy-wordmark.svg'); WM_DARK = uri('plansy-wordmark-dark.svg')
WM_MONO = uri('plansy-wordmark-mono.svg'); WM_WHITE = uri('plansy-wordmark-mono-white.svg')
MARK = uri('plansy-mark.svg'); MARK_DARK = uri('plansy-mark-dark.svg')
CONCEPTS = [
    ('concept-1-spot-p.svg', 'Spot p', 'The p’s counter holds a dot: the place everyone meets. Clear, but reads as a target or a parking sign at 29 px.'),
    ('concept-2-huddle.svg', 'Huddle', 'Three friends overlap; the bright middle is the yes. A nice story, but close to many community and Venn logos.'),
    ('concept-4-ticket.svg', 'Ticket', 'An admit-one stub with a tick. Says events and confirmed, but not friends or food; tickets are everywhere.'),
    ('concept-5-day-and-night.svg', 'Day and night', 'A p whose bowl is half day, half evening. Says any time, but two colours split the mark and look busy small.'),
]
CHOSEN = ('concept-3-bubble-p.svg', 'Bubble p', 'A chat bubble whose tail is the stem of the p. Plans start in conversation; the round counter is the spot you land on.')

# ---------- small hand-drawn icons (24 grid, 1.75 stroke, round caps: SF Symbols / Phosphor style) ----------
def ic(d, size=24, sw=1.75, fill='none', extra=''):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 24 24" fill="{fill}" stroke="currentColor" stroke-width="{sw}" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{d}{extra}</svg>')
I = {
    'today':   '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
    'explore': '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
    'plans':   '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>',
    'crews':   '<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8"/><circle cx="16.5" cy="9.5" r="2.6"/><path d="M16.5 14.3c2.2 0 3.7 1.4 4.2 3.7"/>',
    'you':     '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/>',
    'sparkle': '<path d="M12 3.5c.6 4.2 2.3 5.9 6.5 6.5-4.2.6-5.9 2.3-6.5 6.5-.6-4.2-2.3-5.9-6.5-6.5 4.2-.6 5.9-2.3 6.5-6.5z"/>',
    'chev':    '<path d="m9 5 7 7-7 7"/>',
    'back':    '<path d="m15 5-7 7 7 7"/>',
    'pin':     '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    'clock':   '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    'people':  '<circle cx="12" cy="8.5" r="3.4"/><path d="M5.5 19.5c.8-3.3 3.3-5.2 6.5-5.2s5.7 1.9 6.5 5.2"/>',
    'cash':    '<rect x="3.5" y="6.5" width="17" height="11" rx="2.5"/><circle cx="12" cy="12" r="2.4"/>',
    'check':   '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    'chat':    '<path d="M5 18.5V7.5a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H8.5z"/>',
    'cal':     '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8.5 3v4M15.5 3v4M9 14.5l2 2 4-4"/>',
    'share':   '<path d="M12 4v11M8 7.5 12 4l4 3.5"/><path d="M7 11H6a1.5 1.5 0 0 0-1.5 1.5v6A1.5 1.5 0 0 0 6 20h12a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 18 11h-1"/>',
    'heart':   '<path d="M12 19.5s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 7.5 2.5c0 5.6-7.5 10-7.5 10z"/>',
    'stamp':   '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="5"/>',
    'bell':    '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z"/><path d="M10 20.5h4"/>',
    'mic':     '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5"/>',
}
def tabbar(active, dark=False):
    items = [('today', 'Today'), ('explore', 'Explore'), ('plans', 'Plans'), ('crews', 'Crews'), ('you', 'You')]
    cells = ''.join(f'<div class="tab{" on" if k == active else ""}">{ic(I[k], 25, 1.7)}<span>{t}</span></div>' for k, t in items)
    return f'<div class="tabbar">{cells}</div><div class="homebar"></div>'

def status(dark=False):
    return ('<div class="status"><span>9:41</span><span class="st-r">'
            '<svg width="17" height="11" viewBox="0 0 17 11"><g fill="currentColor"><rect x="0" y="7" width="3" height="4" rx=".8"/><rect x="4.5" y="5" width="3" height="6" rx=".8"/><rect x="9" y="2.5" width="3" height="8.5" rx=".8"/><rect x="13.5" y="0" width="3" height="11" rx=".8"/></g></svg>'
            '<svg width="15" height="11" viewBox="0 0 15 11"><path fill="currentColor" d="M7.5 2.3c2 0 3.9.8 5.3 2.1l1.1-1.1A9 9 0 0 0 7.5.7 9 9 0 0 0 1.1 3.3l1.1 1.1a7.5 7.5 0 0 1 5.3-2.1zm0 3.2c1.1 0 2.2.4 3 1.2l1.1-1.1a5.9 5.9 0 0 0-8.2 0l1.1 1.1c.8-.8 1.9-1.2 3-1.2zm0 3.1-1.6 1.6 1.6 1.6 1.6-1.6z"/></svg>'
            '<svg width="26" height="12" viewBox="0 0 26 12"><rect x=".5" y=".5" width="22" height="11" rx="3.2" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="17" height="8" rx="2" fill="currentColor"/><rect x="23.6" y="4" width="1.6" height="4" rx=".8" fill="currentColor" opacity=".45"/></svg>'
            '</span></div>')

def av(initials, cls):
    return f'<span class="av {cls}">{initials}</span>'

# ---------------- screens ----------------
def screen_home(theme='light'):
    return f'''
<div class="phone {theme}"><div class="screen">
  {status()}
  <div class="scroll">
    <div class="lt-row"><h1 class="large-title">Today</h1>{av("AK","a1 big")}</div>
    <div class="search">{ic(I['sparkle'],18,1.7)}<span>Ask Tilly: rooftop for 6 on Friday?</span>{ic(I['mic'],18,1.7)}</div>
    <div class="seg"><span class="on">For you</span><span>Food</span><span>Drinks</span><span>Events</span><span>Weekend</span></div>

    <div class="plan-card">
      <div class="pc-top"><span class="pc-label">Your next plan</span><span class="tag warn">Huddle closes 6pm</span></div>
      <div class="pc-title">Friday dinner</div>
      <div class="pc-meta">Fri 5 Dec · 8:00pm · Amani’s crew</div>
      <div class="pc-foot"><span class="stack">{av("WN","a2")}{av("BK","a3")}{av("AK","a1")}{av("JM","a4")}</span><span class="pc-votes">4 of 6 voted</span><span class="btn-sm">Vote</span></div>
    </div>

    <div class="sec-h"><h2>Tonight near you</h2><span class="see">See all</span></div>
    <div class="hscroll">
      <div class="card"><div class="photo" style="background-image:url({ph(395,520,400)})"><span class="ph-chip">Open till 2am</span></div>
        <div class="c-title">The Alchemist Yard</div><div class="c-meta">Westlands · Bar · KSh 1,500 pp</div><div class="c-seen">{av("WN","a2 xs")} Seen by 3 friends</div></div>
      <div class="card"><div class="photo" style="background-image:url({ph(452,520,400)})"><span class="ph-chip">8:30pm</span></div>
        <div class="c-title">Sauti Live: Friday set</div><div class="c-meta">Kilimani · Live music · KSh 1,000</div><div class="c-seen">{av("BK","a3 xs")} Brian is going</div></div>
    </div>

    <div class="sec-h"><h2>Lunch this weekend</h2><span class="see">See all</span></div>
    <div class="list">
      <div class="row"><div class="thumb" style="background-image:url({ph(431,160,160)})"></div><div class="r-main"><div class="r-t">Kahawa Garden Café</div><div class="r-s">Karen · Brunch · 4.7 from 212 Takes</div></div>{ic(I['chev'],16,2)}</div>
      <div class="row"><div class="thumb" style="background-image:url({ph(999,160,160)})"></div><div class="r-main"><div class="r-t">Mezze &amp; Co.</div><div class="r-s">Lavington · Lebanese · 4.6 from 98 Takes</div></div>{ic(I['chev'],16,2)}</div>
    </div>
  </div>
  {tabbar('today')}
</div></div>'''

def vote_row(img, name, meta, by, tally, mine, lead=False):
    segs = ''.join(f'<span class="{"on " + k.lower() if k == mine else ""}">{k}</span>' for k in ('In', 'Maybe', 'Pass'))
    i_n, m_n, p_n = tally; tot = 6
    bar = (f'<div class="tally"><i class="t-in" style="width:{i_n/tot*100:.0f}%"></i><i class="t-maybe" style="width:{m_n/tot*100:.0f}%"></i></div>'
           f'<div class="tally-l"><span><b>{i_n}</b> in</span><span><b>{m_n}</b> maybe</span><span><b>{p_n}</b> pass</span></div>')
    return f'''<div class="vote">
      <div class="v-top"><div class="thumb lg" style="background-image:url({img})"></div>
        <div class="r-main"><div class="r-t">{name}{' <span class="tag in">Leading</span>' if lead else ''}</div><div class="r-s">{meta}</div><div class="r-by">Pitched by {by}</div></div></div>
      {bar}
      <div class="ios-seg">{segs}</div></div>'''

def screen_huddle(theme='light'):
    return f'''
<div class="phone {theme}"><div class="screen">
  {status()}
  <div class="nav"><span class="nav-back">{ic(I['back'],22,2.2)}Plans</span><span class="nav-t">Friday dinner</span><span class="nav-r">Details</span></div>
  <div class="scroll">
    <div class="hud-head">
      <div class="overline-s">Huddle</div>
      <h1 class="title-1">Where are we eating?</h1>
      <div class="hud-meta"><span class="stack">{av("WN","a2")}{av("BK","a3")}{av("AK","a1")}{av("JM","a4")}{av("TO","a5")}{av("LC","a6")}</span><span>4 of 6 voted · closes 6pm</span></div>
    </div>
    {vote_row(ph(395,200,200), 'The Alchemist Yard', 'Westlands · KSh 2,500 pp', 'Wanjiru', (4,1,0), 'In', True)}
    {vote_row(ph(999,200,200), 'Mezze &amp; Co.', 'Lavington · KSh 2,200 pp', 'Brian', (2,2,1), 'Maybe')}
    {vote_row(ph(42,200,200), 'Cedar Room', 'Kilimani · KSh 3,000 pp', 'Joy', (1,1,3), 'Pass')}
    <div class="tilly-note">{av("T","tilly")}<div><b>Tilly</b> Kamau can’t eat nuts, so I checked: all three can do nut-free.</div></div>
  </div>
  <div class="bottom-bar"><span class="btn secondary">Pitch a spot</span><span class="btn primary">Call it</span></div>
  <div class="homebar"></div>
</div></div>'''

def screen_booked(theme='light'):
    return f'''
<div class="phone {theme}"><div class="screen dimmed">
  {status()}
  <div class="behind">
    <div class="nav"><span class="nav-back">{ic(I['back'],22,2.2)}Plans</span><span class="nav-t">Friday dinner</span><span class="nav-r"></span></div>
  </div>
  <div class="scrim"></div>
  <div class="sheet">
    <div class="grabber"></div>
    <div class="ok-badge">{ic(I['check'],30,2.6)}</div>
    <div class="its-on">It’s on.</div>
    <div class="sheet-sub">Tilly booked it by WhatsApp. The venue confirmed at 4:12pm.</div>
    <div class="ig">
      <div class="ig-row"><span class="ig-ic">{ic(I['pin'],18,1.8)}</span><span class="ig-k">Where</span><span class="ig-v">The Alchemist Yard</span></div>
      <div class="ig-row"><span class="ig-ic">{ic(I['clock'],18,1.8)}</span><span class="ig-k">When</span><span class="ig-v">Fri 5 Dec, 8:00pm</span></div>
      <div class="ig-row"><span class="ig-ic">{ic(I['people'],18,1.8)}</span><span class="ig-k">Table</span><span class="ig-v">6 people, garden</span></div>
      <div class="ig-row"><span class="ig-ic">{ic(I['cash'],18,1.8)}</span><span class="ig-k">Deposit</span><span class="ig-v">None</span></div>
    </div>
    <div class="fine">Free cancellation until 4pm Friday. <br>Booking code <span class="mono" style="white-space:nowrap">PLN-48K2</span></div>
    <div class="sheet-btns"><span class="btn primary wide">{ic(I['cal'],18,1.9)} Add to calendar</span><span class="btn secondary wide">{ic(I['share'],18,1.9)} Share with crew</span></div>
  </div>
</div></div>'''

# ---------------- home screens for the icon ----------------
OTHER_APPS = [('Weather', '#3B8EEA', '#7DBBF5', '<circle cx="12" cy="11" r="4.5" fill="#FFD54A"/><path d="M7 18h10a3 3 0 0 0 0-6 4.5 4.5 0 0 0-8.5 1.2A2.5 2.5 0 0 0 7 18z" fill="#fff"/>'),
              ('Notes', '#FFFFFF', '#F1EFEA', '<rect x="5" y="4" width="14" height="4" rx="1" fill="#F5C33B"/><path d="M6 12h12M6 15.5h12M6 19h8" stroke="#C9C6C0" stroke-width="1.4"/>'),
              ('Camera', '#D9D9DC', '#9E9EA3', '<rect x="4" y="7" width="16" height="11" rx="2.5" fill="#2B2B2E"/><circle cx="12" cy="12.5" r="3.4" fill="#6E6E73"/><circle cx="12" cy="12.5" r="2" fill="#1C1C1E"/>'),
              ('Music', '#FF5A6E', '#E8304A', '<path d="M10 17.5V7.5l8-2v10" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="8.3" cy="17.5" r="2" fill="#fff"/><circle cx="16.3" cy="15.5" r="2" fill="#fff"/>'),
              ('Wallet', '#1F1F22', '#000000', '<rect x="5" y="6" width="14" height="4" rx="1" fill="#F2A33A"/><rect x="5" y="9" width="14" height="4" rx="1" fill="#4CC36B"/><rect x="5" y="12" width="14" height="6" rx="1.5" fill="#3D8AF7"/>'),
              ('Mail', '#4FA6FF', '#1E73F0', '<rect x="5" y="7" width="14" height="10" rx="1.5" fill="#fff"/><path d="m5.5 7.8 6.5 5 6.5-5" fill="none" stroke="#1E73F0" stroke-width="1.3"/>'),
              ('Clock', '#1C1C1E', '#1C1C1E', '<circle cx="12" cy="12" r="7.5" fill="#fff"/><path d="M12 7.5V12l3 1.8" stroke="#1C1C1E" stroke-width="1.5" fill="none" stroke-linecap="round"/>'),
              ('Maps', '#7FD38A', '#E9E3D6', '<path d="M3 15 21 7" stroke="#F2C744" stroke-width="3"/><path d="M8 3v18" stroke="#fff" stroke-width="2"/><circle cx="15" cy="13" r="2.6" fill="#3D8AF7" stroke="#fff" stroke-width="1"/>'),
              ('Photos', '#FFFFFF', '#F4F4F4', ''.join(f'<ellipse cx="12" cy="7.6" rx="2.2" ry="4" fill="{c}" opacity=".85" transform="rotate({a} 12 12)"/>' for a, c in zip(range(0, 360, 45), ['#F6B83A', '#F28A2E', '#E8484A', '#C64B9E', '#7C5CD6', '#3E8EF0', '#3EBE6E', '#B3D34A']))),
              ('Calendar', '#FFFFFF', '#FFFFFF', '<text x="12" y="8.5" font-size="4" text-anchor="middle" fill="#E8484A" font-family="-apple-system" font-weight="600">FRI</text><text x="12" y="18.5" font-size="10" text-anchor="middle" fill="#1C1C1E" font-family="-apple-system" font-weight="300">5</text>'),
              ('Messages', '#6BE27F', '#2DC248', '<ellipse cx="12" cy="11.5" rx="7.5" ry="6" fill="#fff"/><path d="M7 15.5 6 19l4-2.4z" fill="#fff"/>')]

def app_icon(name, a, b, glyph, size, shape='ios'):
    r = '22.37%' if shape == 'ios' else '50%'
    return (f'<div class="app"><div class="app-i" style="width:{size}px;height:{size}px;border-radius:{r};background:linear-gradient(160deg,{a},{b})">'
            f'<svg viewBox="0 0 24 24" width="{size}" height="{size}">{glyph}</svg></div><span>{name}</span></div>')

def plansy_app(size, shape='ios', dark=False):
    r = '22.37%' if shape == 'ios' else '50%'
    src = ICON_DARK if dark else ICON
    return f'<div class="app"><img class="app-i" src="{src}" style="width:{size}px;height:{size}px;border-radius:{r}" alt="Plansy"><span>Plansy</span></div>'

def ios_home(dark):
    apps = OTHER_APPS[:]
    cells = [app_icon(*apps[i], 62) for i in range(5)] + [plansy_app(62, dark=dark)] + [app_icon(*apps[i], 62) for i in range(5, 11)]
    dock = ''.join(app_icon(*OTHER_APPS[i], 62).replace('<span>', '<span hidden>') for i in (10, 5, 8, 3))
    return (f'<div class="home ios {"dark" if dark else "light"}">{status()}<div class="grid4">{"".join(cells)}</div>'
            f'<div class="dots"><i class="on"></i><i></i></div><div class="dock">{dock}</div></div>')

def android_home(dark):
    cells = [app_icon(*OTHER_APPS[i], 54, 'circle') for i in (0, 1, 2, 3)] + [plansy_app(54, 'circle', dark)] + \
            [app_icon(*OTHER_APPS[i], 54, 'circle') for i in (5, 6, 7)]
    return (f'<div class="home android {"dark" if dark else "light"}"><div class="a-status"><span>9:41</span><span>▾ ▮ 100%</span></div>'
            f'<div class="a-clock">Fri 5 Dec</div><div class="grid5">{"".join(cells)}</div>'
            f'<div class="a-search"><span class="g">P</span>Search apps and the web</div><div class="a-nav"></div></div>')

def _lum(h):
    c = [int(h.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    c = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

def cr(a, b):
    """WCAG 2.1 contrast ratio, computed so the sheet never shows a stale number."""
    x, y = sorted((_lum(a), _lum(b)))
    return (y + 0.05) / (x + 0.05)

def swatch(name, hexv, role, fg='#fff', note=''):
    return (f'<div class="sw"><div class="sw-c" style="background:{hexv};color:{fg}"><span>{note}</span></div>'
            f'<div class="sw-n">{name}</div><div class="sw-h">{hexv}</div><div class="sw-r">{role}</div></div>')

def stamp(top, big, kind):
    return f'<div class="stamp {kind}"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="56"/><circle cx="60" cy="60" r="47" class="ring"/></svg><div class="s-in"><span class="s-top">{top}</span><span class="s-big">{big}</span></div></div>'

CSS = r'''
:root{--ink:#17181C;--ink2:#474A51;--muted:#676A72;--line:#E1E3E8;--cloud:#ECEDF1;--paper:#F5F6F8;--white:#fff;
--blue:#2457F5;--blue5:#3D6BFF;--blue7:#1B46D1;--blue1:#DFE8FF;--blue3:#93B2FF;--blue4:#6690FF;--jac:#9B3CD9;--jac7:#8230BD;--jac1:#F5EAFC;--jac3:#D585F5;
--ok:#1A7F46;--ok1:#DFF3E7;--warn:#A85700;--warn1:#FFF0D9;--err:#D42A36;
--g950:#17181C;--g900:#202227;--g800:#2A2C32;--g700:#383B42;--g300:#9EA2AA;--g200:#D3D6DC;--g50:#F3F4F6;
--sys:-apple-system,BlinkMacSystemFont,"SF Pro Text","Roboto Flex",Roboto,"Segoe UI",system-ui,sans-serif;
--disp:"Figtree",-apple-system,system-ui,sans-serif}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-font-smoothing:antialiased}
body{background:var(--paper);color:var(--ink);font:400 16px/1.5 var(--sys);letter-spacing:-.01em}
.wrap{max-width:1240px;margin:0 auto;padding:0 40px}
section{padding:96px 0;border-top:1px solid var(--line)}
.eyebrow{font:600 13px/18px var(--sys);color:var(--blue7);margin-bottom:10px}
h2.h{font:700 40px/1.1 var(--disp);letter-spacing:-.025em;margin-bottom:14px}
p.lede{font-size:18px;line-height:1.5;color:var(--ink2);max-width:660px}
.mt{margin-top:40px}
/* hero */
.hero{background:var(--g950);color:var(--g50);padding:72px 0 88px;overflow:hidden}
.hero .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:96px}
.hero .top img{height:44px}
.hero .meta{font-size:13px;color:var(--g300)}
.hero-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:40px;align-items:center}
.hero h1{font:800 88px/0.98 var(--disp);letter-spacing:-.04em}
.hero h1 em{font-style:normal;color:var(--blue3)}
.hero p{font-size:20px;line-height:1.5;color:var(--g200);max-width:520px;margin-top:28px}
.hero .chips{display:flex;gap:8px;margin-top:32px;flex-wrap:wrap}
.hero .chips span{font-size:13px;color:var(--g200);border:1px solid var(--g700);border-radius:99px;padding:6px 12px}
.hero-icon{justify-self:center;position:relative}
.hero-icon img{width:300px;height:300px;border-radius:67px;box-shadow:0 40px 80px -24px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.06)}
/* concepts */
.cgrid{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.cc{background:var(--white);border:1px solid var(--line);border-radius:20px;overflow:hidden}
.cc img{width:100%;display:block}
.cc .cap{padding:16px 22px 22px;border-top:1px solid var(--line)}
.cc .cap b{font:700 17px/1.3 var(--disp)}
.cc .cap p{font-size:14px;color:var(--muted);margin-top:4px;line-height:1.45}
.cc.chosen{grid-column:1/-1;border:2px solid var(--blue);box-shadow:0 0 0 6px var(--blue1)}
.cc.chosen .cap{display:flex;gap:16px;align-items:baseline}
.cc.chosen .cap .tag{flex:none}
/* logo */
.lgrid{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.lt{border-radius:20px;height:240px;display:flex;align-items:center;justify-content:center;position:relative;border:1px solid var(--line)}
.lt img{height:64px}
.lt .lbl{position:absolute;left:18px;top:14px;font-size:12px;color:var(--muted)}
.lt.dk{background:var(--g950);border-color:var(--g950)} .lt.dk .lbl{color:var(--g300)}
.lt.ph{background:center/cover;border:0} .lt.ph::before{content:"";position:absolute;inset:0;border-radius:20px;background:rgba(23,24,28,.35)} .lt.ph img{position:relative} .lt.ph .lbl{color:#fff;z-index:1}
.anat{display:grid;grid-template-columns:1.2fr .8fr;gap:20px;margin-top:20px}
.anat .box{background:var(--white);border:1px solid var(--line);border-radius:20px;padding:28px}
.cs{position:relative;display:inline-block;padding:28px;outline:1px dashed #A9BEF5;outline-offset:0;background:repeating-linear-gradient(45deg,#EEF3FF 0 6px,#fff 6px 12px)}
.cs img{display:block;height:72px;background:#fff}
.kv{font-size:14px;color:var(--ink2);line-height:1.6;margin-top:16px}
.kv b{color:var(--ink)}
.sizes{display:flex;align-items:flex-end;gap:28px;margin-top:8px}
.sizes div{text-align:center;font-size:12px;color:var(--muted)}
/* icon tests */
.itest{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.itest .box{border-radius:20px;padding:32px;display:flex;align-items:flex-end;gap:36px;border:1px solid var(--line);background:#fff}
.itest .box.dk{background:var(--g950);border-color:var(--g950);color:var(--g300)}
.itest .box div{text-align:center;font-size:12px;color:var(--muted)}
.itest .box.dk div{color:var(--g300)}
.itest img{display:block;margin-bottom:10px}
.homes{display:flex;gap:28px;justify-content:center;flex-wrap:wrap;margin-top:28px}
.home{width:300px;height:560px;border-radius:44px;position:relative;overflow:hidden;padding:0 18px;box-shadow:0 0 0 8px #111,0 0 0 9px #333,0 30px 60px -20px rgba(0,0,0,.4)}
.home.ios.light{background:linear-gradient(170deg,#F7E7DA 0%,#E9C9B6 45%,#C9B3C9 100%)}
.home.ios.dark{background:linear-gradient(170deg,#2B2730 0%,#1E1C22 55%,#3A2A2A 100%)}
.home.android.light{background:linear-gradient(170deg,#E8EEF0,#CFDCD8)}
.home.android.dark{background:linear-gradient(170deg,#23262A,#141618)}
.home .status{padding:14px 10px 0;height:44px;font-size:13px}
.home.dark .status,.home.dark .app span{color:#fff}
.grid4{display:grid;grid-template-columns:repeat(4,1fr);row-gap:18px;margin-top:22px}
.grid5{display:grid;grid-template-columns:repeat(4,1fr);row-gap:18px;margin-top:190px}
.app{display:flex;flex-direction:column;align-items:center;gap:5px}
.app-i{display:block;box-shadow:0 1px 2px rgba(0,0,0,.12);overflow:hidden}
.app span{font-size:10.5px;color:#17181C;letter-spacing:0}
.home.light .app span{color:#2a2420}
.dots{position:absolute;bottom:108px;left:0;right:0;display:flex;justify-content:center;gap:7px}
.dots i{width:6px;height:6px;border-radius:9px;background:rgba(0,0,0,.25)} .dots i.on{background:rgba(0,0,0,.6)}
.home.dark .dots i{background:rgba(255,255,255,.3)} .home.dark .dots i.on{background:#fff}
.dock{position:absolute;left:10px;right:10px;bottom:12px;height:86px;border-radius:32px;background:rgba(255,255,255,.35);backdrop-filter:blur(20px);display:flex;justify-content:space-around;align-items:center}
.home.dark .dock{background:rgba(255,255,255,.12)}
.a-status{display:flex;justify-content:space-between;padding:14px 8px 0;font-size:12px;color:#222}
.home.dark .a-status,.home.dark .a-clock{color:#fff}
.a-clock{font:400 34px/1.1 "Roboto Flex",Roboto,var(--sys);color:#1d2a2a;margin:34px 6px 0}
.a-search{position:absolute;left:16px;right:16px;bottom:44px;height:46px;border-radius:30px;background:rgba(255,255,255,.85);display:flex;align-items:center;gap:10px;padding:0 16px;font:14px Roboto,var(--sys);color:#555}
.home.dark .a-search{background:#2C3034;color:#bbb}
.a-search .g{width:22px;height:22px;border-radius:50%;background:var(--ink);color:#fff;font-size:11px;display:grid;place-items:center;font-weight:700}
.a-nav{position:absolute;bottom:14px;left:50%;width:110px;height:4px;margin-left:-55px;border-radius:4px;background:rgba(0,0,0,.4)} .home.dark .a-nav{background:rgba(255,255,255,.6)}
.home-cap{width:300px;text-align:center;font-size:13px;color:var(--muted);margin-top:18px}
/* palette */
.pal{display:grid;grid-template-columns:repeat(4,1fr);gap:20px}
.pal.small{grid-template-columns:repeat(7,1fr);gap:14px}
.ramp{display:grid;grid-template-columns:repeat(10,1fr);border-radius:16px;overflow:hidden;border:1px solid rgba(0,0,0,.05)}
.ramp div{height:96px;padding:10px 12px;display:flex;flex-direction:column;justify-content:flex-end;font-size:12px;line-height:1.35}
.ramp b{font-weight:600} .ramp span{font:11px ui-monospace,Menlo,monospace;opacity:.85}
.sw-c{height:132px;border-radius:16px;display:flex;align-items:flex-end;padding:12px 14px;font-size:12px;font-weight:600;border:1px solid rgba(0,0,0,.05)}
.pal.small .sw-c{height:84px;border-radius:12px}
.sw-n{font-weight:600;font-size:15px;margin-top:10px}
.sw-h{font:13px ui-monospace,"SF Mono",Menlo,monospace;color:var(--muted)}
.sw-r{font-size:13px;color:var(--ink2);margin-top:2px;line-height:1.4}
.ratio{width:100%;border-collapse:collapse;font-size:14px;margin-top:20px;background:var(--white);border-radius:16px;overflow:hidden;border:1px solid var(--line)}
.ratio td,.ratio th{padding:10px 16px;border-bottom:1px solid var(--line);text-align:left}
.ratio th{font-weight:600;color:var(--muted);font-size:13px;background:var(--paper)}
.ratio td:nth-child(3){font-variant-numeric:tabular-nums}
.chipc{display:inline-block;width:14px;height:14px;border-radius:4px;vertical-align:-2px;margin-right:4px;border:1px solid rgba(0,0,0,.08)}
.pass{color:var(--ok);font-weight:600}
.two{display:grid;grid-template-columns:1fr 1fr;gap:24px}
/* type */
.type-hero{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.tcard{background:var(--white);border:1px solid var(--line);border-radius:20px;padding:32px}
.tcard .big{font-size:96px;line-height:1;letter-spacing:-.04em}
.tcard .nm{font-weight:600;margin-top:20px} .tcard .ds{font-size:14px;color:var(--muted);margin-top:4px;line-height:1.5}
.scale{background:var(--white);border:1px solid var(--line);border-radius:20px;margin-top:20px;overflow:hidden}
.scale .r{display:grid;grid-template-columns:170px 1fr 210px;align-items:baseline;padding:14px 28px;border-bottom:1px solid var(--line)}
.scale .r:last-child{border-bottom:0}
.scale .k{font-size:13px;color:var(--muted)} .scale .m{font:12px ui-monospace,Menlo,monospace;color:var(--muted);text-align:right}
/* tokens */
.tok{display:grid;grid-template-columns:repeat(3,1fr);gap:20px}
.tok .box{background:var(--white);border:1px solid var(--line);border-radius:20px;padding:24px}
.tok h3{font:700 18px/1.2 var(--disp);margin-bottom:16px}
.rad{display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap}
.rad div{width:52px;height:52px;background:var(--blue1);border:1.5px solid var(--blue);display:grid;place-items:center;font-size:11px;color:var(--blue7)}
.spc{display:flex;flex-direction:column;gap:6px;font-size:12px;color:var(--muted)}
.spc i{display:inline-block;height:10px;background:var(--ink);border-radius:2px;vertical-align:middle;margin-right:8px}
.elev{display:flex;gap:16px}
.elev div{flex:1;height:72px;border-radius:14px;background:var(--white);display:grid;place-items:center;font-size:12px;color:var(--muted)}
.mot{font-size:13px;color:var(--ink2);line-height:1.8}
.mot code{font:12px ui-monospace,Menlo,monospace;color:var(--muted)}
/* imagery */
.photos{display:grid;grid-template-columns:2fr 1fr 1fr;grid-template-rows:200px 200px;gap:12px}
.photos div{border-radius:16px;background:#ddd center/cover;position:relative}
.photos div:first-child{grid-row:span 2}
.photos span{position:absolute;left:12px;bottom:10px;color:#fff;font-size:12px;font-weight:600;text-shadow:0 1px 6px rgba(0,0,0,.5)}
.rules{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:20px}
.rules .box{background:var(--white);border:1px solid var(--line);border-radius:20px;padding:24px 28px;font-size:15px;line-height:1.6;color:var(--ink2)}
.rules h4{font:700 16px var(--sys);color:var(--ink);margin-bottom:8px}
.do{color:var(--ok);font-weight:600} .dont{color:var(--err);font-weight:600}
.badges{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:20px;margin-top:20px}
.badges .box{background:var(--white);border:1px solid var(--line);border-radius:20px;padding:28px}
.badges h3{font:700 18px/1.2 var(--disp);margin-bottom:6px}
.badges p{font-size:14px;color:var(--muted);margin-bottom:20px;line-height:1.5}
.stamps{display:flex;gap:16px}
.stamp{width:104px;height:104px;position:relative}
.stamp svg{position:absolute;inset:0}
.stamp.blue circle{fill:var(--blue)} .stamp.blue .ring{fill:none;stroke:rgba(255,255,255,.55);stroke-width:1.5;stroke-dasharray:2 3.2}
.stamp.ink circle{fill:var(--ink)} .stamp.ink .ring{fill:none;stroke:rgba(255,255,255,.4);stroke-width:1.5;stroke-dasharray:2 3.2}
.stamp.line circle{fill:#fff;stroke:var(--ink);stroke-width:2} .stamp.line .ring{fill:none;stroke:var(--ink);stroke-width:1.2;stroke-dasharray:2 3.2}
.s-in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;text-align:center}
.stamp.line .s-in{color:var(--ink)}
.s-top{font:600 9.5px/1 var(--sys);letter-spacing:.02em;opacity:.85}
.s-big{font:800 19px/1.05 var(--disp);letter-spacing:-.02em;margin-top:4px}
.tags{display:flex;flex-wrap:wrap;gap:8px}
.icons{display:grid;grid-template-columns:repeat(6,1fr);gap:14px;color:var(--ink)}
.icons div{display:flex;flex-direction:column;align-items:center;gap:6px;font-size:11px;color:var(--muted)}
.icons svg{color:var(--ink)}
/* phones */
.phones{display:flex;gap:40px;justify-content:center;flex-wrap:wrap;margin-left:-70px;margin-right:-70px}
.phone{width:390px;height:844px;border-radius:56px;padding:0;position:relative;box-shadow:0 0 0 10px #121214,0 0 0 11px #3a3a3c,0 50px 90px -30px rgba(23,24,28,.45);overflow:hidden;flex:none}
.pcap{text-align:center;margin-top:28px;font-size:14px;color:var(--muted)} .pcap b{color:var(--ink);display:block;font-size:15px}
.screen{position:absolute;inset:0;background:var(--paper);color:var(--ink);font-family:var(--sys);overflow:hidden}
.phone.dark .screen{background:var(--g950);color:var(--g50)}
.status{height:54px;display:flex;justify-content:space-between;align-items:center;padding:6px 32px 0 44px;font:600 17px/1 var(--sys);letter-spacing:-.02em;position:relative;z-index:3}
.st-r{display:flex;gap:6px;align-items:center}
.scroll{padding:0 16px 120px}
.lt-row{display:flex;justify-content:space-between;align-items:center;padding:4px 4px 10px}
.large-title{font:700 34px/41px var(--sys);letter-spacing:.01em}
.av{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;font:600 11px/1 var(--sys);color:var(--ink);border:2px solid var(--paper)}
.phone.dark .av{border-color:var(--g900)}
.av.big{width:36px;height:36px;font-size:13px;border:0}
.av.xs{width:20px;height:20px;font-size:8px;border:0;margin-right:4px}
.a1{background:#F6D2C4}.a2{background:#D9D0F7}.a3{background:#CFE8D9}.a4{background:#F7E2B9}.a5{background:#D4E2F1}.a6{background:#E6E1DA}
.av.tilly{background:var(--jac);color:#fff;border:0;width:30px;height:30px;font-size:13px;flex:none}
.search{height:40px;border-radius:12px;background:var(--cloud);display:flex;align-items:center;gap:8px;padding:0 10px;color:var(--muted);font-size:17px;letter-spacing:-.02em}
.search svg:first-child{color:var(--jac)} .search span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.phone.dark .search{background:var(--g800);color:var(--g300)} .phone.dark .search svg:first-child{color:var(--jac3)}
.seg{display:flex;gap:8px;margin:14px -16px 0;padding:0 16px;overflow:hidden}
.seg span{flex:none;font:500 15px/1 var(--sys);padding:9px 14px;border-radius:99px;background:#fff;border:1px solid var(--line);color:var(--ink)}
.seg span.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.phone.dark .seg span{background:var(--g900);border-color:var(--g700);color:var(--g50)} .phone.dark .seg span.on{background:var(--g50);color:var(--g950)}
.plan-card{margin-top:20px;background:#fff;border-radius:16px;padding:16px;box-shadow:0 1px 2px rgba(23,24,28,.05)}
.phone.dark .plan-card{background:var(--g900);box-shadow:none}
.pc-top{display:flex;justify-content:space-between;align-items:center}
.pc-label{font:400 13px/18px var(--sys);color:var(--muted)} .phone.dark .pc-label{color:var(--g300)}
.pc-title{font:600 22px/28px var(--sys);letter-spacing:.01em;margin-top:6px}
.pc-meta{font-size:15px;line-height:20px;color:var(--ink2);margin-top:2px} .phone.dark .pc-meta{color:var(--g200)}
.pc-foot{display:flex;align-items:center;gap:10px;margin-top:14px}
.stack{display:flex} .stack .av{margin-left:-6px;font-size:10px;border-color:#fff} .stack .av:first-child{margin-left:0}
.phone.dark .stack .av{border-color:var(--g900)}
.pc-votes{font-size:15px;color:var(--ink2);flex:1} .phone.dark .pc-votes{color:var(--g200)}
.btn-sm{font:600 15px/1 var(--sys);background:var(--blue);color:#fff;padding:9px 16px;border-radius:99px}
.phone.dark .btn-sm{background:var(--blue3);color:var(--g950)}
.tag{display:inline-block;font:600 12px/1 var(--sys);padding:5px 8px;border-radius:6px;vertical-align:2px}
.tag.warn{background:var(--warn1);color:var(--warn)} .tag.in{background:var(--ok1);color:var(--ok)} .tag.em{background:var(--blue1);color:var(--blue7)} .tag.jac{background:var(--jac1);color:var(--jac7)} .tag.neu{background:var(--cloud);color:var(--ink2)}
.phone.dark .tag.warn{background:#3A2C17;color:#FFB547}
.sec-h{display:flex;justify-content:space-between;align-items:baseline;margin:28px 4px 12px}
.sec-h h2{font:700 22px/28px var(--sys);letter-spacing:.01em}
.see{font-size:17px;color:var(--blue7)} .phone.dark .see{color:var(--blue3)}
.hscroll{display:flex;gap:12px;margin-right:-16px;overflow:hidden}
.card{width:244px;flex:none}
.photo{height:176px;border-radius:16px;background:#cfc6bd center/cover;position:relative}
.ph-chip{position:absolute;left:10px;top:10px;font:600 12px/1 var(--sys);background:rgba(23,24,28,.55);backdrop-filter:blur(10px);color:#fff;padding:6px 9px;border-radius:99px}
.c-title{font:600 17px/22px var(--sys);letter-spacing:-.02em;margin-top:10px}
.c-meta{font-size:15px;line-height:20px;color:var(--muted)} .phone.dark .c-meta{color:var(--g300)}
.c-seen{font-size:13px;color:var(--ink2);margin-top:6px;display:flex;align-items:center} .phone.dark .c-seen{color:var(--g200)}
.list{background:#fff;border-radius:12px;overflow:hidden}
.phone.dark .list{background:var(--g900)}
.row{display:flex;align-items:center;gap:12px;padding:10px 14px 10px 12px;position:relative;color:var(--g300)}
.row+.row::before{content:"";position:absolute;left:80px;right:0;top:0;height:.5px;background:var(--line)}
.phone.dark .row+.row::before{background:var(--g700)}
.thumb{width:56px;height:56px;border-radius:10px;background:#ccc center/cover;flex:none}
.thumb.lg{width:64px;height:64px;border-radius:12px}
.r-main{flex:1;min-width:0}
.r-t{font:600 17px/22px var(--sys);letter-spacing:-.02em;color:var(--ink)} .phone.dark .r-t{color:var(--g50)}
.r-s{font-size:15px;line-height:20px;color:var(--muted)} .phone.dark .r-s{color:var(--g300)}
.r-by{font-size:13px;line-height:18px;color:var(--muted);margin-top:2px} .phone.dark .r-by,.phone.dark .tally-l{color:var(--g300)}
.tabbar{position:absolute;left:0;right:0;bottom:0;height:84px;padding-top:7px;display:flex;justify-content:space-around;background:rgba(245,246,248,.86);backdrop-filter:blur(20px);border-top:.5px solid rgba(0,0,0,.12);z-index:4}
.phone.dark .tabbar{background:rgba(23,24,28,.88);border-top-color:rgba(255,255,255,.1)}
.tab{display:flex;flex-direction:column;align-items:center;gap:3px;width:70px;color:#8A8D94;font:500 10px/1 var(--sys);letter-spacing:.01em}
.tab.on{color:var(--blue)} .phone.dark .tab.on{color:var(--blue3)} .phone.dark .tab{color:#8A8D94}
.homebar{position:absolute;left:50%;bottom:8px;width:136px;height:5px;margin-left:-68px;border-radius:5px;background:#17181C;z-index:5}
.phone.dark .homebar{background:#fff}
/* huddle */
.nav{height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 16px 0 8px;font-size:17px;letter-spacing:-.02em;position:relative}
.nav-back{display:flex;align-items:center;color:var(--blue7);gap:0} .nav-back svg{margin-right:2px}
.nav-t{position:absolute;left:0;right:0;text-align:center;font-weight:600;pointer-events:none}
.nav-r{color:var(--blue7)}
.phone.dark .nav-back,.phone.dark .nav-r{color:var(--blue3)}
.hud-head{padding:8px 4px 18px}
.overline-s{font:600 13px/18px var(--sys);color:var(--jac7)} .phone.dark .overline-s{color:var(--jac3)}
.title-1{font:700 28px/34px var(--sys);letter-spacing:.01em;margin-top:2px}
.hud-meta{display:flex;align-items:center;gap:10px;font-size:15px;color:var(--ink2);margin-top:12px} .phone.dark .hud-meta{color:var(--g200)}
.vote{background:#fff;border-radius:16px;padding:14px;margin-bottom:12px}
.phone.dark .vote{background:var(--g900)}
.v-top{display:flex;gap:12px}
.tally{display:flex;height:6px;border-radius:6px;background:var(--cloud);overflow:hidden;margin-top:14px;gap:2px}
.phone.dark .tally{background:var(--g800)}
.tally i{display:block;height:100%} .t-in{background:var(--ok)} .t-maybe{background:var(--jac)}
.phone.dark .t-in{background:#4CD483} .phone.dark .t-maybe{background:var(--jac3)}
.tally-l{display:flex;gap:14px;font-size:13px;color:var(--muted);margin-top:6px} .tally-l b{color:var(--ink);font-weight:600} .phone.dark .tally-l b{color:var(--g50)}
.ios-seg{display:grid;grid-template-columns:repeat(3,1fr);background:var(--cloud);border-radius:9px;padding:2px;margin-top:12px}
.phone.dark .ios-seg{background:var(--g800)}
.ios-seg span{text-align:center;font:500 14px/30px var(--sys);border-radius:7px;color:var(--ink)}
.phone.dark .ios-seg span{color:var(--g50)}
.ios-seg span.on{background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.08),0 0 0 .5px rgba(0,0,0,.04);font-weight:600}
.ios-seg span.on.in{color:var(--ok)} .ios-seg span.on.maybe{color:var(--jac7)} .ios-seg span.on.pass{color:var(--ink2)}
.phone.dark .ios-seg span.on{background:var(--g700)} .phone.dark .ios-seg span.on.in{color:#4CD483}
.tilly-note{display:flex;gap:10px;align-items:flex-start;background:var(--jac1);border-radius:14px;padding:12px 14px;font-size:15px;line-height:20px;color:#3B1A55;margin-top:4px}
.tilly-note b{color:var(--jac7);margin-right:2px}
.phone.dark .tilly-note{background:#2E2240;color:var(--g200)} .phone.dark .tilly-note b{color:var(--jac3)}
.phone.dark .bottom-bar{background:rgba(23,24,28,.9);border-top-color:rgba(255,255,255,.1)}
.phone.dark .sheet-sub{color:var(--g200)} .phone.dark .ig-row+.ig-row::before{background:var(--g700)} .phone.dark .mono{color:var(--g50)} .phone.dark .ok-badge{background:#173826;color:#4CD483} .phone.dark .grabber{background:var(--g700)}
.phone.dark .ios-seg span.on.maybe{color:var(--jac3)} .phone.dark .ios-seg span.on.pass{color:var(--g200)} .phone.dark .tag.in{background:#173826;color:#4CD483}
.bottom-bar{position:absolute;left:0;right:0;bottom:0;padding:12px 16px 34px;display:grid;grid-template-columns:1fr 1fr;gap:10px;background:rgba(245,246,248,.9);backdrop-filter:blur(20px);border-top:.5px solid rgba(0,0,0,.1)}
.btn{display:flex;align-items:center;justify-content:center;gap:8px;height:50px;border-radius:14px;font:600 17px/1 var(--sys);letter-spacing:-.02em}
.btn.primary{background:var(--blue);color:#fff} .btn.secondary{background:var(--cloud);color:var(--ink)}
.phone.dark .btn.primary{background:var(--blue3);color:var(--g950)} .phone.dark .btn.secondary{background:var(--g800);color:var(--g50)}
/* booked sheet */
.behind{opacity:1}
.scrim{position:absolute;inset:0;background:rgba(23,24,28,.4);z-index:2}
.dimmed .status{color:var(--ink)}
.sheet{position:absolute;left:0;right:0;bottom:0;top:118px;background:#fff;border-radius:24px 24px 0 0;z-index:3;padding:10px 20px 40px;display:flex;flex-direction:column;align-items:center}
.phone.dark .sheet{background:var(--g900)}
.grabber{width:36px;height:5px;border-radius:5px;background:#D2D5DB;margin-bottom:34px}
.ok-badge{width:64px;height:64px;border-radius:50%;background:var(--ok1);color:var(--ok);display:grid;place-items:center}
.its-on{font:800 40px/1.05 var(--disp);letter-spacing:-.03em;margin-top:18px}
.sheet-sub{font-size:16px;line-height:21px;color:var(--ink2);text-align:center;margin-top:8px;max-width:300px}
.ig{width:100%;background:var(--paper);border-radius:12px;margin-top:26px}
.phone.dark .ig{background:var(--g800)}
.ig-row{display:flex;align-items:center;gap:12px;padding:0 14px;height:50px;position:relative;font-size:17px;letter-spacing:-.02em}
.ig-row+.ig-row::before{content:"";position:absolute;left:44px;right:0;top:0;height:.5px;background:var(--line)}
.ig-ic{color:var(--muted);display:grid} .ig-k{color:var(--muted);width:66px} .ig-v{flex:1;text-align:right;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fine{font-size:13px;line-height:18px;color:var(--muted);text-align:center;margin-top:14px;padding:0 10px}
.mono{font:600 13px ui-monospace,"SF Mono",Menlo,monospace;color:var(--ink)}
.sheet-btns{width:100%;display:flex;flex-direction:column;gap:10px;margin-top:auto}
footer{padding:48px 0 80px;color:var(--muted);font-size:13px;border-top:1px solid var(--line)}
:root{color-scheme:light}
@media (prefers-color-scheme:dark){
:root{color-scheme:dark;--ink:#F3F4F6;--ink2:#D3D6DC;--muted:#9EA2AA;--line:#383B42;--cloud:#2A2C32;--paper:#17181C;--white:#202227;
--blue7:#93B2FF;--blue1:#1D2747;--jac7:#D585F5;--jac1:#2E2240;--ok:#4CD483;--ok1:#173826;--warn:#FFB547;--warn1:#3A2C17}
.cc.chosen{border-color:var(--blue3)}
.lt.dk,.itest .box.dk{border-color:var(--g700)}
.phone,.lt,.stamp,.home,.cs{--ink:#17181C;--ink2:#474A51;--muted:#676A72;--line:#E1E3E8;--cloud:#ECEDF1;--paper:#F5F6F8;--white:#fff;
--blue7:#1B46D1;--blue1:#DFE8FF;--jac7:#8230BD;--jac1:#F5EAFC;--ok:#1A7F46;--ok1:#DFF3E7;--warn:#A85700;--warn1:#FFF0D9}
.lt .lbl{color:#676A72}
.sw-c,.ramp{border-color:rgba(255,255,255,.12)}
.stamp.ink circle:first-child{stroke:#383B42;stroke-width:1.5}
}
'''

def build():
    concepts = ''.join(f'<div class="cc"><img src="{uri(f)}" alt="{t}"><div class="cap"><b>{t}</b><p>{d}</p></div></div>' for f, t, d in CONCEPTS)
    chosen = f'<div class="cc chosen"><img src="{uri(CHOSEN[0])}" alt="{CHOSEN[1]}"><div class="cap"><span class="tag em">Chosen</span><b>{CHOSEN[1]}</b><p style="margin:0">{CHOSEN[2]}</p></div></div>'
    contrast_rows = [
        ('#FFFFFF', '#2457F5', 'White on Cobalt (primary button, body-size text)'),
        ('#2457F5', '#F5F6F8', 'Cobalt as text or icon on Paper'),
        ('#2457F5', '#FFFFFF', 'Cobalt as text on white (links)'),
        ('#1B46D1', '#F5F6F8', 'Cobalt 700 on Paper (long blue text)'),
        ('#1B46D1', '#DFE8FF', 'Cobalt 700 on Cobalt 100 (New tag, selected chip)'),
        ('#17181C', '#F5F6F8', 'Ink on Paper'),
        ('#474A51', '#F5F6F8', 'Ink 2 on Paper'),
        ('#676A72', '#F5F6F8', 'Muted on Paper'),
        ('#FFFFFF', '#9B3CD9', 'White on Jacaranda (Tilly)'),
        ('#9B3CD9', '#F5F6F8', 'Jacaranda as text on Paper (Maybe)'),
        ('#8230BD', '#F5EAFC', 'Jacaranda 700 on Jacaranda 100 (Tilly bubble)'),
        ('#FFFFFF', '#1A7F46', 'White on Success (In)'),
        ('#A85700', '#F5F6F8', 'Warning on Paper'),
        ('#D42A36', '#F5F6F8', 'Error on Paper'),
        ('#93B2FF', '#17181C', 'Cobalt 300 on Grey 950 (dark primary as text)'),
        ('#93B2FF', '#202227', 'Cobalt 300 on Grey 900 (dark cells)'),
        ('#17181C', '#93B2FF', 'Grey 950 on Cobalt 300 (dark button)'),
        ('#D585F5', '#17181C', 'Jacaranda 300 on Grey 950'),
        ('#F3F4F6', '#17181C', 'Grey 50 on Grey 950 (dark text)'),
        ('#9EA2AA', '#202227', 'Grey 300 on Grey 900 (dark muted)'),
        ('#4CD483', '#17181C', 'Success 300 on Grey 950'),
        ('#FF6B70', '#17181C', 'Error 300 on Grey 950'),
    ]
    contrast_rows = [(x, y, n, f'{cr(x, y):.2f}') for x, y, n in contrast_rows]
    RAMP = [('50', '#EEF3FF'), ('100', '#DFE8FF'), ('200', '#BFD1FF'), ('300', '#93B2FF'), ('400', '#6690FF'),
            ('500', '#3D6BFF'), ('600', '#2457F5'), ('700', '#1B46D1'), ('800', '#1A3AA3'), ('900', '#182F78')]
    ramp = ''.join(f'<div style="background:{h};color:{"#17181C" if _lum(h) > 0.3 else "#fff"}"><b>{k}{" · primary" if k == "600" else ""}</b><span>{h}</span></div>' for k, h in RAMP)
    ctab = ''.join(f'<tr><td><span class="chipc" style="background:{b}"></span><span class="chipc" style="background:{a}"></span></td><td>{n}</td><td>{r}</td><td class="pass">AA</td></tr>' for a, b, n, r in contrast_rows)
    scale = [('display-xl', 'Figtree 800 · 48/52', 'It’s on.', 'font:800 48px/52px var(--disp);letter-spacing:-.03em'),
             ('display', 'Figtree 800 · 34/40', 'Everyone’s in.', 'font:800 34px/40px var(--disp);letter-spacing:-.024em'),
             ('large-title', 'SF Pro Bold · 34/41', 'Today', 'font:700 34px/41px var(--sys)'),
             ('title-1', 'SF Pro Bold · 28/34', 'Where are we eating?', 'font:700 28px/34px var(--sys)'),
             ('title-2', 'SF Pro Bold · 22/28', 'Tonight near you', 'font:700 22px/28px var(--sys)'),
             ('title-3', 'SF Pro Semibold · 20/25', 'Friday dinner', 'font:600 20px/25px var(--sys)'),
             ('headline', 'SF Pro Semibold · 17/22', 'The Alchemist Yard', 'font:600 17px/22px var(--sys)'),
             ('body-lg', 'SF Pro Regular · 17/22', 'Tilly found three places with a table for 6 at 8pm.', 'font:400 17px/22px var(--sys)'),
             ('body', 'SF Pro Regular · 15/20', 'Westlands · Bar · KSh 1,500 pp', 'font:400 15px/20px var(--sys);color:var(--ink2)'),
             ('footnote', 'SF Pro Regular · 13/18', 'Free cancellation until 4pm Friday.', 'font:400 13px/18px var(--sys);color:var(--muted)'),
             ('caption', 'SF Pro Regular · 12/16', 'Seen by 3 friends', 'font:400 12px/16px var(--sys);color:var(--muted)')]
    srows = ''.join(f'<div class="r"><span class="k">{k}</span><span style="{st}">{s}</span><span class="m">{m}</span></div>' for k, m, s, st in scale)
    icons = ''.join(f'<div>{ic(I[k], 28, 1.75)}{k}</div>' for k in ('today', 'explore', 'plans', 'crews', 'pin', 'clock', 'people', 'cash', 'chat', 'heart', 'share', 'bell'))
    html = f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Plansy brand v2</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@400;600;700;800&display=swap" rel="stylesheet">
<style>{CSS}</style></head><body>

<header class="hero"><div class="wrap">
  <div class="top"><img src="{WM_DARK}" alt="Plansy"><span class="meta">Brand v2 · 30 Nov 2026 · Cobalt edition · replaces the Tonightly moon identity</span></div>
  <div class="hero-grid">
    <div><h1>Everyone’s<br><em>in.</em></h1>
      <p>Plansy is where friends turn “we should do something” into a plan everyone said yes to: found, agreed and booked. Lunch, a gig, Friday night, a weekend away.</p>
      <div class="chips"><span>Nairobi first, worldwide</span><span>iOS · Android · Web</span><span>Native, calm, crisp</span></div></div>
    <div class="hero-icon"><img src="{ICON}" alt="Plansy app icon"></div>
  </div>
</div></header>

<section id="s1"><div class="wrap">
  <div class="eyebrow">01 · Logo exploration</div><h2 class="h">Five ideas, one keeper</h2>
  <p class="lede">Each concept is shown as an app icon with a hand-drawn wordmark. None of them leans on the moon: Plansy is for any time of day.</p>
  <div class="cgrid mt">{chosen}{concepts}</div>
</div></section>

<section id="s2"><div class="wrap">
  <div class="eyebrow">02 · The logo</div><h2 class="h">The bubble p</h2>
  <p class="lede">A chat bubble whose tail is the stem of the p. Every plan starts as a conversation; the round counter is the spot everyone lands on. The p carries the colour; the rest of the name is drawn in ink from the same circles and straight strokes.</p>
  <div class="lgrid mt">
    <div class="lt" style="background:#fff"><span class="lbl">On light · plansy-wordmark.svg</span><img src="{WM}" alt=""></div>
    <div class="lt dk"><span class="lbl">On dark grey · plansy-wordmark-dark.svg</span><img src="{WM_DARK}" alt=""></div>
    <div class="lt" style="background:var(--paper)"><span class="lbl">One colour · plansy-wordmark-mono.svg</span><img src="{WM_MONO}" alt=""></div>
    <div class="lt ph" style="background-image:url({ph(223,1000,500)})"><span class="lbl">On photo · plansy-wordmark-mono-white.svg</span><img src="{WM_WHITE}" alt=""></div>
  </div>
  <div class="anat">
    <div class="box"><b>Clear space and sizes</b>
      <div style="margin-top:18px"><span class="cs"><img src="{WM}" alt=""></span></div>
      <div class="kv">Clear space on every side = <b>the diameter of the p’s counter</b> (shaded). Minimum: lockup <b>72 px</b> wide (20 mm print); mark alone <b>16 px</b>.</div></div>
    <div class="box"><b>The mark</b>
      <div class="sizes"><div><img src="{MARK}" height="90" alt=""><br>plansy-mark.svg</div><div><img src="{MARK}" height="32" alt=""><br>32</div><div><img src="{MARK}" height="16" alt=""><br>16</div>
      <div style="background:var(--g950);padding:14px 16px;border-radius:12px;color:var(--g300)"><img src="{MARK_DARK}" height="48" alt=""><br>dark</div></div>
      <div class="kv">Use the mark alone for favicons, avatars and stamps. Never put it in a pin, circle badge or speech bubble: it already is one.</div></div>
  </div>
</div></section>

<section id="s3"><div class="wrap">
  <div class="eyebrow">03 · App icon</div><h2 class="h">Sits beside Apple’s own apps</h2>
  <p class="lede">One white glyph on a cobalt gradient with a soft top light: the way system icons are built. Full-bleed 1024 square, no transparency; the store applies the mask. A dark-appearance version for iOS 18 dark icons.</p>
  <div class="itest mt">
    <div class="box"><div><img src="{ICON}" width="180" height="180" style="border-radius:40px">180</div><div><img src="{ICON}" width="120" height="120" style="border-radius:27px">120</div><div><img src="{ICON}" width="60" height="60" style="border-radius:13.4px">60</div><div><img src="{ICON}" width="29" height="29" style="border-radius:6.5px">29</div></div>
    <div class="box dk"><div><img src="{ICON_DARK}" width="180" height="180" style="border-radius:40px">180 dark</div><div><img src="{ICON}" width="120" height="120" style="border-radius:27px">120</div><div><img src="{ICON}" width="60" height="60" style="border-radius:13.4px">60</div><div><img src="{ICON_DARK}" width="29" height="29" style="border-radius:6.5px">29</div></div>
  </div>
  <div class="homes">
    <div>{ios_home(False)}<div class="home-cap">iOS, light wallpaper</div></div>
    <div>{ios_home(True)}<div class="home-cap">iOS, dark appearance icon</div></div>
    <div>{android_home(False)}<div class="home-cap">Android, adaptive icon (circle mask)</div></div>
  </div>
</div></section>

<section id="s4"><div class="wrap">
  <div class="eyebrow">04 · Colour</div><h2 class="h">One blue that means go</h2>
  <p class="lede">Cobalt is the only loud colour: main buttons, the active tab, links, the logo. A crisp tech blue that leans a little to indigo, so it is ours and not Facebook’s or Telegram’s. Jacaranda, named after Nairobi’s purple bloom, belongs to Tilly and to Maybe votes. Everything else is clean grey, so photos do the talking.</p>
  <div class="pal mt">
    {swatch('Cobalt', '#2457F5', 'Primary. Buttons, active tab, links, the selected state.', '#fff', 'White 5.59')}
    {swatch('Jacaranda', '#9B3CD9', 'Accent. Tilly and Maybe only.', '#fff', 'White 5.20')}
    {swatch('Ink', '#17181C', 'Text, selected chips, night.', '#fff', '17.7 on white')}
    {swatch('Paper', '#F5F6F8', 'Light grouped background; white cells on top.', '#17181C', 'Ink 16.4')}
  </div>
  <div class="ramp" style="margin-top:28px">{ramp}</div>
  <div class="pal small" style="margin-top:28px">
    {swatch('Cobalt 300', '#93B2FF', 'Primary on dark', '#17181C')}
    {swatch('Jacaranda 300', '#D585F5', 'Accent on dark', '#17181C')}
    {swatch('Jacaranda 100', '#F5EAFC', 'Tilly bubble', '#8230BD')}
    {swatch('Cloud', '#ECEDF1', 'Fills, inputs', '#17181C')}
    {swatch('Line', '#E1E3E8', 'Hairlines', '#17181C')}
    {swatch('Ink 2', '#474A51', 'Secondary text', '#fff')}
    {swatch('Muted', '#676A72', 'Captions', '#fff')}
    {swatch('Success', '#1A7F46', 'Confirmed, In', '#fff')}
    {swatch('Warning', '#A85700', 'Closing soon', '#fff')}
    {swatch('Error', '#D42A36', 'Failed (with icon)', '#fff')}
    {swatch('Grey 950', '#17181C', 'Dark background', '#F3F4F6')}
    {swatch('Grey 900', '#202227', 'Dark cells', '#F3F4F6')}
    {swatch('Grey 800', '#2A2C32', 'Dark fills', '#F3F4F6')}
    {swatch('Pass', '#676A72', 'Pass vote: neutral', '#fff')}
  </div>
  <table class="ratio"><tr><th style="width:90px"></th><th>Pair (WCAG 2.1)</th><th>Ratio</th><th>Result</th></tr>{ctab}</table>
</div></section>

<section id="s5"><div class="wrap">
  <div class="eyebrow">05 · Type</div><h2 class="h">Native text, one brand voice</h2>
  <p class="lede">Screens use the phone’s own face (SF Pro on iPhone, Roboto Flex on Android) at Apple’s Dynamic Type sizes, so Plansy reads like it belongs on the device. Figtree, a free geometric face that shares the logo’s round bowls, is the one brand display face: onboarding, It’s on, Stamps and marketing.</p>
  <div class="type-hero mt">
    <div class="tcard"><div class="big" style="font-family:var(--disp);font-weight:800">Aa</div><div class="nm">Figtree · brand display</div><div class="ds">Google Fonts, OFL. 700 and 800, tracking −2 to −4%. Never for body text or small UI.</div></div>
    <div class="tcard"><div class="big" style="font-family:var(--sys);font-weight:600">Aa</div><div class="nm">SF Pro / Roboto Flex · interface</div><div class="ds">System faces, free to use in apps. Regular, Medium, Semibold, Bold. Web uses the visitor’s system face.</div></div>
  </div>
  <div class="scale">{srows}</div>
</div></section>

<section id="s6"><div class="wrap">
  <div class="eyebrow">06 · Shape, space, motion</div><h2 class="h">Quiet structure</h2>
  <div class="tok mt">
    <div class="box"><h3>Radius</h3><div class="rad"><div style="border-radius:6px">6</div><div style="border-radius:10px">10</div><div style="border-radius:12px">12</div><div style="border-radius:16px">16</div><div style="border-radius:24px">24</div><div style="border-radius:99px;width:72px">pill</div></div>
      <p class="kv">12 buttons and lists, 16 cards and photos, 24 sheets. Continuous corners on iOS.</p></div>
    <div class="box"><h3>Space (4-pt grid)</h3><div class="spc">{''.join(f'<span><i style="width:{v*2}px"></i>{v}</span>' for v in (4, 8, 12, 16, 24, 32, 48))}</div>
      <p class="kv">16 screen gutter, 44 minimum tap, 32 between sections.</p></div>
    <div class="box"><h3>Elevation and motion</h3><div class="elev"><div style="box-shadow:0 1px 2px rgba(23,24,28,.06)">sm</div><div style="box-shadow:0 4px 16px -2px rgba(23,24,28,.08)">md</div><div style="box-shadow:0 12px 40px -8px rgba(23,24,28,.14)">lg</div></div>
      <p class="mot" style="margin-top:14px">Native springs: <code>gentle</code> for sheets and navigation, <code>pop</code> for a vote and a Stamp. 200–300 ms. Money and booking screens never bounce. Reduce Motion swaps movement for fades.</p></div>
  </div>
</div></section>

<section id="s7"><div class="wrap">
  <div class="eyebrow">07 · Imagery, Stamps, icons</div><h2 class="h">Real places, real light</h2>
  <p class="lede">Photography leads: real venues and real people, warm Nairobi afternoons and evenings, shot as you would see them on the night. Illustration is an accent for empty states only. (Photos here are placeholders.)</p>
  <div class="photos mt"><div style="background-image:url({ph(395,900,820)})"><span>Evening: warm, busy, candid</span></div><div style="background-image:url({ph(431,600,400)})"><span>Daytime: natural light</span></div><div style="background-image:url({ph(452,600,400)})"><span>Events: the moment</span></div><div style="background-image:url({ph(999,600,400)})"><span>Food in context</span></div><div style="background-image:url({ph(42,600,400)})"><span>The room, the table</span></div></div>
  <div class="rules">
    <div class="box"><h4>Photography</h4><span class="do">Do</span> real places at their best hour, groups mid-moment, hands and tables, warm white balance, one subject per frame, a dark scrim under any text.<br><span class="dont">Don’t</span> stock smiles, empty rooms, cold blue grading, heavy filters, text baked into photos.</div>
    <div class="box"><h4>Illustration (accent only)</h4>Simple flat shapes built from the logo’s circle and stem, ink line plus one Cobalt or Jacaranda fill. Used for empty states and onboarding, never on venue cards. No 3D, no stock packs, no mascots beyond Tilly’s initial.</div>
  </div>
  <div class="badges">
    <div class="box"><h3>Stamps</h3><p>One shape only: a round stamp with a dotted inner ring. Three finishes: Cobalt for firsts, Ink for milestones, outline for city stamps.</p>
      <div class="stamps">{stamp('FIRST', 'Take', 'blue')}{stamp('10 PLANS', 'Crew<br>captain', 'ink')}{stamp('CITY', 'Nairobi', 'line')}</div></div>
    <div class="box"><h3>Tags</h3><p>One small tinted label for status. Sentence case, no icons, never more than one per card.</p>
      <div class="tags"><span class="tag in">Booked</span><span class="tag warn">Closes 6pm</span><span class="tag em">New</span><span class="tag jac">Tilly’s pick</span><span class="tag neu">Free entry</span></div></div>
    <div class="box"><h3>Icons</h3><p>SF Symbols on iOS, Material Symbols Rounded on Android; Phosphor Regular on web. Custom ones drawn to the same 24 grid, 1.75 stroke.</p>
      <div class="icons">{icons}</div></div>
  </div>
</div></section>

<section id="s8"><div class="wrap">
  <div class="eyebrow">08 · In the app</div><h2 class="h">Calm, native, unmistakably Plansy</h2>
  <p class="lede">Large titles, system lists, sheets and the native tab bar. One Cobalt action per screen. Photos and friends carry the colour.</p>
  <div class="phones mt">
    <div>{screen_home()}<div class="pcap"><b>Today</b>The hub: ask Tilly, your next plan, what’s on now</div></div>
    <div>{screen_huddle()}<div class="pcap"><b>Huddle</b>Everyone votes In, Maybe or Pass</div></div>
    <div>{screen_booked()}<div class="pcap"><b>It’s on</b>Tilly booked it; everything you need, nothing else</div></div>
  </div>
  <div class="phones" style="margin-top:56px">
    <div>{screen_home('dark')}<div class="pcap"><b>Today, dark</b>Dark grey, never black; Cobalt 300 for actions</div></div>
    <div>{screen_huddle('dark')}<div class="pcap"><b>Huddle, dark</b>Same layout; lighter surfaces instead of shadows</div></div>
  </div>
</div></section>

<footer><div class="wrap">Plansy brand v2 · 30 Nov 2026 · brand/v2/ (tokens.json, BRAND-V2.md, logo/LOGO.md). Logo and icons drawn by hand in SVG; Figtree is OFL; sample photos are Unsplash-licensed placeholders via picsum.photos; venue names and people are made up.</div></footer>
</body></html>'''
    with open(os.path.join(HERE, 'brand-sheet.html'), 'w') as f:
        f.write(html)
    print('ok', len(html))

if __name__ == '__main__':
    build()
