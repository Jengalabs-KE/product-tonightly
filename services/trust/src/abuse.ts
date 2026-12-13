/**
 * Abusive and sexual words in Takes, comments, custom tags and dish names (Apple guideline 1.2;
 * docs/legal/04-community-rules.md). A Take or comment with a listed word is hidden until a person
 * checks it, like a phone number; a tag or dish name with one is refused.
 *
 * The list is short on purpose: slurs, explicit sexual words and direct abuse, in English and in
 * common Swahili and Sheng. Plain swearing in a review ("the ribs were f***ing good") is not on it,
 * and neither is any word that is normal in a review of a bar or restaurant ("cocktail", "breast of
 * chicken", "sex on the beach", "assorted"). Words match whole, after the text is folded: case,
 * accents, look-alike letters, digit and symbol swaps ("sh1t", "@ss"), spaced-out letters
 * ("f u c k") and stretched letters ("biiitch").
 *
 * Never log the text or the words found, and never show them in a notice or an error.
 */

/** A word, and the same word with each of the given endings. */
function w(base: string, ...endings: string[]): string[] {
  return ["", ...endings].map((e) => base + e);
}

/** One entry per word or phrase. Phrases are matched word by word, and also written as one word. */
const TERMS: readonly string[] = [
  // Slurs.
  ...w("nigger", "s"),
  ...w("nigga", "s", "z"),
  ...w("faggot", "s"),
  ...w("retard", "s", "ed"),
  "tranny",
  "trannies",
  ...w("wetback", "s"),
  ...w("msenge"), // Sheng: homophobic slur
  ...w("wasenge"),
  ...w("malaya"), // Swahili: whore, as an insult
  ...w("kahaba"),
  // Explicit sexual words.
  ...w("cunt", "s"),
  "pussy",
  "pussies",
  ...w("whore", "s"),
  ...w("slut", "s", "ty"),
  ...w("blowjob", "s"),
  ...w("handjob", "s"),
  ...w("rimjob", "s"),
  ...w("cumshot", "s"),
  "send nudes",
  // Swahili "tomba" (to have sex, vulgar) is matched as a stem in STEMS below.
  "mboro", // Swahili: penis (vulgar)
  "mboo",
  // Direct abuse.
  ...w("motherfucker", "s"),
  ...w("fucker", "s"),
  "fuckface",
  "fuckhead",
  "fuck you",
  "fuck u",
  "fuck off",
  "fuck yourself",
  ...w("asshole", "s"),
  ...w("arsehole", "s"),
  ...w("dickhead", "s"),
  ...w("bitch", "es", "y"),
  "kill yourself",
  "kill yourselves",
  "kill urself",
  "kys",
  "go die",
  "suck my dick",
  "eat shit",
  "kuma yako", // Swahili and Sheng: insults about someone's mother
  "kuma mako",
  "kuma nyoko",
  "kuma ya mama",
  "kuma mamako",
  "kuma mamayako",
  "kuma mama yako",
  "kuma ya mamako",
  "kuma ya mamayako",
  "kuma ya mama yako",
  "kula mavi",
];

/**
 * Swahili builds verbs with prefixes (subject, tense, object) and endings, so a vulgar root is
 * matched as a stem, not as fixed forms. Every group is optional and of bounded length, with no
 * nested repeats, so matching stays linear. The Swahili and Sheng forms still want a native
 * speaker's check.
 */
const STEMS: readonly RegExp[] = [
  /^(ni|u|a|tu|m|wa|ku)?(na|li|ta|me|ki)?(ku|ni|m|wa|tu|ji)?tomb(a|wa|ana|eni|e)$/,
];

/** Letters from other scripts that look like Latin ones. */
const LOOKALIKE: Record<string, string> = {
  а: "a", в: "b", е: "e", ё: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", у: "y", х: "x",
  і: "i", ї: "i", ј: "j", ѕ: "s", ԁ: "d", ɡ: "g",
  α: "a", β: "b", ε: "e", η: "n", ι: "i", κ: "k", ν: "v", ο: "o", ρ: "p", τ: "t", υ: "u", χ: "x",
};

/** Digits and symbols used for letters, when they sit in a word. */
const SWAP_I: Record<string, string> = {
  "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g",
  "@": "a", $: "s", "!": "i", "|": "i", "+": "t", "€": "e",
};
/** The same, reading "1" and "|" as "l" ("s1ut"). */
const SWAP_L: Record<string, string> = { ...SWAP_I, "1": "l", "|": "l" };

/** Invisible characters dropped before matching: soft hyphen, zero-width spaces and joiners. */
const INVISIBLE: readonly (readonly [number, number])[] = [
  [0xad, 0xad],
  [0x34f, 0x34f],
  [0x180e, 0x180e],
  [0x200b, 0x200f],
  [0x2060, 0x2064],
  [0xfeff, 0xfeff],
];
function invisible(ch: string): boolean {
  const cp = ch.codePointAt(0)!;
  return INVISIBLE.some(([lo, hi]) => cp >= lo && cp <= hi);
}

/** Phrases whose one-word form is too close to a normal word ("godie"). */
const NOT_JOINED = new Set(["go die"]);

interface Entry {
  key: string;
  words: string[];
}

const ENTRIES: readonly Entry[] = TERMS.flatMap((t) => {
  const words = t.split(" ");
  const out: Entry[] = [{ key: t, words }];
  if (words.length > 1 && !NOT_JOINED.has(t)) out.push({ key: t, words: [words.join("")] });
  return out;
});

function squeeze(s: string): string {
  return s.replace(/(.)\1+/g, "$1");
}

/**
 * A word of the text is a listed word: the same, or the same once stretched letters are cut. Only a
 * run of three or more counts as stretching, so "goodie" is never read as "go die".
 */
function same(token: string, word: string): boolean {
  if (token === word) return true;
  return /(.)\1\1/.test(token) && squeeze(token) === squeeze(word);
}

function fold(text: string): string {
  const s = text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  let out = "";
  for (const ch of s) if (!invisible(ch)) out += LOOKALIKE[ch] ?? ch;
  return out;
}

interface Token {
  t: string;
  /** One character long. */
  single: boolean;
  /** One real letter (not a swapped digit or symbol). */
  letter: boolean;
}

/** The words of a folded text. An empty string marks a break (a number, say). */
function words(folded: string, swap: Record<string, string>): string[] {
  const toks: Token[] = [];
  for (const raw of folded.split(/[^a-z0-9@$!|+€]+/)) {
    const c = raw.replace(/^[!|+]+|[!|+]+$/g, "");
    if (!c) continue;
    if (/[a-z]/.test(c)) {
      let t = "";
      for (const ch of c) t += swap[ch] ?? ch;
      toks.push({ t, single: t.length === 1, letter: c.length === 1 });
    } else if (c.length === 1 && swap[c]) {
      toks.push({ t: swap[c]!, single: true, letter: false });
    } else {
      toks.push({ t: "", single: false, letter: false });
    }
  }
  // Spaced-out letters ("f u c k", "f.u.c.k") become one word: three or more single characters in a
  // row, starting and ending with a real letter ("a 5/5" stays as it is).
  const out: string[] = [];
  for (let i = 0; i < toks.length; ) {
    if (!toks[i]!.single) {
      out.push(toks[i]!.t);
      i++;
      continue;
    }
    let j = i;
    while (j < toks.length && toks[j]!.single) j++;
    let a = i;
    let b = j;
    while (a < b && !toks[a]!.letter) a++;
    while (b > a && !toks[b - 1]!.letter) b--;
    for (let k = i; k < a; k++) out.push("");
    if (b - a >= 3) out.push(toks.slice(a, b).map((x) => x.t).join(""));
    else for (let k = a; k < b; k++) out.push(toks[k]!.letter ? toks[k]!.t : "");
    for (let k = b; k < j; k++) out.push("");
    i = j;
  }
  return out;
}

function scan(tokens: string[], found: Set<string>): void {
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok) continue;
    const cut = /(.)\1\1/.test(tok) ? squeeze(tok) : tok;
    STEMS.forEach((re, n) => {
      if (re.test(tok) || re.test(cut)) found.add(`stem${n}`);
    });
    for (const e of ENTRIES) {
      if (found.has(e.key) || i + e.words.length > tokens.length) continue;
      if (e.words.every((wd, k) => same(tokens[i + k]!, wd))) found.add(e.key);
    }
  }
}

/**
 * The listed words and phrases found in a text. For tests and for counting only: never log them,
 * store them, or show them to anyone.
 */
export function findAbusiveTerms(text: string | null | undefined): string[] {
  if (!text) return [];
  const folded = fold(text);
  const found = new Set<string>();
  scan(words(folded, SWAP_I), found);
  if (/[1|]/.test(folded)) scan(words(folded, SWAP_L), found);
  return [...found];
}

/** True when the text holds a listed abusive or sexual word or phrase. */
export function hasAbusiveText(text: string | null | undefined): boolean {
  return findAbusiveTerms(text).length > 0;
}
