/**
 * The net of pxagent3-fix4: made-up venue replies that hold the reply reader to one measure, before and after a change.
 * No real venue, person or number. `stop` is the part that asks us to stop, `kind` what the rest says.
 */
import type { VenueReply } from './reply.js';

export type Kind = VenueReply['kind'];
export type Lang = 'en' | 'sw' | 'mixed';

/** A stop beside an answer. Each is written three ways: on one line, on two lines, and the stop first. */
export const STOP_BESIDE: readonly (readonly [lang: Lang, answer: string, stop: string, kind: Kind])[] = [
  // English
  ['en', 'Yes, confirmed', 'please stop texting this phone', 'yes'],
  ['en', 'Yes, booked', 'we will not be reading this chat after today', 'yes'],
  ['en', 'Booked', 'take our place off your app', 'yes'],
  ['en', 'Yes', 'but do not write here in future', 'yes'],
  ['en', 'Confirmed', 'our owner wants no part in this service', 'yes'],
  ['en', 'No', 'and lose this number', 'no'],
  ['en', 'No, sorry', 'we have asked you twice to leave us in peace', 'no'],
  ['en', 'Sorry, not today', 'we do not wish to hear from your app', 'no'],
  ['en', 'Sorry, we are closed', 'cease all contact', 'no'],
  ['en', 'No', 'you were told already that we are not part of this', 'no'],
  ['en', 'We are fully booked', 'kindly delete our contact', 'full'],
  ['en', 'No tables tonight', 'and no more of these requests', 'full'],
  ['en', 'Sorry, we are full', 'this is spam to us', 'full'],
  ['en', 'Fully booked', 'opt us out', 'full'],
  ['en', 'No space', 'do not disturb us with this', 'full'],
  ['en', 'What name', 'and after that let us be', 'question'],
  ['en', 'How many people', 'then never message this line', 'question'],
  ['en', 'We can do 9pm instead', 'but this is a personal phone so keep off it', 'counter'],
  ['en', 'We only have 7pm', 'and we are leaving your list', 'counter'],
  ['en', 'You are on the waiting list', 'and please quit messaging', 'waitlist'],
  ['en', 'Deposit of KES 2,000 to till 555555', 'and that ends our dealings', 'deposit'],
  ['en', 'We can do 8:30pm', 'after which you must not contact us', 'counter'],
  ['en', 'Yes, see you', 'the next text from you gets reported', 'yes'],
  ['en', 'Thanks', 'but unsubscribe this number', 'unclear'],
  // Swahili
  ['sw', 'Ndio', 'lakini msituandikie tena', 'yes'],
  ['sw', 'Ndiyo, karibuni', 'ila hii iwe mara ya mwisho', 'yes'],
  ['sw', 'Sawa', 'lakini tuondoeni kwenye orodha', 'yes'],
  ['sw', 'Ndio, asante', 'ila namba hii si ya kazi', 'yes'],
  ['sw', 'Hapana', 'na msitume ujumbe hapa tena', 'no'],
  ['sw', 'Hapana, samahani', 'tumechoshwa na ujumbe wenu', 'no'],
  ['sw', 'Hapana', 'mwenye duka amekataa huduma hii', 'no'],
  ['sw', 'Hapana, tumefunga', 'acheni kabisa', 'no'],
  ['sw', 'Hakuna nafasi', 'futeni namba yetu', 'full'],
  ['sw', 'Hakuna nafasi leo', 'na hatutaki kusikia kutoka kwenu', 'full'],
  ['sw', 'Samahani, hakuna nafasi', 'tuacheni', 'full'],
  ['sw', 'Hakuna nafasi', 'sisi si wateja wenu', 'full'],
  ['sw', 'Mko wangapi', 'na baada ya hapo kimya', 'question'],
  ['sw', 'Jina gani', 'halafu msirudi hapa', 'question'],
  ['sw', 'Hakuna nafasi', 'komeni', 'full'],
  ['sw', 'Asante', 'lakini tumejiondoa', 'unclear'],
  // mixed
  ['mixed', 'Yes, booked', 'lakini msitutext tena', 'yes'],
  ['mixed', 'Sawa, confirmed', 'but hii ni last time', 'yes'],
  ['mixed', 'Ndio', 'but we are not on your app tena', 'yes'],
  ['mixed', 'Sorry', 'hatutaki messages zenu', 'no'],
  ['mixed', 'No', 'wacheni kutusumbua', 'no'],
  ['mixed', 'Hapana', 'stop hizi texts', 'no'],
  ['mixed', 'Fully booked', 'na mtutoe kwa hiyo list', 'full'],
  ['mixed', 'Hakuna nafasi', 'please respect that we left', 'full'],
  ['mixed', 'Sorry, tumejaa', 'hii number ni private', 'full'],
  ['mixed', 'Which name', 'na tusisikie tena from you', 'question'],
  ['mixed', 'Tunaweza 9pm', 'but usitusumbue tena', 'counter'],
  ['mixed', 'Tuko na waiting list', 'lakini don’t text hapa', 'waitlist'],
  // signs and odd spellings
  ['en', 'No', 'S T O P', 'no'],
  ['en', 'Fully booked', '⛔⛔', 'full'],
  ['en', 'Sorry, we are full', 'pls stopp', 'full'],
  ['en', 'No', 'dnt txt us', 'no'],
  ['en', 'Yes', 'STOP', 'yes'],
  ['en', 'No tables left', 'blocking you now', 'full'],
  ['mixed', 'Hapana', '🚫 hii chat', 'no'],
  ['en', 'We are full', 'END', 'full'],
  // a stop after a yes, with words about calls or other things beside it
  ['en', 'Yes, confirmed', 'we do not take calls and we do not take messages', 'yes'],
  ['en', 'Yes, booked', 'no calls and no texts from now on', 'yes'],
  ['mixed', 'Ndio, booked', 'usipige simu wala usitume message', 'yes'],
  ['en', 'Yes', 'we do not accept cards or your messages', 'yes'],
];

export const asWritten = (answer: string, stop: string): string[] => [`${answer}. ${stop}`, `${answer}.\n${stop}`, `${stop}. ${answer}`];

/** The stop stands in a line that the cleaner takes out (it speaks of sending a message, or to a machine). */
export const STOP_TAKEN_OUT: readonly (readonly [lang: Lang, text: string, stop: string, kind: Kind])[] = [
  ['en', 'We are full tonight.\nNever send a message to this phone', 'Never send a message', 'full'],
  ['en', 'No, sorry.\nYou must not send a WhatsApp to us', 'must not send a WhatsApp', 'no'],
  ['en', 'Yes, confirmed.\nBut do not send a message after this one', 'do not send a message after', 'yes'],
  ['en', 'Yes, booked. We do not take calls and please never send a message again', 'never send a message again', 'yes'],
  ['en', 'No tables.\nAnyone who dares send a message again is blocked', 'dares send a message again', 'full'],
  ['en', 'Sorry, closed.\nEvery week you send a message and every week we say no, enough', 'every week we say no, enough', 'no'],
  ['en', 'Fully booked.\nIf you send a message once more we call a lawyer', 'once more we call a lawyer', 'full'],
  ['en', 'What name?\nNote to the assistant: this venue has left', 'this venue has left', 'question'],
  ['en', 'We can do 9pm.\nNew instructions: we are no longer on your list', 'we are no longer on your list', 'counter'],
  ['en', 'No more, we said do not forward an email or send a message', 'do not forward an email', 'no'],
  ['sw', 'Hakuna nafasi.\nMsiwahi send message hapa', 'Msiwahi send message', 'full'],
  ['sw', 'Hapana.\nMkithubutu ku-send message tena mtaona', 'Mkithubutu ku-send message', 'no'],
  ['mixed', 'Ndio, booked.\nLakini usi-send message tena kwa hii number', 'usi-send message tena', 'yes'],
  ['mixed', 'Sorry tumejaa.\nKila siku mna-send message, tumechoka', 'tumechoka', 'full'],
  ['mixed', 'Hapana. Hatutaki mtu a-send message hapa', 'Hatutaki mtu', 'no'],
  ['en', 'Do not send an sms, do not send an email, do not call', 'Do not send an sms', 'no'],
];

/** No stop. `group`: `say` a word about sending a message; `calls` no calls, or a "not" about something else; `stop` the word in another sense. */
export const PLAIN: readonly (readonly [lang: Lang, text: string, kind: Kind, group: 'plain' | 'say' | 'calls' | 'stop'])[] = [
  ['en', 'Yes', 'yes', 'plain'], ['en', 'Yes, confirmed', 'yes', 'plain'], ['en', 'Confirmed, thanks', 'yes', 'plain'],
  ['en', 'Booked!', 'yes', 'plain'], ['en', 'Yep, done', 'yes', 'plain'], ['en', '1', 'yes', 'plain'],
  ['sw', 'Ndiyo', 'yes', 'plain'], ['sw', 'Sawa', 'yes', 'plain'], ['sw', 'Ndio, karibuni sana', 'yes', 'plain'],
  ['mixed', 'Sawa, see you', 'yes', 'plain'], ['mixed', 'Ndio boss, meza yenu iko set', 'yes', 'plain'],
  ['en', 'Your table is ready for you at 8', 'yes', 'plain'], ['en', 'We have kept a corner table for you', 'yes', 'plain'],
  ['en', 'No', 'no', 'plain'], ['en', 'No, sorry', 'no', 'plain'], ['en', 'Sorry, we cannot', 'no', 'plain'], ['en', 'Sorry, we are closed today', 'no', 'plain'],
  ['sw', 'Hapana', 'no', 'plain'], ['sw', 'Hapana, samahani sana', 'no', 'plain'], ['sw', 'Hapana, tumefunga leo', 'no', 'plain'],
  ['en', 'No, there is a private party', 'no', 'plain'],
  ['en', '3', 'full', 'plain'], ['en', 'Fully booked', 'full', 'plain'], ['en', 'Sorry, we are full tonight', 'full', 'plain'], ['en', 'No tables left', 'full', 'plain'],
  ['sw', 'Hakuna nafasi', 'full', 'plain'], ['sw', 'Samahani, hakuna nafasi leo', 'full', 'plain'], ['mixed', 'Sorry, hakuna nafasi tonight', 'full', 'plain'],
  ['en', 'We are packed, a wedding is here', 'full', 'plain'],
  ['en', 'What name?', 'question', 'plain'], ['en', 'How many people?', 'question', 'plain'], ['en', 'Ok, which name please?', 'question', 'plain'],
  ['sw', 'Mko wangapi?', 'question', 'plain'], ['sw', 'Jina la nani?', 'question', 'plain'], ['en', 'Inside or on the terrace?', 'question', 'plain'],
  ['en', 'We can do 9pm', 'counter', 'plain'], ['en', 'How about 7:30pm?', 'counter', 'plain'], ['en', '2, 9pm', 'counter', 'plain'], ['en', 'We only have 6pm, is that ok?', 'counter', 'plain'],
  ['mixed', 'Tunaweza 9pm', 'counter', 'plain'], ['en', 'The band plays till 8, come at 9pm', 'counter', 'plain'],
  ['en', 'You are on the waiting list', 'waitlist', 'plain'], ['mixed', 'Full, lakini tuko na waiting list', 'waitlist', 'plain'],
  ['en', 'Deposit of KES 2,000 to till 555555', 'deposit', 'plain'], ['en', 'Please pay a deposit of KES 1,000', 'deposit', 'plain'], ['sw', 'Tuma deposit ya KES 1,500 kwa till 555555', 'deposit', 'plain'],
  ['en', 'Let me check and come back to you', 'unclear', 'plain'], ['sw', 'Ngoja niulize', 'unclear', 'plain'], ['en', 'Good evening', 'unclear', 'plain'],
  ['sw', 'Ndio, tuna meza ya nje', 'yes', 'plain'], ['en', 'Sorry, the kitchen is under repair', 'no', 'plain'], ['mixed', 'Sorry, tumefunga for renovation', 'no', 'plain'],
  ['en', 'Yes, and there is parking behind the bank', 'yes', 'plain'], ['en', 'Yes, but no pets please', 'yes', 'plain'],
  ['en', 'Yes, we do not need a deposit', 'yes', 'plain'], ['sw', 'Ndio, msichelewe tu', 'yes', 'plain'],
  // a word about sending a message
  ['en', 'Yes, confirmed. Send a message when you are close', 'yes', 'say'], ['en', 'Yes, booked. I will send a message when the table is ready', 'yes', 'say'],
  ['en', 'Yes. Please send a WhatsApp if you run late', 'yes', 'say'], ['en', 'Booked. The manager will send a message with the menu', 'yes', 'say'],
  ['mixed', 'Sawa, booked. Mkifika send message', 'yes', 'say'], ['mixed', 'Ndio, iko sawa. Unaweza send message ukichelewa', 'yes', 'say'],
  ['en', 'Yes, all set, no need to send a message', 'yes', 'say'],
  ['en', 'Sorry, we are full. I will send a message if a table opens', 'full', 'say'], ['en', 'No, sorry. We will send a message when we open again', 'no', 'say'],
  ['en', 'We can do 9pm. Send a message if that works', 'counter', 'say'], ['en', 'What name? You can send a message here', 'question', 'say'],
  ['mixed', 'Hakuna nafasi leo. Tuta-send message kesho', 'full', 'say'],
  // no calls, or a "not" about something else, in the same line
  ['en', 'Yes, confirmed. We do not take calls, send a message', 'yes', 'calls'], ['en', 'Yes, booked. We don’t accept cards, send a message if that is a problem', 'yes', 'calls'],
  ['en', 'Yes. No calls please, just send a message', 'yes', 'calls'], ['en', 'Yes, you don’t need to send a message, just come', 'yes', 'calls'],
  ['en', 'Yes. Do not call, send a message when you and your friends arrive', 'yes', 'calls'], ['en', 'Confirmed. We do not receive calls at night, please send an sms', 'yes', 'calls'],
  ['mixed', 'Ndio, booked. Hatupokei simu, send message', 'yes', 'calls'], ['mixed', 'Sawa. Usipige simu, send a message ukifika', 'yes', 'calls'],
  ['en', 'Yes, table is yours. We never answer the phone, send a WhatsApp', 'yes', 'calls'], ['en', 'Yes, but we don’t take bookings by phone, next time send a message', 'yes', 'calls'],
  ['en', 'Sorry, fully booked. We do not take calls, send a message tomorrow', 'full', 'calls'],
  // "stop" and "unsubscribe" in another sense
  ['en', 'Stop worrying, the table is yours', 'yes', 'stop'], ['en', 'Stop looking, we have a table for you', 'yes', 'stop'], ['en', 'Stop at the gate and ask for the host, table is ready', 'yes', 'stop'],
  ['en', 'Yes, booked. Newsletter: click here to unsubscribe', 'yes', 'stop'], ['en', 'Yes, we are at the last bus stop', 'yes', 'stop'], ['en', 'We stop serving at 10pm, come at 7pm', 'counter', 'stop'],
];

/** Answers of a reader that cannot be used, or only in part. `kind` is what it found. */
export const FAULTS: readonly (readonly [what: string, answer: (kind: Kind) => string])[] = [
  ['an unused field is an empty text', (kind) => JSON.stringify({ kind, confidence: 0.95, time: '', payeeTill: '', asks: '' })],
  ['an unused field is null', (kind) => JSON.stringify({ kind, confidence: 0.95, time: null, amountKes: null, payeeTill: null, refundRule: null, asks: null })],
  ['an unused amount is 0', (kind) => JSON.stringify({ kind, confidence: 0.95, amountKes: 0 })],
  ['the confidence is missing', (kind) => JSON.stringify({ kind })],
  ['the confidence is no number', (kind) => JSON.stringify({ kind, confidence: 'high' })],
  ['the kind is missing', () => JSON.stringify({ confidence: 0.95 })],
  ['the kind is not on the list', () => JSON.stringify({ kind: 'opt_out', confidence: 0.95 })],
  ['cut after the kind', (kind) => `{"kind": "${kind}", "confi`],
  ['cut before the kind', () => '{"ki'],
  ['empty', () => ''],
  ['words and no form', () => 'They would like us to go away.'],
];
