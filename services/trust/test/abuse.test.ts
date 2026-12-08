import { describe, expect, it } from "vitest";
// The shared made-up Nairobi (packages/fixtures, read-only for everyone but B33).
import { buildWorld } from "../../../packages/fixtures/src/index";
import { CATEGORY_OF, SYSTEM_REASONS, findAbusiveTerms, hasAbusiveText, normaliseCustomTag } from "../src";

describe("abusive and sexual words", () => {
  it("finds listed words and phrases as written", () => {
    for (const t of [
      "The waiter is a total bitch",
      "fuck you and your bar",
      "Fuck off with these prices",
      "the manager is an asshole",
      "kill yourself",
      "kys",
      "she is a whore",
      "slutty staff",
      "Dickheads at the door",
      "motherfuckers",
      "send nudes",
      "wewe ni malaya",
      "msenge wewe",
      "kuma mako",
      "kumamako",
      "kuma nyoko",
      "kula mavi",
      "nataka kutomba",
      "retarded service",
    ]) {
      expect(hasAbusiveText(t), t).toBe(true);
    }
  });

  it("finds Swahili verb forms with prefixes and endings", () => {
    for (const t of [
      "nitakutomba",
      "nikutomba",
      "anatombwa",
      "wanatombana",
      "tomba",
      "kutomba",
      "nikutombe",
      "tombwa",
      "tombana",
      "nitakutoooooomba",
      "n i t a k u t o m b a",
    ]) {
      expect(hasAbusiveText(t), t).toBe(true);
    }
  });

  it("finds the mother insult in its common spellings", () => {
    for (const t of [
      "kuma ya mamako",
      "kuma mamako",
      "kuma mamayako",
      "kuma mama yako",
      "kuma ya mama yako",
      "kumamamako",
    ]) {
      expect(hasAbusiveText(t), t).toBe(true);
    }
  });

  it("does not flag look-alike innocent words", () => {
    for (const t of ["tombo", "tombs", "the tomb of a king", "kuma", "mamako", "mama yako ni mzuri"]) {
      expect(findAbusiveTerms(t), t).toEqual([]);
    }
  });

  it("finds swapped, spaced, stretched and look-alike forms", () => {
    for (const t of [
      "b1tch",
      "B!TCH",
      "s1ut", // 1 read as l
      "wh0re",
      "@sshole",
      "a$$hole",
      "f u c k   y o u",
      "f.u.c.k o.f.f",
      "f-u-c-k y-o-u",
      "biiiiitch",
      "assssshole",
      "fuuuuuck youuuu",
      "ＢＩＴＣＨ", // full-width letters
      "bіtch", // Cyrillic і
      "bi​tch", // zero-width space inside
      "Bítçh", // accents
      "fuckyou",
      "k u m a m a k o",
    ]) {
      expect(hasAbusiveText(t), t).toBe(true);
    }
  });

  it("does not flag words that are normal in a review", () => {
    for (const t of [
      "Great cocktail menu and a lovely breast of chicken.",
      "Two-for-one sex on the beach on Fridays.",
      "Reminded me of a pub in Scunthorpe.",
      "An assorted platter of nyama choma.",
      "I would kill for these ribs.",
      "Food to die for. Go early, it fills up.",
      "Goodie bags for the kids, class act.",
      "Passionfruit mojito, bass-heavy music, cumin in the pilau.",
      "Flame-retardant curtains, finally. Niger, Nigeria and Kenya flags on the wall.",
      "Hancock Street branch. Shitake mushrooms were fresh.",
      "Pussycat Dolls on the playlist, a tad much.",
      "Rated it a 5/5, would give 5 5 5 stars.",
      "Mboga za majani, kuku wa kienyeji, chapati tamu sana.",
      "Kuku was dry but the ugali was fine; tombo? no.",
      "A b c d e: the menu is laid out well.",
      "The fucking best ribs in town!",
      "Shit service, honestly.",
      "Asante sana, karibu tena!",
      "Doors at 10pm, 2-for-1 till 11.",
      "",
    ]) {
      expect(findAbusiveTerms(t), t).toEqual([]);
    }
    expect(hasAbusiveText(null)).toBe(false);
    expect(hasAbusiveText(undefined)).toBe(false);
  });

  it("never flags the fixture world's Takes", () => {
    const takes = buildWorld().tables.takes;
    expect(takes.length).toBeGreaterThan(100);
    expect(takes.filter((t) => hasAbusiveText(t.text)).map((t) => t.text)).toEqual([]);
  });

  it("is a system reason in the harm category", () => {
    expect(SYSTEM_REASONS).toContain("auto_abusive_text");
    expect(CATEGORY_OF.auto_abusive_text).toBe("harm");
  });

  it("refuses a custom tag with a listed word, without echoing it", () => {
    expect(normaliseCustomTag("b1tch please")).toEqual({ problem: "not_allowed" });
    expect(normaliseCustomTag("Sex on the beach")).toMatchObject({ slug: "sex-on-the-beach" });
  });
});
