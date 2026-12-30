import { afterEach, describe, expect, it, vi } from "vitest";
import { findWebLink, TILLY_MAX_LETTERS, TILLY_MAX_LINKS } from "../../../../../../../packages/ui-native/src/v2/tilly";
import { contextFor, askFor } from "../context";
import { accountName, checkedLabel, classifyLink, closedLinkReader, fixtureLinkReader, hostLabel, LINK_CARDS_MAX, linkIn, networkName, wordsWithoutLinks } from "../shared/links";

afterEach(() => vi.restoreAllMocks());

/* ---------------- classifyLink ---------------- */

const WEB = [
  "https://example.com/poster",
  "http://example.com",
  "https://www.lantern-house.example/menu",
  "https://example.co.ke/events?id=1",
  "https://example.com:8443/x",
  "https://xn--80ak6aa92e.com/",
  // look-alikes: the host only ends the same way, or only starts the same way
  "https://instagram.com.example.org/lantern",
  "https://notinstagram.com/lantern",
  "https://tiktok.com.evil.test/@lantern",
  "https://fakex.com/lantern",
  "https://max.com/lantern",
  "https://abt.co/lantern",
  "https://t.co.example.org/abc",
  "https://facebook.com-login.example/",
  "https://example.com/?next=https://instagram.com/lantern",
  "https://example.com/instagram.com/lantern",
];
const SOCIAL = [
  "https://instagram.com/lantern.house/",
  "https://www.instagram.com/p/Cabc123/",
  "https://INSTAGRAM.COM/Lantern",
  "https://m.instagram.com/lantern",
  "https://de.instagram.com/lantern",
  "https://instagr.am/p/abc",
  "https://www.tiktok.com/@lantern/video/123",
  "https://vm.tiktok.com/ZMabc/",
  "https://vt.tiktok.com/ZSabc/",
  "https://www.facebook.com/lanternhouse",
  "https://m.facebook.com/lanternhouse",
  "https://l.facebook.com/l.php?u=abc",
  "https://fb.me/abc",
  "https://fb.watch/abc/",
  "https://x.com/lanternhouse/status/123",
  "https://twitter.com/lantern",
  "https://mobile.twitter.com/lantern",
  "https://www.x.com/lantern",
  "https://t.co/AbCd",
  "https://instagram.com./lantern",
  "https://instagram.com../p/x",
  "https://www.tiktok.com.../@lantern/video/1",
];
const REFUSED = [
  "https://./x",
  "https://.../x",
  "http://user:pass@example.com/",
  "https://user@example.com/",
  "https://:secret@example.com/",
  "http://localhost",
  "http://localhost:3000/x",
  "http://app.localhost/",
  "http://192.168.1.4",
  "http://10.0.0.1/admin",
  "http://172.16.0.9/",
  "http://169.254.169.254/latest/meta-data",
  "http://127.0.0.1:5180/",
  "http://8.8.8.8/",
  "http://2130706433/",
  "http://0x7f.1/",
  "http://[::1]",
  "http://[fe80::1]/",
  "http://[2001:db8::1]/",
  "ftp://files.example.com/x",
  "javascript:alert(1)",
  "file:///etc/passwd",
  "data:text/html,hi",
  "mailto:a@lantern-house.example",
  "http://intranet/",
  "http://printer.local/",
  "http://wiki.internal/page",
  "example.com/no-scheme",
  "//example.com/no-scheme",
  "not a url",
  "",
];

describe("classifyLink", () => {
  it("has at least 20 cases, and every kind", () => {
    expect(WEB.length + SOCIAL.length + REFUSED.length).toBeGreaterThanOrEqual(20);
  });
  it.each(WEB)("web: %s", (u) => expect(classifyLink(u)).toBe("web"));
  it.each(SOCIAL)("social: %s", (u) => expect(classifyLink(u)).toBe("social"));
  it.each(REFUSED)("refused: %j", (u) => expect(classifyLink(u)).toBe("refused"));

  it("look-alike hosts are web, not social", () => {
    expect(classifyLink("https://instagram.com.example.org/lantern")).toBe("web");
    expect(classifyLink("https://notinstagram.com/lantern")).toBe("web");
  });

  it("never calls fetch, whatever it is given", () => {
    const net = vi.spyOn(globalThis, "fetch");
    for (const u of [...WEB, ...SOCIAL, ...REFUSED]) classifyLink(u);
    expect(net).not.toHaveBeenCalled();
  });
});

describe("networkName", () => {
  it("names each network, and nothing else", () => {
    expect(networkName("https://www.instagram.com/lantern")).toBe("Instagram");
    expect(networkName("https://vm.tiktok.com/ZM1/")).toBe("TikTok");
    expect(networkName("https://fb.watch/x/")).toBe("Facebook");
    expect(networkName("https://t.co/x")).toBe("X");
    expect(networkName("https://twitter.com/x")).toBe("X");
    expect(networkName("https://notinstagram.com/x")).toBeNull();
    expect(networkName("not a url")).toBeNull();
  });
});

/* ---------------- accountName ---------------- */

describe("accountName", () => {
  it.each([
    ["https://instagram.com/lantern.house/", "@lantern.house"],
    ["https://www.instagram.com/lantern_house/reel/Cabc/", "@lantern_house"],
    ["https://INSTAGRAM.COM/Lantern", "@Lantern"],
    ["https://www.tiktok.com/@lantern/video/123", "@lantern"],
    ["https://www.facebook.com/lanternhouse", "lanternhouse"],
    ["https://x.com/lanternhouse/status/123", "@lanternhouse"],
    ["https://twitter.com/lantern", "@lantern"],
  ])("a path that plainly has an account: %s", (u, name) => expect(accountName(u)).toBe(name));

  it.each([
    ["https://www.instagram.com/p/Cabc123/", "Instagram"],
    ["https://www.instagram.com/reel/Cabc123/", "Instagram"],
    ["https://www.instagram.com/stories/lantern/3141/", "Instagram"],
    ["https://www.instagram.com/", "Instagram"],
    ["https://instagr.am/p/abc", "Instagram"],
    ["https://instagr.am/lantern", "Instagram"],
    ["https://www.instagram.com/%E2%82%AC/", "Instagram"],
    ["https://www.tiktok.com/t/ZT8abc/", "TikTok"],
    ["https://www.tiktok.com/lantern", "TikTok"],
    ["https://vm.tiktok.com/ZMabc/", "TikTok"],
    ["https://www.facebook.com/100012345678", "Facebook"],
    ["https://www.facebook.com/groups/lanternfans", "Facebook"],
    ["https://www.facebook.com/share/p/abc", "Facebook"],
    ["https://fb.watch/abc/", "Facebook"],
    ["https://fb.me/lanternhouse", "Facebook"],
    ["https://x.com/i/status/123", "X"],
    ["https://x.com/home", "X"],
    ["https://t.co/AbCdEf", "X"],
  ])("no plain account, so the network's name: %s", (u, name) => expect(accountName(u)).toBe(name));

  it("a link that is not social has no account name", () => {
    expect(accountName("https://example.com/lantern")).toBe("");
    expect(accountName("https://notinstagram.com/lantern")).toBe("");
    expect(accountName("not a url")).toBe("");
  });

  it("is made from the path alone: a query or a fragment never reaches the name", () => {
    expect(accountName("https://www.instagram.com/p/Cabc/?caption=Come+to+the+party&igsh=1#frag")).toBe("Instagram");
    expect(accountName("https://www.instagram.com/lantern/?caption=Come+to+the+party")).toBe("@lantern");
  });
});

/* ---------------- finding a link in typed words ---------------- */

describe("linkIn and wordsWithoutLinks", () => {
  it("finds the first http or https address and drops a sentence's closing punctuation", () => {
    expect(linkIn("see https://example.com/x.")).toBe("https://example.com/x");
    expect(linkIn("(https://example.com/x)")).toBe("https://example.com/x");
    expect(linkIn("no link here, example.com")).toBeNull();
    expect(linkIn("ftp://example.com/x")).toBeNull();
    expect(linkIn("")).toBeNull();
  });

  it("text that is not a URL goes on as typed, untouched", () => {
    expect(wordsWithoutLinks("Is there parking?")).toBe("Is there parking?");
    expect(wordsWithoutLinks("  two   spaces  ")).toBe("two   spaces");
    expect(wordsWithoutLinks("   ")).toBeNull();
  });

  it("an address alone leaves nothing to ask", () => {
    expect(wordsWithoutLinks("https://example.com/x")).toBeNull();
    expect(wordsWithoutLinks("  https://www.instagram.com/lantern/ ")).toBeNull();
  });

  it("the words around an address go, the address does not", () => {
    expect(wordsWithoutLinks("is this open on Friday? https://example.com/x")).toBe("is this open on Friday?");
    expect(wordsWithoutLinks("https://example.com/x what time?")).toBe("what time?");
  });

  it("a social or refused address after the first never goes to Tilly either; a second web address stays", () => {
    expect(wordsWithoutLinks("compare https://example.com/a https://www.instagram.com/lantern/ please")).toBe("compare please");
    expect(wordsWithoutLinks("https://example.com/a and https://example.org/b")).toBe("and https://example.org/b");
    expect(wordsWithoutLinks("see https://x.com/lantern/status/1 and http://localhost:3000/x")).toBe("see and");
  });

  it("closing marks are no part of the address, the same ones the kit leaves out", () => {
    for (const text of ["[L]", "<L>", "{L}", "“L”", "‘L’", "L…", "(see L)."]) {
      expect(linkIn(text.replace("L", "https://example.com/x")), text).toBe("https://example.com/x");
    }
    expect(linkIn("(see https://example.com/Jazz_(band))")).toBe("https://example.com/Jazz_(band)");
    expect(linkIn("https://- then https://example.com/x")).toBe("https://example.com/x");
  });

  it("the closing marks leave with the address: marks alone are not words to ask", () => {
    for (const text of ["[L]", "<L>", "“L”", "(L).", "L…"]) expect(wordsWithoutLinks(text.replace("L", "https://example.com/x")), text).toBeNull();
    expect(wordsWithoutLinks("is [https://example.com/x] open?")).toBe("is [ open?");
    expect(wordsWithoutLinks("see https://example.com/x's menu")).toBe("see menu");
    // A later address that was not sent before is still not sent: with its bracket it read as no web page.
    expect(wordsWithoutLinks("https://example.com/a and <https://example.org>")).toBe("and <");
  });
});

/* ---------------- one rule in both files ---------------- */

const X = "https://example.com";
/** Text, and the first address in it. The box (the kit) and the app must both read it so. */
const SAME: ReadonlyArray<[string, string | null]> = [
  [`${X}'s`, X],
  [`${X}’s menu`, X],
  [`${X}:8443's.`, `${X}:8443`],
  [`${X}/joe's`, `${X}/joe's`],
  [`${X}/joe’s.`, `${X}/joe’s`],
  [`${X}/'s`, `${X}/'s`],
  [`${X}?q=ann's`, `${X}?q=ann's`],
  [`看${X}这家好吗`, X],
  [`${X}/menuこんにちは`, `${X}/menu`],
  [`${X}ดีไหม`, X],
  [`${X}/a」很好`, `${X}/a`],
  [`《${X}》`, X],
  [`${X}؟`, X],
  [`${X}، ${X}/b`, X],
  [`${X}।`, X],
  [`${X}។`, X],
  [`${X}(这家)`, X],
  ["https://例子.中国/a 好", "https://例子.中国/a"],
  ["https://www.例子.example", "https://www.例子.example"],
  ["https://😀.example/x", "https://😀.example/x"],
  [`${X}/Jazz_(band)))))`, `${X}/Jazz_(band)`],
  ["https://- https://@", null],
  [`${X}/a/菜单`, `${X}/a/菜单`],
  [`${X}/a?q=寿司`, `${X}/a?q=寿司`],
  [`${X}/a-ดี ${X}`, `${X}/a-ดี`],
  [`${X}/a_はい`, `${X}/a_はい`],
  [`${X}/菜单/2`, `${X}/菜单/2`],
  [`${X}/菜单?x=1`, `${X}/菜单?x=1`],
  [`${X}/这家好吗`, `${X}/`],
  [`${X}/a/这家好吗`, `${X}/a/这家好吗`],
  ["https://shop店.example/a 好", "https://shop店.example/a"],
  ["https://ร้านcafe.example", "https://ร้านcafe.example"],
  ["https://-x.example/a", "https://-x.example/a"],
  ["https://@x.example", "https://@x.example"],
  ["https://-@ https://@-.", null],
  ["no address", null],
];

describe("the box and the app read an address the same way", () => {
  it.each(SAME)("%s", (text, url) => {
    expect(findWebLink(text)).toBe(url);
    expect(linkIn(text)).toBe(url);
  });

  it("with the same number of cards, and the same letters as the Ask", () => {
    expect(LINK_CARDS_MAX).toBe(TILLY_MAX_LINKS);
    expect(askFor(contextFor("activity"), "a".repeat(999)).text).toHaveLength(TILLY_MAX_LETTERS);
  });
});

describe("scripts without spaces, and addresses with no words", () => {
  it("the question after an address is asked", () => {
    expect(wordsWithoutLinks("https://example.com/a这家好吗")).toBe("这家好吗");
    expect(wordsWithoutLinks("「https://example.com/a」")).toBeNull();
  });

  it("only addresses: nothing is asked for the ones with a card, the others stay words", () => {
    expect(wordsWithoutLinks("https://a.example https://b.example")).toBeNull();
    expect(wordsWithoutLinks("(https://a.example), https://b.example/x.\nhttps://c.example")).toBeNull();
    expect(wordsWithoutLinks("https://a.example https://b.example https://c.example https://d.example")).toBe("https://d.example");
    expect(wordsWithoutLinks("see https://a.example https://b.example")).toBe("see https://b.example");
  });
});

describe("raw letters in an address: what is left to ask", () => {
  it("nothing of the address is asked, a social or private one too", () => {
    for (const url of ["https://instagram.com/p/菜单", "http://192.168.1.4/a/?q=寿司", "https://shop店.localhost/x", "https://-x.example/a", "https://@x.example"]) {
      expect(wordsWithoutLinks(url), url).toBeNull();
      expect(wordsWithoutLinks(`open today? ${url}`), url).toBe("open today?");
    }
  });
});

/*
 * Made-up texts from a fixed start: words in several scripts, marks, emoji and one to three addresses, with and
 * without spaces. The measure is the rule the app had before this box: a run of letters up to a space, less its
 * closing marks. Where that rule reads an address whole, this one must too.
 */
describe("mixed texts", () => {
  const WORDS = ["table", "for six?", "这家好吗", "こんにちは", "ดีไหม", "مرحبا", "नमस्ते", "привет", "ρε", "אוכל", "맛집", "😀", "'s"];
  const MARKS = [".", ",", "?", "!", "(", ")", "“", "”", "「", "」", "。", "，", "؟", "।"];
  const RAW = ["菜单", "メニュー", "รายการ", "寿司"];
  const open = ["https://lantern.example", "https://www.rooftop.example"];
  const held = ["https://instagram.com", "http://192.168.1.4", "https://intranet.local"];
  type Made = { url: string; raw: string[]; held: boolean };

  function maker(seed: number) {
    let state = seed;
    const below = (n: number) => {
      // A small fixed generator, so every run makes the same texts.
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return Math.floor((state / 4294967296) * n);
    };
    const pick = <T,>(list: readonly T[]) => list[below(list.length)]!;
    const address = (): Made => {
      const isHeld = below(3) === 0;
      const host = pick(isHeld ? held : open);
      const raw = pick(RAW);
      const kind = below(8);
      const url = [
        `${host}/a`,
        host,
        `${host}/a/${raw}`,
        `${host}/a?q=${raw}`,
        `${host}/a-${raw}`,
        `${host}/a_${raw}`,
        `${host}/${raw}/2`,
        // Raw letters in the host, before its first dot.
        host.replace(/:\/\/(www\.)?/, `://ab${raw}`),
      ][kind]!;
      return { url, raw: url.includes(raw) ? [raw] : [], held: isHeld };
    };
    return () => {
      const made = Array.from({ length: 1 + below(3) }, address);
      let text = "";
      for (const a of made) {
        for (let i = below(3); i > 0; i--) text += pick(below(3) === 0 ? MARKS : WORDS) + (below(2) ? " " : "");
        text += a.url;
        if (below(3) === 0) text += pick(MARKS);
        if (below(3) > 0) text += " ";
      }
      if (below(2)) text += pick(WORDS);
      return { text, made };
    };
  }

  const before = (text: string): string | null => {
    const found = /\bhttps?:\/\/\S+/i.exec(text);
    if (!found) return null;
    let url = found[0];
    while (/[.,;:!?'"]$/.test(url) || (url.endsWith(")") && !url.includes("("))) url = url.slice(0, -1);
    return url;
  };

  it("an address the old rule read whole is read whole, by the box and the app, and none of it is asked", () => {
    const next = maker(20261222);
    const cut: string[] = [];
    const differ: string[] = [];
    const asked: string[] = [];
    let whole = 0;
    let heldBack = 0;
    for (let i = 0; i < 20_000; i++) {
      const { text, made } = next();
      const first = made[0]!;
      if (findWebLink(text) !== linkIn(text)) differ.push(text);
      if (before(text) !== first.url) continue;
      whole++;
      if (linkIn(text) !== first.url) cut.push(text);
      // Its raw letters are its own: the words around it are in other letters or in other places.
      if (first.held && first.raw.length && made.length === 1) {
        heldBack++;
        if ((wordsWithoutLinks(text) ?? "").includes(first.raw[0]!)) asked.push(text);
      }
    }
    expect({ cut: cut.slice(0, 3), differ: differ.slice(0, 3), asked: asked.slice(0, 3) }).toEqual({ cut: [], differ: [], asked: [] });
    // The texts do reach the cases.
    expect(whole).toBeGreaterThan(5_000);
    expect(heldBack).toBeGreaterThan(200);
  });
});

/* ---------------- the readers ---------------- */

describe("fixtureLinkReader", () => {
  const NOW = Date.parse("2026-12-04T11:05:00Z");
  const reader = fixtureLinkReader({ now: () => NOW });

  it("reads a venue page and a ticket page: a title, the source host, and when it was checked", async () => {
    expect(await reader.read("https://www.lantern-house.example/menu")).toEqual({ status: "read", title: "Lantern House, Westlands", source: "lantern-house.example", checkedAt: "2026-12-04T11:05:00.000Z" });
    expect(await reader.read("https://tickets.example/jazz")).toMatchObject({ status: "read", source: "tickets.example" });
  });

  it("refuses a login page and a page it has no entry for, with no reason", async () => {
    expect(await reader.read("https://members.example/login")).toEqual({ status: "refused" });
    expect(await reader.read("https://example.com/poster")).toEqual({ status: "refused" });
  });

  it("calls no network", async () => {
    const net = vi.spyOn(globalThis, "fetch");
    await reader.read("https://lantern-house.example/");
    expect(net).not.toHaveBeenCalled();
  });

  it("the closed reader opens nothing: every page is refused", async () => {
    expect(await closedLinkReader.read("https://lantern-house.example/")).toEqual({ status: "refused" });
  });
});

describe("labels", () => {
  it("the host has no www.", () => {
    expect(hostLabel("https://www.lantern-house.example/menu")).toBe("lantern-house.example");
    expect(hostLabel("not a url")).toBe("");
  });

  it("the check time is in Nairobi time, today or dated", () => {
    const now = Date.parse("2026-12-04T11:05:00Z");
    expect(checkedLabel("2026-12-04T11:05:00.000Z", now)).toBe("Checked today at 14:05");
    expect(checkedLabel("2026-12-03T08:30:00.000Z", now)).toBe("Checked 3 Dec at 11:30");
    expect(checkedLabel("nonsense", now)).toBe("Check time unknown");
  });
});
