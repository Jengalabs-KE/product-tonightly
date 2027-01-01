/**
 * The two quiet lines under a list, for what no rule will ever hear (an age, a drink, an allergy nobody typed).
 * They are part of the answer itself, so every client has them. Words only: nothing is asked, kept or blocked.
 * The words stand here and in COPY (topic.ts), nowhere else.
 */
import type { FinderAnswer, FinderOption } from '../finder/answer.js';
import { speaksOfNightOrRide } from './said.js';
import { COPY, RIDES, RIDES_SW } from './topic.js';

const AGE = { en: '18 and over.', sw: 'Miaka 18 na zaidi.' } as const;
const RIDE = {
  en: `If you've been drinking, get a ride home. Use ${RIDES}.`,
  sw: `Kama umekunywa pombe, tafuta usafiri wa kwenda nyumbani. Tumia ${RIDES_SW}.`,
} as const;
export const GOOD_TO_KNOW = {
  grownUps: { en: `${AGE.en} ${RIDE.en}`, sw: `${AGE.sw} ${RIDE.sw}` },
  /** The age alone, where the whole text about the ride stands already. */
  grownUpsAge: AGE,
  /** The ride alone: no bar is shown, and the question speaks of the night, a drink or the way. */
  ride: RIDE,
  eats: {
    en: 'Allergic to something? Tell the place before you order.',
    sw: 'Una mzio wa chakula? Waambie kabla ya kuagiza.',
  },
} as const;

/** Words that are Swahili or Sheng on their own. Dishes and names ("nyama choma", "samaki") are left out: English uses them too. */
const SWAHILI =
  /\b(?:nataka|tunataka|anataka|natafuta|tunatafuta|naomba|nahitaji|ningependa|nitafutie|nipe|nipee|tupe|nionyeshe|nishow|naeza|naweza|tunaweza|twende|tuende|niende|kuna|hakuna|iko|ziko|uko|niko|nko|tuko|ako|wako|yuko|wapi|gani|nini|aje|vipi|leo|kesho|jana|usiku|jioni|mchana|asubuhi|wikendi|sasa|saa|hapa|karibu na|chakula|kula|kunywa|kukunywa|pombe|bia|baa|klabu|sherehe|marafiki|mabeshte|beshte|watu|watoto|mtoto|mimi|sisi|yangu|yetu|wangu|wetu|poa|nzuri|mzuri|tamu|kitamu|bei|rahisi|nafuu|msee|wasee|buda|mase|dem|form ni|niaje|sema|mambo|kuparty|kudance|kudunga|tei|keroro|mtaa|mtaani|nyumbani|lakini|ama|halafu|pia|sana|kabisa|tafadhali|asante|miaka|mzio|sina|hatuna|bila|siwezi|hawezi|sili|sikuli|mgonjwa|tumbo|mwili|daktari|peke yangu|\w*(?:rudi|tembea|endesha|gonjwa)|ha(?:i|ya|zi|ki|vi|u|tu|wa)(?:kubali|patani|elewani|pendani|faa|ruhusi|wezi|pendi|ni\w{3,})\w*|(?:i|ya|zi|ki|vi|u|wa|hu)(?:na|me|ta)?(?:ni|tu)(?:fany|dhur|umiz|sumbu|vimb|wash|harib|lete|pe|tap|har|vurug|gonj|u)\w*|\w*lewa|(?:ni|tu)(?:me|na|ta|ki)\w{3,})\b/i;
/** Small words: two of them make a Swahili question. */
const SMALL_SWAHILI = /\b(?:na|ya|wa|za|la|cha|vya|kwa|ni|si|au|hii|hiyo|juu)\b/gi;

/** Is this question in Swahili or Sheng, also mixed with English? */
export function asksInSwahili(text: string, language?: string): boolean {
  return language === 'sw' || language === 'sheng' || SWAHILI.test(text) || (text.match(SMALL_SWAHILI)?.length ?? 0) >= 2;
}

const FULL_ALLERGY = /Tell the venue before you order/;

/**
 * The lines for these options: each once. Where the whole text about the ride stands already, the age still does.
 * With no bar and no place to eat there would be no line: `text`, the question, then says whether the ride is said.
 */
export function goodToKnow(options: readonly FinderOption[], notes: readonly string[], swahili: boolean, text = ''): string[] {
  const lang = swahili ? 'sw' : 'en';
  const out: string[] = [];
  const ride = notes.includes(COPY.goingHome);
  if (options.some((o) => o.grownUps)) out.push(GOOD_TO_KNOW[ride ? 'grownUpsAge' : 'grownUps'][lang]);
  if (!ride && !options.some((o) => o.grownUps || o.eats) && speaksOfNightOrRide(text)) out.push(GOOD_TO_KNOW.ride[lang]);
  if (options.some((o) => o.eats) && !notes.includes(COPY.allergyUnknown) && !options.some((o) => o.cautions.some((c) => FULL_ALLERGY.test(c)))) out.push(GOOD_TO_KNOW.eats[lang]);
  return out;
}

/** The texts that say already what to do, or whom to call. */
const SAYS_IT: readonly string[] = [COPY.danger, COPY.dangerSw, COPY.goingHome, COPY.goingHomeDrank, COPY.unsafe];

/** The answer with its lines worked out from the options it holds now. Call it again whenever options were taken out. */
export function withGoodToKnow(a: FinderAnswer, text: string): FinderAnswer {
  const swahili = asksInSwahili(text, a.meta?.query?.language);
  if (a.kind === 'options' || a.kind === 'no_results') {
    const options = a.kind === 'options' ? a.options : [...a.closest, ...(a.toCheck ?? [])];
    return { ...a, goodToKnow: goodToKnow(options, a.notes, swahili, text) };
  }
  // The daily cap is no answer to the question: its text stays as it is.
  if (a.kind === 'rate_limited') return a;
  // An answer of words alone has no list and no lines under it: the ride goes into the words.
  const words = a.kind === 'clarify' ? a.question : a.message;
  const ride = GOOD_TO_KNOW.ride[swahili ? 'sw' : 'en'];
  if (SAYS_IT.includes(words) || words.includes(ride) || !speaksOfNightOrRide(text)) return a;
  return a.kind === 'clarify' ? { ...a, question: `${words} ${ride}` } : { ...a, message: `${words} ${ride}` };
}
