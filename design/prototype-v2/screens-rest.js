/* Plansy prototype v2, G2 rest: onboarding in three screens, a first-run home, Ask, Tilly, Take,
   Seen, profile and settings, each with its empty, loading and error states. iOS 26 frames.
   Drawn from the kit (KIT.md). All people, venues and events are made up.
   Motion and haptics follow MOTION-AND-PLAY.md; the notes sit above each screen. */

/* G2 one-offs. Prefixed g2-, tokens only, never a kit class (KIT.md rule 2). Shared by the rest, Android and web files. */
document.head.insertAdjacentHTML('beforeend', `<style id="g2-css">
.g2-top{align-items:flex-start}
.g2-pf::before{content:none}
.g2-pf{width:auto}
.g2-pf:not(.focus):not(.err){box-shadow:none}
.g2-abs{position:absolute;left:0;right:0;z-index:5}
.g2-top-logo{top:64px;display:flex;justify-content:center}
.g2-welcome-sheet{bottom:0;top:488px;z-index:4;background:var(--surface);border-radius:var(--radius-xl) var(--radius-xl) 0 0;padding:var(--space-8) var(--space-6) 0}
.g2-legal{font:var(--t-caption);letter-spacing:var(--ls-caption);color:var(--text-muted);text-align:center;margin-top:var(--space-3)}
.g2-under-nav{height:68px}
.g2-sub2{opacity:.86}
.g2-ask-nav{gap:var(--space-2)}
.g2-ask-nav .search{flex:1}
.g2-chat-head{position:absolute;left:0;right:0;display:flex;flex-direction:column;align-items:center;gap:var(--space-1);pointer-events:none}
.g2-chat{padding:136px var(--space-4) 168px}
.g2-chat>*{flex:none}
.g2-chat-card{align-self:flex-start;width:80%;border-radius:var(--radius-bubble);overflow:hidden;background:var(--fill)}
.g2-chat-card .g2-cc-b{padding:var(--space-2) var(--space-4) var(--space-3)}
.g2-fail{align-self:flex-end;display:flex;align-items:center;gap:var(--space-1);font:var(--t-caption);letter-spacing:var(--ls-caption);color:var(--error-text)}
.g2-stars{display:inline-flex;align-items:center}
.g2-stars .hit{display:inline-grid;place-items:center}
.g2-stars.lg .hit{min-width:44px;min-height:44px}
.g2-stars.md .hit{min-height:44px}
.g2-stars.lg{font-size:40px}.g2-stars.md{font-size:22px}
.g2-center{display:flex;justify-content:center}
.g2-react{display:flex;gap:var(--space-2);flex-wrap:nowrap}
.g2-react .chip.react.on b{color:var(--primary-text)}
.g2-wrapchips{flex-wrap:wrap;overflow:visible}
.g2-flush .shelf-h,.g2-flush .sec-h,.g2-flush .grp-h,.g2-flush .ptabs,.g2-flush .g2-wrapchips{padding-left:0;padding-right:0}
.g2-flush .rsrc{margin:0}
.g2-flush .rsrc .s{white-space:normal;overflow:visible;text-overflow:clip}
.g2-card-h{padding:var(--space-4) var(--space-4) var(--space-2)}
.g2-foot{display:flex;align-items:center;gap:var(--space-6);flex-wrap:wrap;padding:var(--space-5) 0 var(--space-8);margin-top:var(--space-10);box-shadow:inset 0 .5px 0 var(--hair)}
.g2-done-disc.off{background:var(--fill);color:var(--text-2)}
.g2-m3-dotpill{position:absolute;left:50%;bottom:var(--space-3);transform:translateX(-50%);padding:var(--space-1-5,6px) var(--space-3);border-radius:var(--radius-full,999px);background:var(--photo-chip);display:flex}
.g2-m3-barbg{position:absolute;left:0;right:0;top:-40px;bottom:0;background:var(--bg);box-shadow:0 .5px 0 var(--hair);opacity:0;z-index:-1;transition:opacity var(--dur-fast)}
.g2-m3-ttl{opacity:0;transition:opacity var(--dur-fast)}
.scrolled .g2-m3-barbg,.scrolled .g2-m3-ttl{opacity:1}
.scrolled .g2-m3-ib.on-photo{background:none;color:var(--text)}
.scrolled .g2-sb-ph{color:var(--text)}

.g2-stamps{gap:var(--space-4)}
.g2-stamp{display:flex;flex-direction:column;align-items:center;gap:var(--space-1);flex:none;width:68px;text-align:center}
.g2-stamp .cp-em{max-width:68px}
.g2-card-ph{border-radius:var(--radius-xl) var(--radius-xl) 0 0}
.g2-first{border-radius:var(--radius-xl);overflow:hidden;background:var(--card)}
.g2-first .g2-fb{padding:var(--space-5) var(--space-5) var(--space-5)}
.g2-skel-hero{display:block;height:300px;border-radius:var(--radius-xl)}
.g2-skel-line{display:block}
.g2-wa{color:var(--success-text)}
.g2-hero-copy{max-width:520px}
.g2-sticky-r{position:sticky;top:24px}
.g2-letter{display:inline-grid;place-items:center;width:28px;height:28px;border-radius:50%;background:var(--fill);font:var(--t-footnote-em);letter-spacing:var(--ls-footnote-em);flex:none}
.g2-opt{display:flex;align-items:center;gap:var(--space-4)}
.g2-done-disc{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;background:var(--success-soft);color:var(--success-text);font-size:32px}
.g2-grid{display:grid;gap:var(--space-5)}
.g2-cols-4{grid-template-columns:repeat(4,1fr)}
.g2-cols-2{grid-template-columns:1fr 1fr}
.g2-home-grid{display:grid;grid-template-columns:1.65fr 1fr;gap:var(--space-6);align-items:stretch}
.g2-place-grid{display:grid;grid-template-columns:1fr 380px;gap:48px}
.g2-gallery{display:grid;grid-template-columns:2fr 1fr 1fr;grid-template-rows:150px 150px;gap:var(--space-2);border-radius:var(--radius-xl);overflow:hidden}
.g2-gallery .pho{height:100%}
.g2-span2{grid-row:span 2}
.g2-fill{display:flex;flex-direction:column}
.g2-fill>.grp{flex:1;margin:0}
.g2-m3-chip{display:inline-flex;align-items:center;gap:var(--space-2);height:32px;padding:0 var(--space-3);border-radius:var(--radius-tile-sm);box-shadow:inset 0 0 0 1px var(--line);font:var(--t-footnote-em);letter-spacing:var(--ls-footnote-em);color:var(--text-2);white-space:nowrap}
.g2-m3-chip .ms{font-size:18px}
.g2-m3-chip.tilly{background:var(--accent-soft);color:var(--accent-text);box-shadow:none}
.g2-m3-chip.ok{color:var(--success-text)}
.g2-m3-chip.on-photo{background:var(--photo-chip);color:var(--on-photo);box-shadow:none}
.g2-m3-acts{display:flex;justify-content:space-around;padding:var(--space-4) var(--space-4) 0}
.g2-m3-act{display:flex;flex-direction:column;align-items:center;gap:var(--space-2);width:88px;font:var(--t-footnote-em);letter-spacing:var(--ls-footnote-em)}
.g2-m3-act .c{width:56px;height:40px;border-radius:var(--radius-pill);display:grid;place-items:center;background:var(--primary-soft);color:var(--primary-text)}
.g2-m3-row{display:flex;align-items:center;gap:var(--space-4);padding:var(--space-3) var(--space-4);min-height:72px}
.g2-m3-row .ms{color:var(--text-2)}
.g2-m3-head{padding:var(--space-5) var(--space-4) var(--space-1);font:var(--t-footnote-em);letter-spacing:var(--ls-footnote-em);color:var(--primary-text)}
.g2-m3-dock{position:absolute;left:0;right:0;bottom:0;padding:var(--space-3) var(--space-4) 28px;background:var(--bg);box-shadow:0 -1px 0 var(--hair);z-index:60;display:flex;gap:var(--space-2)}
.g2-m3-dock .m3-btn{flex:1}
.g2-m3-loc{display:flex;align-items:center;gap:var(--space-1);padding:var(--space-0-5) var(--space-4) 0}
.g2-m3-poster-top{position:absolute;top:104px;left:16px;right:16px;z-index:2;color:var(--on-photo)}
.g2-m3-search-photo{background:var(--photo-chip);color:var(--on-photo)}
.plain .g2-mweb-top{background:var(--surface)}
.g2-mweb-top{position:absolute;top:0;left:0;right:0;height:106px;display:flex;align-items:center;gap:var(--space-3);padding:54px var(--space-4) 0;z-index:60;background:var(--bg);box-sizing:border-box}
.g2-m3-av{width:32px;height:32px;border-radius:50%;object-fit:cover;display:block}
.g2-m3-av.sm{width:24px;height:24px}
</style>`);

/* number keypad (device chrome). go: where a key tap leads in the prototype */
const keypad = (go = '') => `<div class="kbd num"${go ? ` data-go="${go}"` : ''}>${[['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['', '0', 'del']].map(r => `<div class="kr">${r.map(k => k === 'del' ? `<span class="k">${I('backspace')}</span>` : k ? `<span class="k">${k}</span>` : '<span class="k" style="visibility:hidden"></span>').join('')}</div>`).join('')}</div>`;
/* Take input with half steps (1 to 5 in 0.5). Kit starInput() draws whole stars only: KIT REQUEST in the hand-over.
   Same classes as the kit input (.pstars.input), each star wrapped in a 44pt hit area. */
const takeStars = (n, size = 'lg') => `<span class="pstars input g2-stars ${size}">${[1, 2, 3, 4, 5].map(i => `<span class="hit">${i <= n ? IF('star') : i - .5 <= n ? IF('star-half') : `<span class="off">${IF('star')}</span>`}</span>`).join('')}</span>`;
/* kit phoneField() uses the class 'phone', which is also the device frame class (side button bar). Neutralised with g2-pf: KIT REQUEST */
const phoneIn = o => phoneField(o).replace('class="field phone', 'class="g2-pf field phone');
const thumb = (k, s = 44) => ph(k, { w: s, h: s, cls: 'thumb r-md', style: `width:${s}px;height:${s}px` });
const wrapChips = items => `<div class="chips g2-wrapchips">${items.join('')}</div>`;
const underNav = () => '<div class="sb-space"></div><div class="g2-under-nav"></div>';

/* ---------- onboarding: welcome, phone, code ----------
   motion: the photo eases in 450ms (enter); the sheet rises 300ms. No haptics until a real action. */
screen('welcome', { group: 'rest', name: 'Welcome (onboarding 1 of 3)', cls: 'plain', audit: [11, 23] }, () => `
${ph('crew2', { w: 393, h: 560, cls: '', style: 'position:absolute;inset:0 0 auto 0;height:520px', top: true, scrim: true, pos: 'center 30%' })}
${sbar(true)}
<div class="g2-abs g2-top-logo">${wordmark(30, 'mono-white')}</div>
<div class="g2-abs g2-welcome-sheet">
  <div class="dsp">Everyone's in.</div>
  <div class="bd t-2 mt-2">Pitch a spot, vote with your crew, and Tilly books the table.</div>
  <div class="stack-2 mt-6">${btn('Continue with phone number', { go: 'phone' })}${btn('Continue with Apple', { kind: 'tinted', icon: 'apple-logo', go: 'tonight-new' })}${btn('Just look around first', { kind: 'plain', go: 'tonight-new' })}</div>
  <div class="g2-legal">By continuing you agree to the Terms and Privacy Notice.</div>
</div>${hbar()}`);

/* phone: 8 of 9 digits typed, so Send code is disabled until the last digit. Any key leads on in the prototype. */
screen('phone', { group: 'rest', name: 'Phone number (onboarding 2 of 3)', cls: 'plain', audit: [11] }, () => `
${sbar()}${nav({ back: 'welcome', collapses: false })}
<div class="main no-tabs">
  ${underNav()}
  <div class="pad"><div class="t1">Your number</div><div class="sb t-2 mt-1">We'll text you a 6-digit code. Friends can find you by it only if you let them.</div>
  <div class="mt-6">${phoneIn({ label: 'Mobile number', value: '712 345 67', focus: true, helper: 'Kenyan numbers have 9 digits after +254.' })}</div>
  <div class="mt-5">${btn('Send code', { disabled: true })}</div>
  <div class="g2-center mt-2">${btn('More ways to sign in', { kind: 'plain', full: false, go: 'welcome' })}</div></div>
</div>${keypad('code')}${hbar()}`);

screen('phone-error', { group: 'rest', name: 'Phone number: error (number not valid)', cls: 'plain' }, () => `
${sbar()}${nav({ back: 'welcome', collapses: false })}
<div class="main no-tabs">
  ${underNav()}
  <div class="pad"><div class="t1">Your number</div><div class="sb t-2 mt-1">We'll text you a 6-digit code. Friends can find you by it only if you let them.</div>
  <div class="mt-6">${phoneIn({ label: 'Mobile number', value: '212 345 678', error: "That's a landline. Use a mobile number that can get texts." })}</div>
  <div class="mt-5">${btn('Send code', { disabled: true })}</div>
  <div class="g2-center mt-2">${btn('More ways to sign in', { kind: 'plain', full: false, go: 'welcome' })}</div></div>
</div>${keypad('phone')}${hbar()}`);

/* code: the 6th digit opens the app (success haptic). Resend stays a disabled plain button until 0:00. */
screen('code', { group: 'rest', name: 'Code (onboarding 3 of 3, then straight to home)', cls: 'plain', audit: [11] }, () => `
${sbar()}${nav({ back: 'phone', collapses: false })}
<div class="main no-tabs">
  ${underNav()}
  <div class="pad"><div class="t1">Enter the code</div><div class="sb t-2 mt-1">Sent to +254 712 345 678. <span class="pt semi" data-go="phone">Change</span></div>
  <div class="mt-8">${otp('4821', 4)}</div>
  <div class="g2-center mt-5">${btn('Resend code in 0:24', { kind: 'plain', full: false, disabled: true })}</div></div>
</div>${keypad('tonight-new')}${hbar()}`);

screen('code-error', { group: 'rest', name: 'Code: error (wrong code, resend ready)', cls: 'plain' }, () => `
${sbar()}${nav({ back: 'phone', collapses: false })}
<div class="main no-tabs">
  ${underNav()}
  <div class="pad"><div class="t1">Enter the code</div><div class="sb t-2 mt-1">Sent to +254 712 345 678. <span class="pt semi" data-go="phone">Change</span></div>
  <div class="mt-8">${otp('', 0)}</div>
  <div class="mt-5">${callout({ icon: 'warning-circle', tone: 'er', title: "That code didn't match", body: 'Check the latest text from Plansy. 2 tries left, then wait 10 minutes.' })}</div>
  <div class="g2-center mt-3">${btn('Resend code', { kind: 'plain', full: false, icon: 'arrow-clockwise', go: 'code' })}</div></div>
</div>${keypad('code')}${hbar()}`);

/* ---------- first-run home: no plan yet; diet asked in context, dismissible ---------- */
const firstShelf = () => `${shelfHead('Tonight near you', 'See all', 'explore')}
  <div class="hs">${[
    { p: 'sundowner', name: 'Afro House Sundowner', meta: 'Lantern House · 6pm till late', tagHtml: tag('Live', 'live'), sub: '<div class="fn t-2">KSh 1,500 · 18+</div>' },
    { p: 'jazz', name: 'Jazz on the Terrace', meta: 'Mercato Verde · 7:30pm', sub: '<div class="fn t-2">Free entry</div>' },
    { p: 'kanzi', name: 'Kanzi Rooftop', meta: 'Cocktails · Kilimani', sub: `<div class="fn t-2">${srcRating('4.7', 'Plansy')}</div>` },
    { p: 'kiko', name: "Kiko's Kitchen", meta: 'Street food · walk in', sub: `<div class="fn t-2">${srcRating('4.5', 'Google')}</div>` },
  ].map(c => pcard({ ...c, w: 164 })).join('')}</div>`;
const dietRow = () => kitCard(`${tillyLine('<b>Anything you never eat?</b> Tilly skips places that serve it. Only you see it.')}<div class="row mt-3">${btn('Add', { kind: 'tinted', size: 'sm', full: false, go: 'diet' })}${btn('Not now', { kind: 'plain', size: 'sm', full: false })}</div>`);
/* motion: "Start a plan" opens the new-plan sheet with the gentle spring; pull to refresh ticks light at the threshold. */
screen('tonight-new', { group: 'rest', name: 'Today, first run (no plan yet)', audit: [1, 11] }, () => `
${sbar()}${nav({ title: homeTitle(), right: meBtn() })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle(homeTitle(), `<div class="subt">${I('navigation-arrow')}<b>Westlands</b>${I('caret-down')}</div>`)}
  <div class="pad mt-3">${searchField({ placeholder: 'Ask Plansy', mic: true, go: 'ask' })}</div>
  <div class="pad mt-5"><div class="g2-first">
    ${ph('cheers', { w: 361, h: 200, cls: '', style: 'height:180px', pos: 'center 40%' })}
    <div class="g2-fb"><div class="t2">Nothing planned. Yet.</div><div class="sb t-2 mt-1">Pick a time, share one link, and your crew taps in. No app needed for them.</div>
    <div class="mt-4">${btn('Start a plan', { go: 'new-plan', icon: 'plus' })}</div></div>
  </div></div>
  <div class="pad mt-4">${dietRow()}</div>
  ${firstShelf()}
  <div class="sec">${secHead('Good for groups', { see: 'See all', go: 'collection' })}<div class="pad coll mt-3">${[['lantern2', 'Rooftops', 24], ['salsa', 'Dance nights', 12]].map(([p, t, n]) => `<div data-go="collection">${ph(p, { w: 174, h: 120, cls: 'r-lg', scrim: 'full', style: 'height:110px', inner: `<div class="ov"><div class="hl">${t}</div><div class="fn g2-sub2">${n} places</div></div>` })}</div>`).join('')}</div></div>
</div>${tabbar('home').replace('<span class="tdot"></span>', '')}${hbar()}`);

/* loading: skeleton after 300ms, content rises with a 40ms stagger (motion 9). No haptics. */
screen('tonight-new-loading', { group: 'rest', name: 'Today, first run: loading', audit: [11] }, () => `
${sbar()}${nav({ title: homeTitle(), right: meBtn() })}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle(homeTitle(), `<div class="subt">${I('navigation-arrow')}<b>Westlands</b>${I('caret-down')}</div>`)}
  <div class="pad mt-3">${searchField({ placeholder: 'Ask Plansy', mic: true, go: 'ask' })}</div>
  <div class="pad mt-5"><span class="skel ph g2-skel-hero"></span></div>
  <div class="mt-4">${skeleton('row', { n: 1 })}</div>
  ${shelfHead('Tonight near you', '')}
  ${skeleton('shelf', { n: 3, w: 164 })}
</div>${tabbar('home').replace('<span class="tdot"></span>', '')}${hbar()}`);

/* ---------- Ask results (docs/product/17: Verified / Found / Unconfirmed, still searching, follow-ups) ---------- */
const askNav = (value = 'Rooftop for 6 on Friday, halal, under 2k') => `<div class="sbar-bg"></div><div class="nav g2-ask-nav">${gb('caret-left', 'tonight-new')}${searchField({ value, clear: true })}</div>`;
const askRow = (img, n, m, lab, r, fr) => li({ lead: img ? thumb(img, 56) : ph(null, { cls: 'thumb r-md', style: 'width:56px;height:56px' }), cls: 'g2-top', go: 'place', title: `<span class="semi">${n}</span>`, sub: `${vLabel(lab)} · ${m}<br>${r}${freshLine(fr)}` });
/* motion: results rise in order as they arrive (enter, 40ms stagger); the spinner row is the only moving part. */
screen('ask', { group: 'rest', name: 'Ask results (Tilly answers)', audit: [5, 9] }, () => `
${sbar()}${askNav()}
<div class="main no-tabs">
  ${underNav()}
  <div class="pad">${tillyLine('<b>My pick is Lantern House:</b> halal grill, about KSh 1,800 a head, and room for 6 on Friday.')}
  <div class="fn mu mt-2"><span class="pt semi">How I searched</span> · 4 found · 2 left out</div></div>
  <div class="pad mt-4" data-go="place">
    ${ph('lantern', { w: 361, h: 200, cls: 'r-lg', style: 'height:188px', inner: `<div class="tl">${tag('Fits all 6', { glass: true, icon: 'users-three' })}</div>` })}
    <div class="row between mt-3"><span class="t3">Lantern House ${seal()}</span><span class="fn mu tnum">9 min</span></div>
    <div class="fn t-2 mt-1">${statusText('Open Fri till midnight', { tone: 'ok' })} · Rooftop grill · KSh 1,800</div>
    <div class="fn t-2 mt-1">${srcRating('4.6', 'Plansy', '58')} · ${srcRating('4.5', 'Google', '1.2k')}</div>
    <div class="mt-1">${freshLine('Hours and halal confirmed by the venue', '2h ago', { icon: 'seal-check' })}</div>
  </div>
  <div class="pad row mt-3">${btn('Plan this', { kind: 'tinted', size: 'sm', full: false, icon: 'users-three', go: 'new-plan' })}${btn('Book', { kind: 'tinted', size: 'sm', full: false, icon: 'calendar-check', go: 'booking' })}<span class="grow"></span>${btn('', { kind: 'tinted', size: 'sm', full: false, icon: 'bookmark-simple' })}${btn('', { kind: 'tinted', size: 'sm', full: false, icon: 'navigation-arrow' })}</div>
  <div class="sec">${grp([
    askRow('skyline', 'Skyline Terrace', 'Grill · Westlands · KSh 1,600', 'verified', `${srcRating('4.3', 'Google', '640')} · room for 8`, 'From the venue · checked yesterday'),
    askRow('kanzi', 'Kanzi Rooftop', 'Cocktails · KSh 2,000', 'found', `${srcRating('4.7', 'Plansy', '41')} · Friday hours not confirmed`, 'Instagram post · Tue 2 Dec'),
    askRow(null, 'The Sky Deck', 'Upper Hill · about KSh 1,500', 'unconfirmed', 'New. Check before you go.', 'A blog post · 3 weeks ago'),
    li({ lead: `<span class="g2-center" style="width:56px">${spinner(20)}</span>`, title: 'Still searching ticket sites and venue pages', sub: 'A few more seconds' }),
  ], { cls: 'thumb-rows', head: 'Also fits', foot: "Left out 2 places that don't serve halal. Found and Unconfirmed come from outside sources: check the link before you go." })}</div>
  ${secHead('Ask more', { level: 'group' })}
  <div class="mt-2">${chips(['Cheaper', 'Closer to Kilimani', 'With live music', 'Saturday instead'].map(t => chip(t, { go: 'ask-loading' })))}</div>
  <div class="g2-center mt-4">${btn('Wrong or missing? Tell us', { kind: 'plain', full: false, icon: 'flag', go: 'report' })}</div>
</div>${hbar()}`);

screen('ask-loading', { group: 'rest', name: 'Ask: loading (Tilly is looking)', audit: [5] }, () => `
${sbar()}${askNav('Cheaper rooftop for 6 on Friday, halal')}
<div class="main no-tabs">
  ${underNav()}
  <div class="pad">${tillyLine(`Checking 214 places in Westlands and Kilimani for halal, room for 6 and under KSh 1,500.`)}</div>
  <div class="pad mt-4"><span class="skel ph g2-skel-hero" style="height:188px"></span><div class="mt-3">${skeleton('text')}</div></div>
  <div class="sec">${secHead('Also fits', { level: 'group' })}${skeleton('row', { n: 3 })}</div>
</div>${hbar()}`);

screen('ask-empty', { group: 'rest', name: 'Ask: no match (suggests what to loosen)', audit: [5] }, () => `
${sbar()}${askNav('Halal rooftop for 12, Fri, under 800')}
<div class="main no-tabs">
  ${underNav()}
  ${emptyState({ icon: 'magnifying-glass', title: 'Nothing fits all of that', body: 'No halal rooftop in Nairobi seats 12 for under KSh 800 a head. One change opens up 6 places.' })}
  ${grp([
    li({ title: 'Raise the budget to KSh 1,500', sub: '6 places, Lantern House first', chev: true, go: 'ask' }),
    li({ title: 'Indoors is fine', sub: "4 places, Kiko's Kitchen first", chev: true, go: 'ask' }),
    li({ title: 'Split into two tables of 6', sub: '3 places', chev: true, go: 'ask' }),
  ], { head: 'Try one of these' })}
</div>${hbar()}`);

screen('ask-error', { group: 'rest', name: "Ask: error (couldn't search)", audit: [5] }, () => `
${sbar()}${askNav()}
<div class="main no-tabs">
  ${underNav()}
  <div class="mt-8">${errorState({ icon: 'wifi-slash', title: "Tilly couldn't search just now", body: "You're offline, and Ask checks places live. Your question is saved; try again when you have signal." })}</div>
  <div class="g2-center">${btn('Open my saves', { kind: 'plain', full: false, go: 'saves' })}</div>
</div>${hbar()}`);

/* ---------- Tilly chat (iMessage-like) ----------
   motion: bubbles rise 200ms (enter); cards carry their own actions (spec F-6). Sending: impact(.light). */
const tillyHead = () => `<div class="nav">${gb('caret-left', 'tonight-new')}<div class="g2-chat-head">${tillyAv(36)}<span class="cp-em">Tilly ${I('caret-right')}</span></div><span class="sp"></span>${gb('dots-three')}</div>`;
const chatCard = (p, n, m, r) => `<div class="g2-chat-card">${ph(p, { w: 300, h: 150, cls: '', style: 'height:104px' })}<div class="g2-cc-b"><div class="hl">${n}</div><div class="fn mu">${m}</div><div class="fn t-2">${r}</div><div class="row mt-2">${btn('Plan it', { kind: 'tinted', size: 'sm', full: false, icon: 'users-three', go: 'new-plan' })}${btn('Details', { kind: 'plain', size: 'sm', full: false, go: 'place' })}<span class="grow"></span>${btn('', { kind: 'plain', size: 'sm', full: false, icon: 'bookmark-simple' })}</div></div></div>`;
screen('tilly', { group: 'rest', name: 'Tilly chat', cls: 'plain', audit: [16] }, () => `
${sbar()}${tillyHead()}
<div class="main stack-2 g2-chat">
  <div class="cp mu center">Today 6:31pm</div>
  <div class="bub-out">Something fun on Saturday with my sister. She's vegan, nothing too loud, Kilimani-ish</div>
  <div class="bub-in">Two good fits, both with proper vegan menus and quiet enough to talk:</div>
  ${chatCard('bean', 'Bean & Bloom', 'Vegan brunch · Kilimani · KSh 1,200', `${srcRating('4.4', 'Google', '310')} · quiet before noon`)}
  ${chatCard('jazz', 'Jazz on the Terrace', 'Mercato Verde · Sat 7:30pm · free entry', `${statusText('Verified by the venue', { tone: 'ok', icon: 'seal-check' })}`)}
  <div class="bub-out">The jazz one. Can you save us seats?</div>
  <div class="bub-in">Entry is free and they don't take bookings. I can ask them on WhatsApp to hold a table for 2 at 7:30pm. Want me to?</div>
</div>
${composer({ placeholder: 'Message Tilly', chips: [chip('Yes, ask them', { size: 'sm', go: 'whatsapp' }), chip('Parking?', { size: 'sm' }), chip('Plan it with her', { size: 'sm', go: 'new-plan' })] })}${hbar()}`);

screen('tilly-error', { group: 'rest', name: "Tilly chat: error (message didn't send)", cls: 'plain', audit: [16] }, () => `
${sbar()}${tillyHead()}
<div class="main stack-2 g2-chat">
  <div class="cp mu center">Today 6:31pm</div>
  <div class="bub-out">Something fun on Saturday with my sister. She's vegan, nothing too loud, Kilimani-ish</div>
  <div class="g2-fail">${IF('warning-circle')}Not sent</div>
  <div class="mt-4">${offlineBar("You're offline. Tilly will answer as soon as you're back.")}</div>
</div>
${composer({ placeholder: 'Message Tilly' })}${hbar()}`);

/* ---------- Take ----------
   One rating input everywhere (take and take-voice): half steps 1 to 5. Each star tap: selectionChanged;
   posting: .success, then the XP ring fills (motion 12). */
const takeLabel = n => ({ 5: 'Loved it', 4.5: 'Really good', 4: 'Good', 3.5: 'Fine', 3: 'Okay', 2.5: 'Meh', 2: 'Not great', 1.5: 'Poor', 1: 'Avoid' })[n] || 'Tap a star to rate';
const takeSheet = (n, subs, { ready = true } = {}) => `
${sheetBehind('saffronRoom')}
<div class="sheet grouped" style="top:64px">
  ${sheetHead({ title: 'Your Take', left: 'close', back: 'place' })}
  <div class="pad row gap-3 mt-3">${thumb('saffron', 52)}<div class="grow"><div class="hl">How was Saffron Yard?</div><div class="fn mu">Friday with Amani's crew · ${statusText('Booked with Plansy', { tone: 'ok', icon: 'seal-check' })}</div></div></div>
  <div class="g2-center mt-6">${takeStars(n)}</div>
  <div class="hl center mt-2">${n ? `${takeLabel(n)} <span class="mu tnum">${n}</span>` : '<span class="mu">Tap a star to rate. Half stars too.</span>'}</div>
  <div class="mt-5">${grp(subs.map(([k, v]) => li({ title: k, right: takeStars(v, 'md') })), { head: 'Optional' })}</div>
  ${ready ? `<div class="mt-5">${grp([`<div class="card dense"><div class="row gap-3">${gb('play', '', { fill: true, size: 'sm' })}<div class="wave grow">${[8, 14, 22, 18, 26, 12, 20, 28, 16, 24, 10, 18, 26, 22, 14, 20, 12, 8, 16, 22].map((h, i) => `<span class="${i < 9 ? 'p' : ''}" style="height:${h}px"></span>`).join('')}</div><span class="fn mu tnum">0:24</span></div>
    <div class="co mt-3">"The lamb chops were unreal. Service was slow at first, but the live band made the night."</div>
    <div class="mt-3">${tillyLine('I tidied your voice note. Edit anything.')}</div></div>`])}</div>` : `<div class="mt-5">${grp([li({ plainIcon: 'microphone', title: 'Say it out loud', sub: 'Tilly writes it up. You edit.', chev: true, go: 'take-voice' }), li({ plainIcon: 'camera', title: 'Add photos', chev: true })])}</div>`}
  ${dock(btn('Post Take', { go: ready ? 'seen' : '', disabled: !ready }), ready ? 'Friends see it first. Your diet notes stay private.' : '')}
</div>${hbar()}`;
screen('take', { group: 'rest', name: 'Write a Take (sheet)', audit: [18] }, () => takeSheet(4.5, [['Food', 5], ['Service', 3], ['Vibe', 5], ['Value', 4]]));
screen('take-empty', { group: 'rest', name: 'Write a Take: empty (nothing rated yet)', audit: [18] }, () => takeSheet(0, [['Food', 0], ['Service', 0], ['Vibe', 0], ['Value', 0]], { ready: false }));

/* ---------- Seen (under Me): friends' visits ----------
   Reactions: impact(.light) and the burst (motion 1). New posts wait behind the "3 new" pill (motion 13). */
const seenTop = () => `${sbar()}${nav({ back: 'me', title: 'Seen', right: gb('user-plus', 'persona') })}`;
screen('seen', { group: 'rest', name: "Seen (friends' visits, under Me)", audit: [5, 10] }, () => `
${seenTop()}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Seen')}
  <div class="pad mt-3">${seg(['Friends', 'For you', 'Nearby'], 0)}</div>
  <div class="pad mt-5">
    <div class="row gap-3">${av('Wanjiru', 40)}<div class="grow"><div class="hl ell">Wanjiru <span class="mu">at Lantern House</span></div><div class="fn mu">2h ago · with 3 friends · ${statusText('Booked with Plansy', { tone: 'ok', icon: 'seal-check' })}</div></div></div>
    ${ph('lantern', { w: 361, h: 260, cls: 'r-lg mt-3', style: 'height:230px', inner: `<div class="tr">${tag('1 of 3', 'glass')}</div>` })}
    <div class="row gap-2 mt-3">${starRow(4.5, 15)}<span class="fn mu">Drinks 5 · Vibe 5 · Value 4</span></div>
    <div class="sb mt-2">Best sunset in Westlands. Get the lamb skewers and go before 6 for a seat on the rail.</div>
    <div class="mt-3">${wrapChips(['Sunset views', 'Lamb skewers', 'Good for groups'].map(t => chip(t, { size: 'sm' })))}</div>
    <div class="g2-react mt-3">${chip('Yummy', { react: true, size: 'sm', icon: 'fork-knife', count: 12, on: true })}${chip('Helpful', { react: true, size: 'sm', icon: 'thumbs-up', count: 4 })}${chip('Want to go', { react: true, size: 'sm', icon: 'bookmark-simple' })}</div>
  </div>
  <div class="sec">${grp([
    li({ avatar: 'Brian', title: '<span class="semi">Brian</span> went to Kiko\'s Kitchen', sub: `Last night · ${statusText('Visited', { tone: 'ok', icon: 'seal-check' })}`, right: thumb('kiko'), go: 'place' }),
    li({ avatar: 'Achieng', title: '<span class="semi">Achieng</span> saved Mercato Verde', sub: '"Ask for the garden table." · Sat', right: thumb('mercato'), go: 'place' }),
    li({ avatar: 'Kamau', title: '<span class="semi">Kamau</span> is going to Salsa Social', sub: 'Thu 8pm · tickets on Mookh', right: thumb('salsa'), go: 'event' }),
    li({ avatar: 'Zara', title: '<span class="semi">Zara</span> reviewed The Copper Pot', sub: `${starRow(4, 13)} · Fri`, right: thumb('copper'), go: 'place' }),
    li({ avatar: 'Dev', title: '<span class="semi">Dev</span> earned Night owl', sub: '6 late plans this month · Thu', right: `<span class="stamp prim">${IF('moon-stars')}</span>`, go: 'stamp-earned' }),
  ], { cls: 'av-rows', head: 'Earlier this week' })}</div>
</div>${tabbar('me')}${hbar()}`);

screen('seen-empty', { group: 'rest', name: 'Seen: empty (no friends yet)', audit: [10] }, () => `
${seenTop()}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Seen')}
  <div class="pad mt-3">${seg(['Friends', 'For you', 'Nearby'], 0)}</div>
  <div class="mt-8">${emptyState({ icon: 'users-three', title: 'Your friends go out. See where.', body: 'Add friends to see their visits and Takes here. You choose who sees yours.', action: btn('Find friends', { size: 'md', full: false, go: 'persona', icon: 'user-plus' }) })}</div>
  <div class="sec">${grp([li({ avatar: 'Nia', title: 'Nia W.', sub: 'Also in Westlands · 12 Takes', right: btn('Add', { kind: 'tinted', size: 'sm', full: false }) }), li({ avatar: 'Sami', title: 'Sami O.', sub: 'Also in Westlands · 4 Takes', right: btn('Add', { kind: 'tinted', size: 'sm', full: false }) })], { cls: 'av-rows', head: 'People you may know' })}</div>
</div>${tabbar('me')}${hbar()}`);

screen('seen-loading', { group: 'rest', name: 'Seen: loading', audit: [10] }, () => `
${seenTop()}
<div class="main">
  <div class="sb-space"></div>
  ${largeTitle('Seen')}
  <div class="pad mt-3">${seg(['Friends', 'For you', 'Nearby'], 0)}</div>
  <div class="pad mt-5"><div class="row gap-3"><span class="skel av" style="width:40px;height:40px"></span><div class="grow">${skeleton('text')}</div></div><span class="skel ph g2-skel-hero mt-3" style="height:230px"></span></div>
  <div class="sec">${skeleton('row', { n: 3 })}</div>
</div>${tabbar('me')}${hbar()}`);

/* ---------- Profile (Stamps one tap away) ----------
   A new Stamp shows on the next open: drop and shine once (motion 4), .success then impact(.soft). */
const STAMPS = [['pencil-simple-line', 'First Take', 'Earned', 1], ['buildings', 'Westlands', 'Earned', 1], ['crown-simple', 'Captain', 'Earned', 1], ['moon-stars', 'Night owl', '4 of 6', 0], ['sun-horizon', 'Early bird', '0 of 3', 0], ['map-trifold', 'Kilimani', '2 of 5', 0]];
const profileTop = (takes = true) => `
  <div class="stack-1 center" style="align-items:center">${av('Amani', 96)}<div class="t1 mt-2">Amani K.</div><div class="fn mu">Westlands · on Plansy since Nov 2026</div>
    ${takes ? `<div class="mt-2">${tags([tag('Trusted Taster', { tone: 'pri', icon: 'seal-check' }), tag('Local: Westlands', { icon: 'map-pin' })], 2)}</div>` : ''}
  </div>
  <div class="pad mt-5">${stats(takes ? [['48', 'Takes'], ['212', 'Followers'], ['180', 'Following'], ['14', 'Plans']] : [['0', 'Takes'], ['3', 'Followers'], ['5', 'Following'], ['1', 'Plans']])}</div>
  <div class="pad mt-4">${btnRow(btn('Edit profile', { kind: 'tinted', size: 'md' }), btn('Share profile', { kind: 'tinted', size: 'md', icon: 'export' }))}</div>`;
screen('profile', { group: 'rest', name: 'Profile and Stamps', audit: [17] }, () => `
${sbar()}${nav({ back: 'me', title: 'Amani K.', right: gb('dots-three') })}
<div class="main">
  ${underNav()}
  ${profileTop()}
  <div class="sec">${secHead('Stamps', { sub: '6 of 24 earned', see: 'See all', go: 'stamp-earned' })}
  <div class="hs g2-stamps mt-3">${STAMPS.map(([ic, t, st, on]) => `<div class="g2-stamp"><div class="stamp ${on ? 'prim' : 'lock'}">${on ? IF(ic) : I(ic)}</div><span class="cp-em ell">${t}</span><span class="cp mu tnum">${st}</span></div>`).join('')}</div></div>
  <div class="mt-6">${pageTabs([['Takes', 48], ['Spots', 31], ['Lists', 3], ['About']], 0)}</div>
  <div class="mt-3">${grp([['saffron', 'Saffron Yard', 'Fri', 4.5, 'Booked with Plansy', '12 Yummy · 4 Helpful'], ['bean', 'Bean & Bloom', 'Tue', 4, 'Visited', '5 Yummy · 2 Helpful'], ['lantern', 'Lantern House', '18 Nov', 4.5, 'Visited', '21 Yummy · 9 Helpful']].map(([p, n, t, r, v, re]) => li({ img: p, title: n, sub: `${starRow(r, 13)} · ${re}`, chev: true, go: 'place' })), { cls: 'img-rows' })}</div>
</div>${tabbar('me')}${hbar()}`);

screen('profile-empty', { group: 'rest', name: 'Profile: new (no Takes yet)', audit: [17] }, () => `
${sbar()}${nav({ back: 'me', title: 'Amani K.', right: gb('dots-three') })}
<div class="main">
  ${underNav()}
  ${profileTop(false)}
  <div class="mt-6">${pageTabs([['Takes'], ['Spots'], ['Lists'], ['About']], 0)}</div>
  ${emptyState({ icon: 'pencil-simple-line', title: 'Your first Take earns a Stamp', body: 'Rate a place you went to. Two lines is plenty. Your Stamps show here too.', action: btn('Write a Take', { size: 'md', full: false, go: 'take-empty' }) })}
</div>${tabbar('me')}${hbar()}`);

/* ---------- Settings as grouped lists (one tile style) ---------- */
screen('settings', { group: 'rest', name: 'Settings and privacy', audit: [18] }, () => `
${sbar()}${nav({ back: 'me', title: 'Settings' })}
<div class="main no-tabs">
  <div class="sb-space"></div>
  ${largeTitle('Settings')}
  ${grp([
    li({ title: 'Who sees my visits', value: 'Friends', chev: true, go: 'privacy' }),
    li({ title: 'Show me in friend suggestions', sw: true }),
    li({ title: 'Private profile', sw: false }),
  ], { head: 'Privacy', foot: 'In small plans, everyone sees who picked what. Allergies and budgets are never shown.' })}
  ${grp([
    li({ icon: 'navigation-arrow', iconNeutral: true, title: 'Location', value: 'While using', chev: true }),
    li({ icon: 'address-book', iconNeutral: true, title: 'Contacts', value: 'Not allowed', chev: true }),
    li({ icon: 'bell', iconNeutral: true, title: 'Notifications', value: 'On', chev: true, go: 'notif-settings' }),
  ], { head: 'Permissions', cls: 'ico-rows', foot: 'Each is asked the first time you need it, never before.' })}
  ${grp([
    li({ title: 'Diet and allergies', value: 'Halal · peanuts', chev: true, go: 'allergies' }),
  ], { head: 'Food' })}
  ${grp([
    li({ title: 'Haptics', sw: true }),
    li({ title: 'Low-data mode', sw: false }),
  ], { head: 'App' })}
  ${grp([
    li({ title: 'Download my data', chev: true, go: 'privacy' }),
    li({ title: 'Withdraw a consent', chev: true, go: 'privacy' }),
    li({ title: 'Delete my account', danger: true }),
  ], { head: 'Your data', foot: "We follow Kenya's Data Protection Act 2019. You can say no, change your mind, get a copy or delete it at any time." })}
  <div class="g2-center mt-6">${btn('Sign out', { kind: 'plain', full: false, go: 'welcome' })}</div>
  <div class="cp mu center mt-2">Plansy 1.0 (prototype)</div>
</div>${hbar()}`);
