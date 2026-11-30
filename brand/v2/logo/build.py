"""Builds every Plansy v2 logo SVG in this folder. Run: python3 brand/v2/logo/build.py
All shapes are drawn here by hand (no fonts): letters on a 60-unit x-height, baseline 100."""
import math, os
HERE = os.path.dirname(os.path.abspath(__file__))
INK, PAPER = '#17181C', '#F3F4F6'
# Cobalt (30 Nov 2026: the primary moved from Ember orange to a tech blue)
BLUE, BLUE_HI, BLUE_LO, BLUE_DARKMODE = '#3D6BFF', '#4F7DFF', '#1E4FE6', '#6690FF'
NIGHT_A, NIGHT_B = '#2A2C32', '#17181C'
# Ember-era colours, kept only so the four unchosen concept records render as they were reviewed
EMBER, EMBER_HI, EMBER_LO = '#F0532B', '#FF7247', '#DE3F19'
JAC = '#6B4FD8'

# ---------- the mark: the bubble p (a chat bubble whose tail is the stem of a p) ----------
def glyph_path(hole=13.0):
    """In a 100 box. Disc centre (58,42) r32; tail leaves the disc at 117 deg and points down-left.
    Counter: a round hole (the spot) of radius `hole`."""
    return ('M26,42 A32,32 0 1 1 44.6,71.1 L35.4,94.2 Q32,101.2 28,97.8 Q26,95.8 26,91 Z '
            f'M58,{42-hole} A{hole},{hole} 0 1 0 58.01,{42-hole} Z')
GLYPH_BOX = (26, 10, 64, 90)  # x, y, w, h

# ---------- the letters l a n s y (stroked, butt ends) ----------
def letters(w=14, color=INK, g=8, x0=0.0, asc=14):
    r = (60 - w) / 2; h = w / 2; parts = []; x = x0
    S = lambda d: parts.append(f'<path d="{d}"/>')
    S(f'M{x+h:.2f},{asc} V100'); x += w + g                                                    # l
    parts.append(f'<circle cx="{x+h+r:.2f}" cy="70" r="{r}"/>'); S(f'M{x+60-h:.2f},40 V100'); x += 60 + g  # a
    S(f'M{x+h:.2f},40 V100'); S(f'M{x+h:.2f},100 V70 A{r},{r} 0 0 1 {x+h+2*r:.2f},70 V100'); x += 60 + g  # n
    ws = w * 0.92; hs = ws / 2; ry = (60 - ws) / 4; rx = 16.5; cx = x + rx + hs; uy = 40 + hs + ry; ly = 100 - hs - ry
    a, b = math.radians(-22), math.radians(158)
    parts.append(f'<path stroke-width="{ws:.2f}" d="M{cx+rx*math.cos(a):.2f},{uy+ry*math.sin(a):.2f} '
                 f'A{rx},{ry:.2f} 0 1 0 {cx:.2f},{uy+ry:.2f} A{rx},{ry:.2f} 0 1 1 {cx+rx*math.cos(b):.2f},{ly+ry*math.sin(b):.2f}"/>')
    x += 2 * rx + ws + g                                                                         # s
    yr = 15
    S(f'M{x+h:.2f},40 V70 A{r},{r} 0 0 0 {x+h+2*r:.2f},70')
    S(f'M{x+h+2*r:.2f},40 V{128-h-yr} A{yr},{yr} 0 0 1 {x+h+2*r-yr:.2f},{128-h} H{x+9:.2f}')   # y
    x += 60
    return f'<g fill="none" stroke="{color}" stroke-width="{w}">' + ''.join(parts) + '</g>', x

def plain_p(w=14, color=INK):
    r = (60 - w) / 2; h = w / 2
    return (f'<g fill="none" stroke="{color}" stroke-width="{w}"><circle cx="{h+r}" cy="70" r="{r}"/>'
            f'<path d="M{h},40 V128"/></g>'), 60

def logotype(pc=BLUE, lc=INK):
    s = 30 / 32
    p = (f'<path fill="{pc}" fill-rule="evenodd" transform="translate({-26*s:.3f},{70-42*s:.3f}) scale({s})" '
         f'd="{glyph_path(15)}"/>')
    l, x = letters(color=lc, x0=64 * s + 9)
    return p + l, x

def svg(w, h, body, title, vb=None):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb or f"0 0 {w} {h}"}" width="{w}" height="{h}" '
            f'role="img" aria-label="{title}"><title>{title}</title>{body}</svg>\n')

def grad(id_, a, b):
    return (f'<linearGradient id="{id_}" x1="0" y1="0" x2="1" y2="1">'
            f'<stop offset="0" stop-color="{a}"/><stop offset="1" stop-color="{b}"/></linearGradient>')

def write(name, text):
    with open(os.path.join(HERE, name), 'w') as f: f.write(text)

# ---------- final files ----------
def finals():
    pad = 12
    for name, pc, lc, title in [
        ('plansy-wordmark.svg', BLUE, INK, 'Plansy'),
        ('plansy-wordmark-dark.svg', BLUE_DARKMODE, PAPER, 'Plansy (on dark)'),
        ('plansy-wordmark-mono.svg', INK, INK, 'Plansy (one colour)'),
        ('plansy-wordmark-mono-white.svg', '#FFFFFF', '#FFFFFF', 'Plansy (one colour, white)')]:
        g, x = logotype(pc, lc)
        W, H = x + 2 * pad, 128 - 14 + 2 * pad
        write(name, svg(round(W * 2), round(H * 2), g, title, vb=f'{-pad} {14-pad} {W:.1f} {H}'))
    # mark
    gx, gy, gw, gh = GLYPH_BOX
    for name, c, title in [('plansy-mark.svg', BLUE, 'Plansy mark'),
                           ('plansy-mark-dark.svg', BLUE_DARKMODE, 'Plansy mark (on dark)'),
                           ('plansy-mark-mono.svg', INK, 'Plansy mark (one colour)'),
                           ('plansy-mark-mono-white.svg', '#FFFFFF', 'Plansy mark (white)')]:
        write(name, svg(gw * 4, gh * 4, f'<path fill="{c}" fill-rule="evenodd" d="{glyph_path()}"/>', title,
                        vb=f'{gx} {gy} {gw} {gh}'))
    # icons, 1024 full-bleed; glyph 540 tall, optically centred (disc a touch above centre)
    def icon(bg_a, bg_b, fg, rounded=False, title='Plansy app icon'):
        sc = 5.9; cx = 512 - (gx + gw / 2) * sc; cy = 512 - (gy + gh / 2) * sc + 6
        rx = ' rx="229"' if rounded else ''
        body = (f'<defs>{grad("bg", bg_a, bg_b)}'
                f'<radialGradient id="sheen" cx=".3" cy=".15" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".16"/>'
                f'<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>'
                f'<rect width="1024" height="1024"{rx} fill="url(#bg)"/><rect width="1024" height="1024"{rx} fill="url(#sheen)"/>'
                f'<path fill="{fg}" fill-rule="evenodd" transform="translate({cx:.1f},{cy:.1f}) scale({sc})" d="{glyph_path()}"/>')
        return svg(1024, 1024, body, title)
    write('plansy-icon.svg', icon(BLUE_HI, BLUE_LO, '#FFFFFF'))
    write('plansy-icon-rounded.svg', icon(BLUE_HI, BLUE_LO, '#FFFFFF', True, 'Plansy app icon (rounded preview)'))
    write('plansy-icon-dark.svg', icon(NIGHT_A, NIGHT_B, BLUE_DARKMODE, False, 'Plansy app icon (iOS dark appearance)'))

# ---------- concepts ----------
def concepts():
    def card(k, title, note, bg, glyph, word, border=False):
        body = (f'<defs>{grad("cg"+k, *bg)}</defs><rect width="1200" height="440" fill="#FFFFFF"/>'
                f'<g transform="translate(60,80)"><rect width="280" height="280" rx="62.6" fill="url(#cg{k})"/>'
                + ('<rect x="1" y="1" width="278" height="278" rx="62" fill="none" stroke="#E3E1DD" stroke-width="2"/>' if border else '')
                + f'<g transform="translate(30,30) scale(2.2)">{glyph}</g></g>'
                f'<g transform="translate(420,128) scale(1.75)">{word}</g>')
        return svg(1200, 440, body, f'Plansy concept {k}: {title}')
    def word_plain(color='#1C1B1E'):  # Ember-era ink, so the unchosen records stay as reviewed
        p, pw = plain_p(color=color); l, _ = letters(color=color, x0=pw + 8); return p + l
    W = '#FFFFFF'
    A = (f'<g fill="none" stroke="{W}" stroke-width="19"><circle cx="54" cy="44" r="21.5"/>'
         f'<path d="M32.5,44 V93" stroke-linecap="round"/></g><circle cx="54" cy="44" r="7" fill="{W}"/>')
    write('concept-1-spot-p.svg', card('1', 'Spot p', 'Spot p: the p whose counter holds a dot, the place everyone meets.',
                                       (EMBER_HI, EMBER_LO), A, word_plain()))
    B = ''.join(f'<circle cx="{x}" cy="{y}" r="22" fill="#fff" fill-opacity=".42"/>' for x, y in ((50, 33), (35, 59), (65, 59))) \
        + '<circle cx="50" cy="50.5" r="5" fill="#fff"/>'
    write('concept-2-huddle.svg', card('2', 'Huddle', 'Huddle: three friends overlap; the bright middle is what everyone said yes to.',
                                       ('#8A72F0', '#5A40C4'), B, word_plain()))
    C = f'<path fill="#fff" fill-rule="evenodd" d="{glyph_path()}"/>'
    lg, _ = logotype()
    write('concept-3-bubble-p.svg', card('3', 'Bubble p', 'Bubble p (chosen): a chat bubble whose tail is the stem of the p.',
                                         (BLUE_HI, BLUE_LO), C, lg))
    D = (f'<path fill="{EMBER}" d="M18,28 a6,6 0 0 1 6,-6 h52 a6,6 0 0 1 6,6 v13 a9,9 0 0 0 0,18 v13 a6,6 0 0 1 -6,6 h-52 a6,6 0 0 1 -6,-6 v-13 a9,9 0 0 0 0,-18 Z"/>'
         f'<path d="M62,29 V71" stroke="#1C1B1E" stroke-width="3" stroke-dasharray="4 4" stroke-linecap="round"/>'
         f'<path d="M33,50 l7,7 l13,-14" fill="none" stroke="#1C1B1E" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>')
    write('concept-4-ticket.svg', card('4', 'Ticket', 'Ticket: an admit-one stub with a tick; the plan is confirmed.',
                                       ('#2E2D31', '#1C1B1E'), D, word_plain()))
    E = ('<clipPath id="cE"><circle cx="54" cy="44" r="30"/></clipPath>'
         f'<g clip-path="url(#cE)"><rect width="100" height="100" fill="{EMBER}"/><path d="M100,0 L100,100 L10,100 Z" fill="{JAC}"/></g>'
         f'<path d="M30,50 V92" stroke="{EMBER}" stroke-width="18" stroke-linecap="round"/>')
    write('concept-5-day-and-night.svg', card('5', 'Day and night', 'Day and night: a p whose bowl is half sun, half evening; any time.',
                                              ('#FFFFFF', '#F1EFEC'), E, word_plain(), border=True))

if __name__ == '__main__':
    finals(); concepts(); print('ok')
