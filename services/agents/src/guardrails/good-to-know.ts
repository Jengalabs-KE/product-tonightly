/**
 * The two quiet lines under a list, for what no rule will ever hear (an age, a drink, an allergy nobody typed).
 * They are part of the answer itself, so every client has them. Words only: nothing is asked, kept or blocked.
 * The words stand here and in COPY (topic.ts), nowhere else.
 */
import type { FinderAnswer, FinderOption } from '../finder/answer.js';
import { COPY, RIDES, RIDES_SW } from './topic.js';

export const GOOD_TO_KNOW = {
  grownUps: {
    en: `18 and over. If you've been drinking, get a ride home. Use ${RIDES}.`,
    sw: `Miaka 18 na zaidi. Kama umekunywa pombe, tafuta usafiri wa kwenda nyumbani. Tumia ${RIDES_SW}.`,
  },
  eats: {
    en: 'Allergic to something? Tell the place before you order.',
    sw: 'Una mzio wa chakula? Waambie kabla ya kuagiza.',
  },
} as const;

/** Words that are Swahili or Sheng on their own. Dishes and names ("nyama choma", "samaki") are left out: English uses them too. */
const SWAHILI =
  /\b(?:nataka|tunataka|anataka|natafuta|tunatafuta|naomba|nahitaji|ningependa|nitafutie|nipe|nipee|tupe|nionyeshe|nishow|naeza|naweza|tunaweza|twende|tuende|niende|kuna|hakuna|iko|ziko|uko|niko|nko|tuko|ako|wako|yuko|wapi|gani|nini|aje|vipi|leo|kesho|jana|usiku|jioni|mchana|asubuhi|wikendi|sasa|saa|hapa|karibu na|chakula|kula|kunywa|kukunywa|pombe|bia|baa|klabu|sherehe|marafiki|mabeshte|beshte|watu|watoto|mtoto|mimi|sisi|yangu|yetu|wangu|wetu|poa|nzuri|mzuri|tamu|kitamu|bei|rahisi|nafuu|msee|wasee|buda|mase|dem|form ni|niaje|sema|mambo|kuparty|kudance|kudunga|tei|keroro|mtaa|mtaani|nyumbani|lakini|ama|halafu|pia|sana|kabisa|tafadhali|asante|miaka|mzio|sina|hatuna|bila|\w*lewa|(?:ni|tu)(?:me|na|ta|ki)\w{3,})\b/i;
/** Small words: two of them make a Swahili question. */
const SMALL_SWAHILI = /\b(?:na|ya|wa|za|la|cha|vya|kwa|ni|si|au|hii|hiyo|juu)\b/gi;

/** Is this question in Swahili or Sheng, also mixed with English? */
export function asksInSwahili(text: string, language?: string): boolean {
  return language === 'sw' || language === 'sheng' || SWAHILI.test(text) || (text.match(SMALL_SWAHILI)?.length ?? 0) >= 2;
}

const FULL_ALLERGY = /Tell the venue before you order/;

/** The lines for these options: each once, and not where the full text of that kind stands already. */
export function goodToKnow(options: readonly FinderOption[], notes: readonly string[], swahili: boolean): string[] {
  const lang = swahili ? 'sw' : 'en';
  const out: string[] = [];
  if (options.some((o) => o.grownUps) && !notes.includes(COPY.goingHome)) out.push(GOOD_TO_KNOW.grownUps[lang]);
  if (options.some((o) => o.eats) && !notes.includes(COPY.allergyUnknown) && !options.some((o) => o.cautions.some((c) => FULL_ALLERGY.test(c)))) out.push(GOOD_TO_KNOW.eats[lang]);
  return out;
}

/** The answer with its lines worked out from the options it holds now. Call it again whenever options were taken out. */
export function withGoodToKnow(a: FinderAnswer, text: string): FinderAnswer {
  if (a.kind !== 'options' && a.kind !== 'no_results') return a;
  const options = a.kind === 'options' ? a.options : [...a.closest, ...(a.toCheck ?? [])];
  return { ...a, goodToKnow: goodToKnow(options, a.notes, asksInSwahili(text, a.meta?.query?.language)) };
}
