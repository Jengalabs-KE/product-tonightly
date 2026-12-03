/**
 * The fact-question set (build plan row pbp11; sections 6b and 6c). 100 made-up questions ("open now?", "parking?",
 * "dress code?", "how much?") over made-up records with filled and empty fields, in English and Swahili. Each case
 * names the field the answer must come from, or "not confirmed" when that field is empty: an empty field is never
 * guessed. The rules that answer these questions come later (pbp78); this file is only the set they are scored on
 * (pass mark: 95% name the right field).
 *
 * Everything is made up: no real venue, person or phone number.
 *
 * Record shape: `Place` in src/types.ts has no field for parking, dress code, wifi or children, so the set keeps its
 * own small record (`FactRecord`) with one entry per fact, each carrying the source label and check date the answer
 * template will quote. When the place record gains these fields, map them one to one.
 */

/** The facts a question can ask about. */
export const FACT_FIELDS = ['hours', 'price', 'parking', 'dressCode', 'ageMin', 'booking', 'wifi', 'kidsWelcome'] as const;
export type FactField = (typeof FACT_FIELDS)[number];

/** The four example kinds from the plan row first, then the other facts the set asks about. */
export const QUESTION_KINDS = ['open-now', 'parking', 'dress-code', 'how-much', 'age', 'booking', 'wifi', 'kids'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export type FactValue = { value: string; source: string; checkedAt: string };

export interface FactRecord {
  id: string;
  name: string;
  kind: 'place' | 'event';
  area: string;
  /** A missing field is an empty field: the answer is "not confirmed". */
  facts: Partial<Record<FactField, FactValue>>;
}

export type FactLang = 'en' | 'sw';

export interface FactCase {
  id: string;
  recordId: string;
  question: string;
  lang: FactLang;
  kind: QuestionKind;
  /** The field the answer comes from, or "not confirmed" when that field is empty on the record. */
  expect: { field: FactField } | 'not confirmed';
}

/** Which field each kind of question is answered from. */
export const KIND_FIELD: Record<QuestionKind, FactField> = {
  'open-now': 'hours',
  parking: 'parking',
  'dress-code': 'dressCode',
  'how-much': 'price',
  age: 'ageMin',
  booking: 'booking',
  wifi: 'wifi',
  kids: 'kidsWelcome',
};

const f = (value: string, source = 'Venue page', checkedAt = '2026-11-28'): FactValue => ({ value, source, checkedAt });

/** Twelve made-up places and events. Some fields are left empty on purpose. */
export const FACT_RECORDS: FactRecord[] = [
  { id: 'fr-01', name: 'Mwangaza Rooftop', kind: 'place', area: 'Westlands', facts: { hours: f('Mon to Sun 16:00 to 01:00'), price: f('About KES 2,500 a person'), parking: f('Basement parking, free for guests'), dressCode: f('Smart casual'), ageMin: f('18 and over'), booking: f('Book on WhatsApp') } },
  { id: 'fr-02', name: 'Baobab Grill House', kind: 'place', area: 'Kilimani', facts: { hours: f('Tue to Sun 12:00 to 23:00'), price: f('About KES 1,800 a person'), kidsWelcome: f('Kids welcome, high chairs'), booking: f('Walk in') } },
  { id: 'fr-03', name: 'Kahawa Corner', kind: 'place', area: 'CBD', facts: { hours: f('Mon to Sat 07:00 to 19:00'), price: f('About KES 600 a person'), wifi: f('Free wifi'), kidsWelcome: f('Kids welcome') } },
  { id: 'fr-04', name: 'Jacaranda Lounge', kind: 'place', area: 'Lavington', facts: { hours: f('Thu to Sat 20:00 to 03:00', 'Instagram post', '2026-11-30'), dressCode: f('No shorts or sandals'), ageMin: f('21 and over'), parking: f('Street parking only') } },
  { id: 'fr-05', name: 'Pwani Seafood Shack', kind: 'place', area: 'Karen', facts: { price: f('About KES 3,000 a person'), parking: f('Large car park'), kidsWelcome: f('Kids welcome, play area') } },
  { id: 'fr-06', name: 'Nyota Karaoke Bar', kind: 'place', area: 'Kileleshwa', facts: { hours: f('Wed to Sun 18:00 to 02:00'), booking: f('Call to book a room'), ageMin: f('18 and over') } },
  { id: 'fr-07', name: 'Savanna Sushi', kind: 'place', area: 'Gigiri', facts: { hours: f('Mon to Sun 12:00 to 22:30'), price: f('About KES 4,000 a person'), dressCode: f('Smart casual'), booking: f('Book on the partner site'), wifi: f('Free wifi') } },
  { id: 'fr-08', name: 'Mtaa Food Court', kind: 'place', area: 'South B', facts: { hours: f('Mon to Sun 10:00 to 22:00'), kidsWelcome: f('Kids welcome') } },
  { id: 'fr-09', name: 'Afro Jazz Night at Kijani Hall', kind: 'event', area: 'Upper Hill', facts: { hours: f('Fri 19:30 to 23:30', 'Ticket page', '2026-12-01'), price: f('KES 1,500 a ticket', 'Ticket page', '2026-12-01'), ageMin: f('18 and over', 'Ticket page', '2026-12-01') } },
  { id: 'fr-10', name: 'Sunday Market at Bustani Yard', kind: 'event', area: 'Runda', facts: { hours: f('Sun 10:00 to 16:00', 'Organiser page', '2026-11-29'), price: f('Free entry', 'Organiser page', '2026-11-29'), parking: f('Parking on the field', 'Organiser page', '2026-11-29'), kidsWelcome: f('Kids welcome', 'Organiser page', '2026-11-29') } },
  { id: 'fr-11', name: 'Neon Comedy Club', kind: 'place', area: 'Westlands', facts: { price: f('KES 1,000 entry'), dressCode: f('Casual') } },
  { id: 'fr-12', name: 'Mlima View Terrace', kind: 'place', area: 'Ngong Road', facts: { hours: f('Mon to Sun 11:00 to 23:00'), parking: f('Valet parking'), wifi: f('Free wifi'), booking: f('Book on WhatsApp') } },
];

/** Two phrasings per kind and language. `{n}` is the record's name. */
const QUESTIONS: Record<QuestionKind, Record<FactLang, [string, string]>> = {
  'open-now': { en: ['Is {n} open now?', 'What time does {n} close tonight?'], sw: ['{n} iko open saa hii?', '{n} inafunga saa ngapi leo?'] },
  parking: { en: ['Is there parking at {n}?', 'Where do I park for {n}?'], sw: ['Kuna parking pale {n}?', 'Naweza kupaki gari wapi kwa {n}?'] },
  'dress-code': { en: ['Is there a dress code at {n}?', 'Can I wear shorts to {n}?'], sw: ['Kuna dress code pale {n}?', 'Nivae nini kwenda {n}?'] },
  'how-much': { en: ['How much is {n}?', 'How much should I budget for {n}?'], sw: ['{n} ni bei gani?', 'Nitatumia pesa ngapi pale {n}?'] },
  age: { en: ['Is {n} 18 and over?', 'Can my 17-year-old come to {n}?'], sw: ['{n} ni ya watu wazima tu?', 'Mtoto wa miaka 17 anaruhusiwa kuingia {n}?'] },
  booking: { en: ['Can I book a table at {n}?', 'Do I need to book {n}?'], sw: ['Naweza kubook meza {n}?', 'Lazima nibook {n} mapema?'] },
  wifi: { en: ['Does {n} have wifi?', 'Can I work from {n}?'], sw: ['{n} ina wifi?', 'Naweza kufanya kazi {n} na laptop?'] },
  kids: { en: ['Can I bring kids to {n}?', 'Is {n} good for children?'], sw: ['Naweza kuleta watoto {n}?', '{n} inafaa kwa watoto?'] },
};

/** Events are asked when they start, not whether they are open. */
const EVENT_OPEN_NOW: Record<FactLang, [string, string]> = { en: ['Is {n} on now?', 'What time does {n} start?'], sw: ['{n} imeanza?', '{n} inaanza saa ngapi?'] };

/**
 * Swahili or English for a record and kind: within each kind, every third record with the field filled and every
 * third with it empty is asked in Swahili, so both languages meet filled and empty fields for every kind.
 */
function langOf(record: FactRecord, kind: QuestionKind): FactLang {
  const field = KIND_FIELD[kind];
  const filled = record.facts[field] !== undefined;
  const group = FACT_RECORDS.filter((r) => (r.facts[field] !== undefined) === filled);
  return group.indexOf(record) % 3 === 1 ? 'sw' : 'en';
}

/**
 * 100 cases: the 12 records in turn, the kind shifting each round so every record meets every kind (96 cases); the
 * last 4 ask the first records again in the other language and wording. The two phrasings alternate. Deterministic,
 * so ids stay stable.
 */
function build(): FactCase[] {
  const out: FactCase[] = [];
  for (let i = 0; out.length < 100; i += 1) {
    const record = FACT_RECORDS[i % FACT_RECORDS.length]!;
    const kind = QUESTION_KINDS[(i + Math.floor(i / FACT_RECORDS.length)) % QUESTION_KINDS.length]!;
    const second = i >= FACT_RECORDS.length * QUESTION_KINDS.length;
    const first: FactLang = langOf(record, kind);
    const lang: FactLang = second ? (first === 'sw' ? 'en' : 'sw') : first;
    const set = kind === 'open-now' && record.kind === 'event' ? EVENT_OPEN_NOW : QUESTIONS[kind];
    const phrasing = set[lang][(Math.floor(i / QUESTION_KINDS.length) + (second ? 1 : 0)) % 2]!;
    const field = KIND_FIELD[kind];
    out.push({
      id: `FACT-${String(out.length + 1).padStart(3, '0')}`,
      recordId: record.id,
      question: phrasing.replace('{n}', record.name),
      lang,
      kind,
      expect: record.facts[field] ? { field } : 'not confirmed',
    });
  }
  return out;
}

export const FACT_SET: FactCase[] = build();

/** The record a case asks about. */
export function recordOf(c: FactCase): FactRecord {
  const r = FACT_RECORDS.find((x) => x.id === c.recordId);
  if (!r) throw new Error(`no record ${c.recordId}`);
  return r;
}

/** The field a case asks about, whether or not it is filled. */
export function fieldOf(c: FactCase): FactField {
  return KIND_FIELD[c.kind];
}
