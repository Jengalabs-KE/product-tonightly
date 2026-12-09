/* Row 3.6: sign-up, sign-in, no-account mode and the taste pick (F4, T7, T38, T49). The code check is a stand-in (decision 44). */
const phoneField = (v, o = {}) => `<div class="field ${o.err ? 'err' : 'focus'}"><span class="chip sm" style="height:30px">KE +254</span><span class="grow">${v}${o.err ? '' : '<span class="caret"></span>'}</span></div>`;

screen('welcome', { exit: true, t:'Welcome', row: '3.6', f: 'F4, F6', d: 'First open. Create account, Sign in, or look around with no account. Nairobi art leads.' }, () => phone(`
  <div class="art" style="height:500px;border-radius:0">${artImg('rooftop')}<div class="scrim"></div><div class="ov" style="bottom:28px;left:24px;right:24px"><div class="row" style="gap:10px"><span style="width:40px;height:40px;border-radius:12px;background:var(--primary-fill);display:flex;align-items:center;justify-content:center;font:800 26px/1 var(--font-display)">p</span><span class="t2" style="color:#FFFFFF">Plansy</span></div><h1 class="dsp mt-3" style="color:#FFFFFF">Everyone’s in.</h1><p class="sbd" style="margin:6px 0 0">What are we doing tonight? Find it, decide together, go.</p></div></div>
  <div class="pad mt-6 col" style="gap:8px">${btn('Create account', { go: 'signup-phone' })}${btn('Sign in', { kind: 'tint', go: 'signin' })}${btn('Look around first, no account', { kind: 'plain', go: 'today-guest' })}</div>
  <div class="pad fn mu center mt-2">Without an account, plans and saves stay on this phone and move over when you sign up.</div>`, { notop: true, onArt: true }));

screen('signup-phone', { exit: true, t:'Create account: number', row: '3.6', f: 'F4, T49', d: 'Create account starts with a number. 07, 01, +254 and 254 all work.' }, () => phone(`
  ${navBar('', { back: 'welcome' })}
  <div class="pad"><h1 class="t1">Create your account</h1><p class="sbd t-2 mt-2">Your number is how friends find you. We send a 6-digit code.</p></div>
  <div class="pad mt-4">${phoneField('0712 345 678')}<div class="fn mu mt-2">07…, 01…, +254 or 254: all fine.</div></div>
  <div class="pad mt-4">${callout('pri', 'phone', 'You have <b>2 saves and 1 plan</b> on this phone. They move to your account.')}</div>
  <div class="pad mt-4 fn mu">Have an account? <x-a class="pt" data-go="signin">Sign in</x-a></div>`, { white: true, dock: btn('Send code', { go: 'signup-code' }) + '<div class="note">By going on, you agree to the terms and privacy notice.</div>' }));

screen('signup-code', { t: 'Code', row: '3.6', f: 'F4, decision 44', d: 'Six cells; it goes on by itself at the sixth digit. In test builds any 6 digits work (a stand-in, decision 44).' }, () => phone(`
  ${navBar('', { back: 'signup-phone' })}
  <div class="pad"><h1 class="t1">Enter the code</h1><p class="sbd t-2 mt-2">Sent to 0712 345 678. <x-a class="pt" data-go="signup-phone">Change</x-a></p></div>
  <div class="pad mt-6"><x-a data-go="signup-name" style="display:block"><div class="code"><span>4</span><span>8</span><span>1</span><span>2</span><span class="cur"></span><span></span></div></x-a></div>
  <div class="pad mt-4 fn mu center">Resend in 0:24 · <x-a class="pt" data-go="code-error">Wrong code?</x-a></div>
  <div class="pad mt-6">${callout('wn', 'info', 'Test build: any 6 digits work. Real codes come later (decision 44).')}</div>`, { white: true }));

/* Sign-in has its own code screens, so a returning person never goes through sign-up (F4) */
screen('signin-code', { t: 'Sign in: code', row: '3.6', f: 'F4, decision 44', d: 'The code for signing in. It goes straight to Today with a Welcome back note. In test builds any 6 digits work (decision 44).' }, () => phone(`
  ${navBar('', { back: 'signin' })}
  <div class="pad"><h1 class="t1">Enter the code</h1><p class="sbd t-2 mt-2">Sent to 0712 345 678. <x-a class="pt" data-go="signin">Change</x-a></p></div>
  <div class="pad mt-6"><x-a data-go="today-back" style="display:block"><div class="code"><span>4</span><span>8</span><span>1</span><span>2</span><span class="cur"></span><span></span></div></x-a></div>
  <div class="pad mt-4 fn mu center">Resend in 0:24 · <x-a class="pt" data-go="signin-code-error">Wrong code?</x-a></div>
  <div class="pad mt-6">${callout('wn', 'info', 'Test build: any 6 digits work. Real codes come later (decision 44).')}</div>`, { white: true }));

const codeErrorBody = back => phone(`
  ${navBar('', { back })}
  <div class="pad"><h1 class="t1">Enter the code</h1></div>
  <div class="pad mt-6"><div class="code err"><span>4</span><span>8</span><span>1</span><span>2</span><span>0</span><span>9</span></div><div class="fn er center mt-3">That code doesn’t match. Check it and try again.</div></div>
  <div class="pad mt-6 col" style="gap:8px">${callout('', 'timer', '<b>Code expired?</b> Codes last 10 minutes. Send a new one.')}${callout('', 'lock', '<b>5 wrong tries</b> means a 15-minute wait, to keep your number safe.')}</div>`,
  { white: true, dock: btn('Send a new code', { go: back }) });
screen('code-error', { t: 'Code: wrong, expired, too many', row: '3.6', f: 'F4', d: 'A wrong code says so and keeps the digits; expired and too-many-tries say what to do next.' }, () => codeErrorBody('signup-code'));
screen('signin-code-error', { t: 'Sign in code: wrong', row: '3.6', f: 'F4', d: 'The same wrong-code help, going back to the sign-in code, not to sign-up.' }, () => codeErrorBody('signin-code'));

screen('signup-name', { t: 'Your name', row: '3.6', f: 'F4', d: 'First name only. Then the short taste pick, which can be skipped.' }, () => phone(`
  ${navBar('', { back: 'signup-code' })}
  <div class="pad"><h1 class="t1">What do friends call you?</h1><p class="sbd t-2 mt-2">Shown on plans and Takes.</p></div>
  <div class="pad mt-4"><div class="field focus"><span class="grow">Amani<span class="caret"></span></span></div></div>
  <div class="pad mt-4 fn mu">This number already has an account? We’ll tell you and <x-a class="pt" data-go="signin">sign you in</x-a> instead.</div>`, { white: true, dock: btn('Next', { go: 'taste' }) }));

screen('signin', { exit: true, t:'Sign in', row: '3.6', f: 'F4', d: 'Sign in is its own screen; Create account is one tap away.' }, () => phone(`
  ${navBar('', { back: 'welcome' })}
  <div class="pad"><h1 class="t1">Welcome back</h1><p class="sbd t-2 mt-2">Sign in with your number.</p></div>
  <div class="pad mt-4">${phoneField('0712 345 678')}</div>
  <div class="pad mt-4 fn mu">New here? <x-a class="pt" data-go="signup-phone">Create an account</x-a></div>`, { white: true, dock: btn('Send code', { go: 'signin-code' }) }));

const tasteTiles = [['rooftop', 'Rooftops', 1], ['nyama-choma', 'Choma', 1], ['live-music', 'Live music', 0], ['brunch', 'Brunch', 0], ['garden', 'Gardens', 1], ['dj-night', 'Late nights', 0]];
screen('taste', { t: 'Taste pick', row: '3.6', f: 'T7', d: 'Short and skippable: what you like, a usual budget, your areas. It shapes the match scores.' }, () => phone(`
  ${navBar('', { back: 'signup-name', right: btn('Skip', { kind: 'plain', size: 'sm', go: 'move-done' }) })}
  <div class="pad"><h1 class="t1">What’s your kind of night?</h1><p class="sbd t-2 mt-1">Pick a few. Change it any time in Me.</p></div>
  <div class="pad mt-4 tiles c3">${tasteTiles.map(([a, n, on]) => `<x-a class="tile art-t ${on ? 'on' : ''}" data-go="taste">${on ? `<span class="badge">${ic('check')}</span>` : ''}<img src="${artSrc(a)}" alt="" style="height:80px"><div class="lb">${n}</div></x-a>`).join('')}</div>
  <div class="pad mt-6"><div class="fn-em">Usual spend each</div><div class="mt-2">${seg(['Under 1,000', '1–2,000', '2–4,000', 'More'], 1)}</div></div>
  <div class="pad mt-6"><div class="fn-em">Your areas</div></div><div class="mt-2">${chips(['Westlands', 'Kilimani', 'Karen', 'CBD', 'Lavington'].map((a, i) => chip(a, { on: i < 2, sm: true })), true)}</div>`,
  { white: true, dock: btn('Next', { go: 'taste-needs' }) }));

/* Three quick taps, drawn as states. Food needs are health facts: nothing is ticked at first, and the first food need
   ticked asks for the health-facts yes (health-consent) before anything is saved. "Not now" clears them and saves nothing.
   The same body is used at sign-up (taste-needs*) and when joining a plan (join-needs*). */
const FOOD_NEEDS = ['Halal', 'Vegetarian', 'No pork', 'Nut allergy', 'Gluten-free'];
const needsBody = o => phone(`
  ${navBar('', { back: o.back, right: o.on ? '' : btn('Skip', { kind: 'plain', size: 'sm', go: o.done }) })}
  <div class="pad"><h1 class="t1">Three quick taps</h1><p class="sbd t-2 mt-1">So we never suggest a place that won’t work for you.</p></div>
  ${o.note ? `<div class="pad mt-4">${o.note}</div>` : ''}
  <div class="pad mt-4"><div class="fn-em">Food needs</div></div><div class="mt-2">${chips(FOOD_NEEDS.map(a => chip(a, { on: o.on === a, sm: true, go: o.chipGo })), true)}</div>
  <div class="pad mt-2 fn mu">${ic('lock', 'sm')} Allergies are health facts: kept private, used only to filter. <x-a class="pt" data-go="${o.consent}">How we keep it</x-a></div>
  <div class="pad mt-6"><div class="fn-em">Most I’ll spend each</div><div class="mt-2">${seg(['1,000', '2,000', '4,000', 'No limit'], 1)}</div></div>
  <div class="pad mt-6"><div class="fn-em">Can’t travel to</div></div><div class="mt-2">${chips(['Karen', 'CBD at night', 'Ruaka', 'Anywhere is fine'].map((a, i) => chip(a, { on: i === 0, sm: true })), true)}</div>`,
  { white: true, dock: btn('Done', { go: o.done }) });
const savedNote = callout('pri', 'check', '<b>Saved, with your yes.</b> Only used to filter. Turn it off any time in Me, Privacy.');
const declinedNote = callout('', 'lock', '<b>Food needs not saved.</b> You said not now, so nothing was kept. You can add them later in Me.');
screen('taste-needs', { t: 'Three quick taps', row: '3.6', f: 'T38', d: 'Food needs and allergies, most I’ll spend, can’t travel to. Nothing food-related is ticked at first. Ticking a food need asks for the health-facts yes first.' }, () => needsBody({ back: 'taste', done: 'move-done', chipGo: 'health-consent', consent: 'health-consent' }));
screen('taste-needs-ticked', { t: 'Three quick taps: food need saved', row: '3.6', f: 'T38, Kenya DPA', d: 'After the health-facts yes: Halal is ticked and kept. Reached only through the consent screen.' }, () => needsBody({ back: 'taste', done: 'move-done', chipGo: 'taste-needs-ticked', consent: 'health-consent', on: 'Halal', note: savedNote }));
screen('taste-needs-declined', { t: 'Three quick taps: food needs not saved', row: '3.6', f: 'T38, Kenya DPA', d: 'After Not now: the food needs are cleared and off, nothing is saved, and sign-up goes on.' }, () => needsBody({ back: 'taste', done: 'move-done', chipGo: 'health-consent', consent: 'health-consent', note: declinedNote }));

/* The health-facts yes. Sign-up and joining a plan each have their own, so each goes back to its own flow. */
const healthConsent = o => phone(`
  ${navBar('', { back: o.back, close: true })}
  <div class="pad center"><div class="icon-tile" style="background:var(--primary-fill);width:64px;height:64px;border-radius:16px;margin:16px auto 0">${ic('leaf', 'lg')}</div><h1 class="t1 mt-4">Keep your food needs?</h1></div>
  <div class="pad mt-6 col" style="gap:14px">${[['leaf', 'Allergies and food needs are health facts. We keep them only to filter places for you.'], ['lock', 'Other people see a count, never who set what.'], ['ban', 'We never sell them or use them for ads.'], ['refresh', 'Turn it off any time in Me, Privacy. We then delete them.']].map(([i, t]) => `<div class="row sbd" style="gap:12px;align-items:flex-start">${ic(i)}<span>${t}</span></div>`).join('')}</div>`,
  { white: true, dock: btn('Allow health facts', { go: o.allow }) + btn('Not now', { kind: 'plain', go: o.notNow }) + '<div class="note">Kenya Data Protection Act 2019: your consent, your choice. Not now means we don’t save them.</div>' });
screen('health-consent', { t: 'Health facts consent', row: '3.6', f: 'T38, Kenya DPA', d: 'Shown the first time a food need or allergy is ticked at sign-up. Allow keeps it; Not now saves nothing and sign-up goes on.' }, () => healthConsent({ back: 'taste-needs', allow: 'taste-needs-ticked', notNow: 'taste-needs-declined' }));
screen('health-consent-join', { mode: 'friend', t:'Health facts consent: joining a plan', row: '3.3', f: 'T38, Kenya DPA', d: 'The same yes, when a food need is ticked while joining a plan. Not now saves nothing and joining goes on.' }, () => healthConsent({ back: 'join-needs', allow: 'join-needs-ticked', notNow: 'join-needs-declined' }));

screen('move-done', { t: 'Moved to your account', row: '3.6', f: 'F4', d: 'What was kept on the phone is now in the account, listed plainly.' }, () => phone(`
  <div class="pad center mt-8"><div class="ck on" style="width:56px;height:56px;margin:0 auto;background:var(--switch-on)">${ic('check', 'lg')}</div><h1 class="dsp mt-4">You’re set, Amani.</h1><p class="sbd t-2">We moved what you had on this phone into your account.</p></div>
  <div class="mt-4">${grp([li({ t: 'Friday choma night', s: 'Plan · now you can invite friends', lead: tile('primary-fill', 'users') }), li({ t: 'Leaf Garden', s: 'Saved · Want to go', lead: tile('switch-on', 'save') }), li({ t: 'Sauti Lounge', s: 'Saved · Want to go', lead: tile('switch-on', 'save') })], 'Moved · 1 plan, 2 saves')}</div>`, { white: true, dock: btn('Go to Today', { go: 'today' }) }));

screen('account-ask', { t: 'Asked for an account', row: '3.6', f: 'F4', d: 'A guest taps Add to plan. The plan can stay on the phone; inviting friends in the app needs an account. Plain words, no pressure.' }, () => phone(`<div class="art" style="height:360px;border-radius:0">${artImg('rooftop')}<div class="scrim"></div></div>`, {
  notop: true, onArt: true, over: sheet(`<div class="pad"><h2 class="t2">Plan this with friends?</h2><p class="sbd t-2 mt-2">An account takes a minute: your number and a code. What you saved on this phone comes with you.</p>
  <div class="mt-4 col" style="gap:8px">${btn('Create account', { go: 'signup-phone' })}${btn('Keep the plan on this phone', { kind: 'tint', go: 'no-account-me' })}${btn('Not now', { kind: 'plain', go: 'today-guest' })}</div>
  <div class="fn mu mt-2 center">Without an account you can still share a link; friends join in their browser.</div></div>`, { back: 'place-guest' })
}));

screen('no-account-me', { t: 'Me without an account', row: '3.6', f: 'F4, F5', mode: 'guest', d: 'No-account mode: plans and saves kept on this phone, clearly labelled, with Create account and Sign in. Appearance works too. Every tab and back button opens a no-account screen, never Amani’s.' }, () => phone(`
  ${largeTitle('Me')}
  <div class="pad"><div class="card"><div class="hl">On this phone only</div><div class="fn mu mt-1">If you delete the app, these go too. Make an account to keep them and plan with friends.</div><div class="mt-3">${btn('Create account', { go: 'signup-phone' })}</div><div class="center mt-1">${btn('Sign in', { kind: 'plain', go: 'signin' })}</div></div></div>
  <div class="sec">${grp([li({ t: 'Plan with Mlima Rooftop', s: 'Plan · you run it · share a link to invite', lead: tile('primary-fill', 'users'), chev: true, go: 'no-account-plan' }), li({ t: 'Want to go', val: '2', lead: tile('switch-on', 'save'), chev: true, go: 'today-guest' })], 'Kept on this phone')}</div>
  <div class="sec">${grp([li({ t: 'Appearance', val: 'System', chev: true, lead: tile('text-muted', 'moon'), go: 'me-theme' }), li({ t: 'Low data', sw: false, lead: tile('text-muted', 'data') })], 'Settings')}</div>`, { tab: 'me' }));
