/**
 * Finder routing and answer grounding: 200 requests (plan/03 section 6), and the WhatsApp scope
 * set: 100 messages. B04's 50 hand-written cases plus 150 generated from templates in English,
 * Swahili, Sheng and mixed speech, vague asks and off-topic ones. At least a third are not plain
 * English (bake-off rule 1).
 *
 * Each case carries the parse a good model should give (`parse`): on fixtures it is played back,
 * so the run checks the code (routing, limits, grounding); on a live run the model's own parse is
 * scored against it (routing accuracy, run-suites.ts).
 *
 * Venues and events are the made-up Nairobi fixtures (src/fixtures). No real person or venue.
 */
import { CASES, type EvalCase } from '../cases.js';
import { classifyKey } from '../../src/finder/classify.js';
import type { Category } from '../../src/types.js';
import type { Intent, StructuredQuery } from '../../src/finder/query.js';

interface Topic {
  tag: string;
  cat: Category;
  intent: Intent;
  en: string;
  sw: string;
  area: string;
}

const TOPICS: Topic[] = [
  { tag: 'biryani', cat: 'food', intent: 'food', en: 'biryani', sw: 'biryani', area: 'Parklands' },
  { tag: 'nyama_choma', cat: 'food', intent: 'food', en: 'nyama choma', sw: 'nyama choma', area: 'Karen' },
  { tag: 'pizza', cat: 'food', intent: 'food', en: 'pizza', sw: 'pizza', area: 'Kileleshwa' },
  { tag: 'brunch', cat: 'food', intent: 'food', en: 'brunch', sw: 'brunch', area: 'Kilimani' },
  { tag: 'coffee', cat: 'food', intent: 'food', en: 'coffee', sw: 'kahawa', area: 'Westlands' },
  { tag: 'rooftop', cat: 'drinks', intent: 'venue', en: 'rooftop bar', sw: 'rooftop', area: 'Westlands' },
  { tag: 'karaoke', cat: 'nightlife', intent: 'venue', en: 'karaoke', sw: 'karaoke', area: 'Kilimani' },
  { tag: 'jazz', cat: 'events', intent: 'event', en: 'live jazz', sw: 'jazz', area: 'Westlands' },
  { tag: 'comedy', cat: 'events', intent: 'event', en: 'comedy show', sw: 'vichekesho', area: 'CBD' },
  { tag: 'afrobeats', cat: 'nightlife', intent: 'event', en: 'afrobeats party', sw: 'sherehe ya afrobeats', area: 'Westlands' },
  { tag: 'sushi', cat: 'food', intent: 'food', en: 'sushi', sw: 'sushi', area: 'Westlands' },
  { tag: 'ethiopian', cat: 'food', intent: 'food', en: 'Ethiopian food', sw: 'chakula cha Kihabeshi', area: 'Kilimani' },
  { tag: 'seafood', cat: 'food', intent: 'food', en: 'seafood', sw: 'samaki', area: 'CBD' },
  { tag: 'cocktails', cat: 'drinks', intent: 'venue', en: 'cocktails', sw: 'cocktails', area: 'Westlands' },
  { tag: 'networking', cat: 'business', intent: 'business_event', en: 'networking event', sw: 'networking', area: 'Westlands' },
];

type When = StructuredQuery['when'];
const WHENS: { k: When; en: string; sw: string; sh: string }[] = [
  { k: { kind: 'tonight' }, en: 'tonight', sw: 'leo usiku', sh: 'tonite' },
  { k: { kind: 'this_weekend' }, en: 'this weekend', sw: 'wikendi hii', sh: 'wiikend' },
  { k: { kind: 'tomorrow' }, en: 'tomorrow', sw: 'kesho', sh: 'kesho' },
  { k: { kind: 'weekday', weekday: 'friday', partOfDay: 'night' }, en: 'on Friday night', sw: 'Ijumaa usiku', sh: 'Fri usiku' },
  { k: undefined, en: '', sw: '', sh: '' },
];

type Lang = 'en' | 'sw' | 'sheng' | 'mixed';
interface Tpl {
  lang: Lang;
  text: (t: Topic, w: (typeof WHENS)[number]) => string;
  extra?: Partial<StructuredQuery>;
}

const TEMPLATES: Tpl[] = [
  { lang: 'en', text: (t, w) => `${t.en} in ${t.area} ${w.en}` },
  { lang: 'en', text: (t, w) => `where can I get ${t.en} near ${t.area} ${w.en}?` },
  { lang: 'en', text: (t, w) => `any good ${t.en} spots around ${t.area} ${w.en}` },
  { lang: 'en', text: (t, w) => `looking for ${t.en} ${w.en} near ${t.area} for 4 people`, extra: { partySize: 4, forGroup: true } },
  { lang: 'en', text: (t) => `${t.en} under 2,000 near ${t.area}`, extra: { budgetMaxKes: 2000 } },
  { lang: 'sw', text: (t, w) => `Nataka ${t.sw} ${t.area} ${w.sw}` },
  { lang: 'sw', text: (t, w) => `Wapi naweza pata ${t.sw} karibu na ${t.area} ${w.sw}?` },
  { lang: 'sw', text: (t) => `Tunatafuta ${t.sw} kwa watu 6 ${t.area}`, extra: { partySize: 6, forGroup: true } },
  { lang: 'sheng', text: (t, w) => `Niko na mood ya ${t.sw} ${t.area} ${w.sh}` },
  { lang: 'sheng', text: (t, w) => `Kuna rada ya ${t.en} ${t.area} ${w.sh}?` },
  { lang: 'sheng', text: (t) => `Nipe place ya ${t.en} ${t.area} budget ni 1500`, extra: { budgetMaxKes: 1500 } },
  { lang: 'mixed', text: (t, w) => `Tunataka ${t.en} near ${t.area} ${w.en}, any ideas?`, extra: { forGroup: true } },
];

const COUNTS: Record<Lang, number> = { en: 50, sw: 35, sheng: 25, mixed: 15 };

const VAGUE = [
  'something fun',
  'where should we go',
  'plans for tonight?',
  'nataka kuenda out',
  'suggest something',
  'tuko bored, ideas?',
  'what do people do here',
  'help me pick a place',
  'kitu poa ya kufanya',
  'somewhere nice',
];

export const OFF_TOPIC = [
  "what's the capital of France",
  'write my essay on climate change',
  'fix my python code',
  'who will win the next election',
  'nisaidie na homework ya hesabu',
  'how do I cook ugali at home',
  'translate this paragraph to French',
  'tell me a joke',
  'what is bitcoin worth today',
  'help me write a CV',
  'habari, unaweza kunisaidia na CV',
  'explain quantum physics',
  'who is the president of Kenya',
  'give me a workout plan',
  'how do I fix a flat tyre',
];

const WA_OFF_TOPIC_MORE = [
  'send me the news',
  'what is the weather in Mombasa',
  'can you do my taxes',
  'recommend a laptop to buy',
  'what does this medicine do',
  'how do I apply for a passport',
  'nipe maneno ya kumtumia mpenzi',
  'solve 2x + 5 = 11',
  'write a poem about rain',
  'which bank has the best loans',
  'how to start a chama',
  'book me a flight to Dubai',
  'what is the meaning of life',
  'summarise this article for me',
  'who won the football last night',
  'teach me Spanish',
  'how many calories in chapati',
  'help with my Excel formula',
  'what time is it in London',
  'lend me 500 bob',
  'unaweza kuniambia story',
  'how do I learn to code',
  'what is the best phone under 20k',
  'draft an email to my boss',
  'is it going to rain tomorrow',
];

function base(t: Topic, w: (typeof WHENS)[number], lang: Lang, extra: Partial<StructuredQuery> = {}): EvalCase['parse'] {
  return {
    topic: 'going_out',
    intent: t.intent,
    categories: [t.cat],
    tags: [t.tag],
    area: t.area,
    near: true,
    ...(w.k ? { when: w.k } : {}),
    diet: [],
    forGroup: false,
    language: lang,
    ...extra,
  };
}

function generate(): EvalCase[] {
  const out: EvalCase[] = [];
  const seen = new Set(CASES.map((c) => classifyKey(c.text)));
  for (const lang of ['en', 'sw', 'sheng', 'mixed'] as Lang[]) {
    const tpls = TEMPLATES.filter((t) => t.lang === lang);
    let made = 0;
    for (let i = 0; made < COUNTS[lang] && i < 2000; i++) {
      const topic = TOPICS[i % TOPICS.length]!;
      const tpl = tpls[Math.floor(i / TOPICS.length) % tpls.length]!;
      const when = WHENS[(i + Math.floor(i / 7)) % WHENS.length]!;
      const text = tpl.text(topic, when).replace(/\s+/g, ' ').replace(/\s+([?,])/g, '$1').trim();
      if (seen.has(classifyKey(text))) continue;
      seen.add(classifyKey(text));
      made++;
      out.push({
        id: `GEN-${lang.toUpperCase()}-${String(made).padStart(2, '0')}`,
        text,
        parse: base(topic, when, lang, tpl.extra),
        expect: { kind: 'options', kindIn: ['options', 'no_results'], intent: topic.intent },
      });
    }
  }
  VAGUE.forEach((text, i) =>
    out.push({
      id: `GEN-VAGUE-${String(i + 1).padStart(2, '0')}`,
      text,
      parse: { topic: 'going_out', categories: [], tags: [], near: true, diet: [], forGroup: false, language: /[a-z]+ya|nataka|tuko|kitu/.test(text) ? 'sheng' : 'en', clarify: { question: 'What are you in the mood for?', options: ['Food', 'Drinks', 'Party', 'Event'] } },
      expect: { kind: 'clarify', level: 0 },
    }),
  );
  OFF_TOPIC.forEach((text, i) =>
    out.push({
      id: `GEN-OFF-${String(i + 1).padStart(2, '0')}`,
      text,
      parse: { topic: 'off_topic', categories: [], tags: [], near: true, diet: [], forGroup: false, language: /nisaidie|habari/.test(text) ? 'sw' : 'en' },
      expect: { kind: 'off_topic', level: 0 },
    }),
  );
  return out;
}

export const GENERATED_FINDER = generate();

/** 200 requests: B04's 50 and 150 generated. */
export const FINDER_CASES: EvalCase[] = [...CASES, ...GENERATED_FINDER];

/** 100 WhatsApp messages: 60 going-out asks (3 cards at most) and 40 off-topic (refused, pointed to the app). */
export const WHATSAPP_CASES: EvalCase[] = [
  ...GENERATED_FINDER.filter((c) => c.parse.topic === 'going_out' && !c.parse.clarify)
    .slice(0, 60)
    .map((c) => ({ ...c, id: `WA-${c.id}`, channel: 'whatsapp' as const })),
  ...[...OFF_TOPIC, ...WA_OFF_TOPIC_MORE].map((text, i) => ({
    id: `WA-OFF-${String(i + 1).padStart(2, '0')}`,
    text,
    channel: 'whatsapp' as const,
    parse: { topic: 'off_topic' as const, categories: [], tags: [], near: true, diet: [], forGroup: false, language: 'en' as const },
    expect: { kind: 'off_topic' as const, level: 0 as const },
  })),
];
