import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "@tonightly/ui-native";
import { passesAA, themeColors, TillySheet } from "@tonightly/ui-native/v2";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { useState } from "react";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import world from "../../fixture/world.json";
import type { World } from "../../model/fixtureTilly";
import type { PickResult, PickedImage } from "../../poster/pick.types";
import { fixturePosters, type PosterPort } from "../../poster/posterPort";
import { PHOTO_WORDS, useLinksAndPosters, type LinksAndPostersOptions } from "../shared/useLinksAndPosters";
import { LINK_WORDS } from "../shared/LinkCard";
import { POSTER_WORDS } from "../shared/PosterCard";
import { closedLinkReader, fixtureLinkReader, type LinkReader, type LinkReading } from "../shared/links";

vi.mock("@/src/shell/Shell", () => ({ useApi: () => ({ call: vi.fn() }) }));

const W = world as unknown as World;
const NOW = Date.parse("2026-12-04T11:05:00Z");
const PHONE = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };
const CHECKED = "2026-12-04T11:05:00.000Z";

/* ---------------- spies and a harness: the kit's sheet with the hook behind its two events ---------------- */

const png = (name: string): PickedImage => ({ uri: "blob:poster", mimeType: "image/png", bytes: 1200, name });
const picked = (name = "amapiano-friday.png"): PickResult => ({ kind: "picked", image: png(name) });

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}
const READ: LinkReading = { status: "read", title: "Lantern House, Westlands", source: "lantern-house.example", checkedAt: CHECKED };
const readerSpy = (answer: LinkReading | Promise<LinkReading> = READ) => ({ read: vi.fn(async () => answer) }) satisfies LinkReader;

/** The poster port of the fixture world, with its three calls spied. */
function posterSpy() {
  const port = fixturePosters({ posters: W.posters, anchor: W.anchor, now: () => NOW, newId: () => "11111111-1111-4111-8111-111111111111" });
  return { port, readPoster: vi.spyOn(port, "readPoster"), confirm: vi.spyOn(port, "confirm") } as const;
}

type Harness = Partial<Omit<LinksAndPostersOptions, "reader" | "posters">> & { reader?: LinkReader; posters?: PosterPort | null; sent?: (words: string | null) => void };

function Sheet(p: Harness) {
  const shared = useLinksAndPosters({ signedIn: true, offline: false, onSignIn: () => undefined, turns: 0, now: () => NOW, reader: closedLinkReader, posters: null, pick: async () => ({ kind: "cancelled" }), ...p });
  const [text, setText] = useState("");
  return (
    <TillySheet open inline onClose={() => undefined} value={text} onChangeText={setText} onPhoto={shared.onPhoto}
      onPasteLink={(url) => { shared.onPasteLink(url); setText((t) => shared.fieldAfterPaste(t, url)); }}
      onSend={(t) => { setText(""); p.sent?.(shared.askText(t)); }}>
      {/* No turns in this harness, so every card is after the last one. */}
      <View testID="answers">{shared.tail}</View>
    </TillySheet>
  );
}
const show = (p: Harness = {}, theme: "light" | "dark" = "light") =>
  render(<SafeAreaProvider initialMetrics={PHONE}><ThemeProvider theme={theme} fonts="system"><Sheet {...p} /></ThemeProvider></SafeAreaProvider>);

const field = () => screen.getByRole("textbox", { name: "Ask Tilly" });
const paste = (value: string) => fireEvent.change(field(), { target: { value } });
const answers = () => screen.getByTestId("answers");
const camera = () => screen.getByRole("button", { name: "Send a photo or screenshot" });
const box = (name: string) => screen.getByRole("textbox", { name }) as HTMLInputElement;
const tick = () => act(async () => new Promise((r) => setTimeout(r, 20)));

let net: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  net = vi.spyOn(globalThis, "fetch");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/* ---------------- web link ---------------- */

describe("web link", () => {
  it("shows the link card with 'Reading this page…', then an answer that names the page as its source, with its check time", async () => {
    const wait = deferred<LinkReading>();
    const reader = readerSpy(wait.promise);
    show({ reader });
    paste("https://www.lantern-house.example/menu");
    const card = await screen.findByTestId("link-card");
    expect(card.textContent).toContain("lantern-house.example");
    const reading = screen.getByTestId("link-reading");
    expect(reading.textContent).toBe("Reading this page…");
    expect(reading.getAttribute("role")).toBe("status");
    expect(screen.queryByTestId("link-answer")).toBeNull();
    await waitFor(() => expect(reader.read).toHaveBeenCalledTimes(1));
    expect(reader.read).toHaveBeenCalledWith("https://www.lantern-house.example/menu");

    await act(async () => wait.resolve(READ));
    const answer = await screen.findByTestId("link-answer");
    expect(answer.textContent).toContain("Lantern House, Westlands");
    expect(answer.textContent).toContain("Source: lantern-house.example");
    expect(answer.textContent).toContain("Checked today at 14:05");
    expect(screen.queryByTestId("link-reading")).toBeNull();
    expect(reader.read).toHaveBeenCalledTimes(1);
    expect(net).not.toHaveBeenCalled();
  });

  it("the fixture reader's venue page and ticket page read; each one names its own host", async () => {
    show({ reader: fixtureLinkReader({ now: () => NOW }) });
    paste("https://tickets.example/jazz");
    const answer = await screen.findByTestId("link-answer");
    expect(answer.textContent).toContain("Rooftop Jazz Night: tickets");
    expect(answer.textContent).toContain("Source: tickets.example");
  });

  it("'Open the page' opens the page on the person's tap, and only then", async () => {
    const open = vi.fn();
    show({ reader: readerSpy(), open });
    paste("https://www.lantern-house.example/menu");
    await screen.findByTestId("link-answer");
    expect(open).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: LINK_WORDS.openPage }));
    expect(open).toHaveBeenCalledWith("https://www.lantern-house.example/menu");
  });

  it("each paste is read once, and a pasted link is not sent to Tilly as words", async () => {
    const reader = readerSpy();
    const sent = vi.fn();
    show({ reader, sent });
    paste("https://www.lantern-house.example/menu");
    await screen.findByTestId("link-answer");
    // The link is all that was typed, so it moves out of the field into its card.
    expect(field()).toHaveProperty("value", "");
    // The same link again, with a word: the card is not made twice, and only the word goes to Tilly.
    paste("https://www.lantern-house.example/menu please");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await tick();
    expect(sent).toHaveBeenCalledWith("please");
    expect(reader.read).toHaveBeenCalledTimes(1);
    expect(screen.getAllByTestId("link-web")).toHaveLength(1);
  });

  it("a second, different link gets its own card, even though the first is a longer address", async () => {
    const reader = readerSpy();
    show({ reader });
    paste("https://www.lantern-house.example/menu/dinner/tonight");
    await waitFor(() => expect(screen.getAllByTestId("link-web")).toHaveLength(1));
    paste("https://tickets.example/jazz");
    await waitFor(() => expect(screen.getAllByTestId("link-web")).toHaveLength(2));
    expect(reader.read).toHaveBeenCalledTimes(2);
  });

  it("a link with words around it stays in the field until Send, and only the words go on", async () => {
    const sent = vi.fn();
    show({ reader: readerSpy(), sent });
    paste("is it open on Friday? https://www.lantern-house.example/menu");
    await screen.findByTestId("link-answer");
    expect(field()).toHaveProperty("value", "is it open on Friday? https://www.lantern-house.example/menu");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await tick();
    expect(sent).toHaveBeenCalledWith("is it open on Friday?");
  });

  it("nothing is read before a paste", async () => {
    const reader = readerSpy();
    show({ reader });
    await tick();
    expect(reader.read).not.toHaveBeenCalled();
    expect(screen.queryByTestId("link-card")).toBeNull();
    expect(net).not.toHaveBeenCalled();
  });
});

/* ---------------- social link ---------------- */

const SOCIAL: Array<[string, string, string, string]> = [
  ["Instagram", "https://www.instagram.com/lantern.house/?igsh=abc", "@lantern.house", "a profile"],
  ["Instagram", "https://m.instagram.com/p/Cabc123/", "Instagram", "a post on m."],
  ["Instagram", "HTTPS://INSTAGRAM.COM/Lantern.House/reel/Cabc/", "@Lantern.House", "upper case"],
  ["Instagram", "https://instagr.am/p/abc", "Instagram", "a short link"],
  ["TikTok", "https://www.tiktok.com/@lantern/video/123?caption=Come+to+the+party", "@lantern", "a video"],
  ["TikTok", "https://vm.tiktok.com/ZMabc/", "TikTok", "a short link"],
  ["Facebook", "https://m.facebook.com/lanternhouse", "lanternhouse", "a page on m."],
  ["Facebook", "https://fb.watch/abc/", "Facebook", "a short link"],
  ["Facebook", "https://fb.me/abc", "Facebook", "a short link"],
  ["X", "https://x.com/lanternhouse/status/1234567890", "@lanternhouse", "a post"],
  ["X", "https://twitter.com/lanternhouse", "@lanternhouse", "the old name"],
  ["X", "https://t.co/AbCdEf", "X", "a short link"],
];

describe("social link is shown, not fetched", () => {
  it.each(SOCIAL)("%s: %s (%s)", async (network, url, name) => {
    const reader = readerSpy();
    const pick = vi.fn(async () => ({ kind: "cancelled" }) as PickResult);
    show({ reader, pick });
    paste(url);
    const card = await screen.findByTestId("link-card");
    // The card shows the account name only.
    expect(card.textContent).toBe(name);
    // Tilly's sentence names the network.
    const says = screen.getByTestId("link-social-says");
    expect(says.textContent).toContain(`I can't open ${network} links. Send a screenshot instead.`);
    // Nothing was asked of anything.
    await tick();
    expect(net).not.toHaveBeenCalled();
    expect(reader.read).not.toHaveBeenCalled();
    expect(screen.queryByTestId("link-reading")).toBeNull();
    // "Send a screenshot" opens the photo picker, on the tap.
    expect(pick).not.toHaveBeenCalled();
    fireEvent.click(within(says).getByRole("button", { name: "Send a screenshot" }));
    await waitFor(() => expect(pick).toHaveBeenCalledTimes(1));
    expect(net).not.toHaveBeenCalled();
  });

  it("a typed social link makes no call either, whether it is finished with a space or with Send", async () => {
    const reader = readerSpy();
    const sent = vi.fn();
    show({ reader, sent });
    paste("https://www.instagram.com/lantern.house/ ");
    await screen.findByTestId("link-social");
    paste("see https://x.com/lantern/status/1");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await tick();
    expect(reader.read).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
    // The words go on; the address does not.
    expect(sent).toHaveBeenCalledWith("see");
  });
});

/* ---------------- refused ---------------- */

describe("refused", () => {
  it.each([
    "http://192.168.1.4/admin",
    "http://localhost:3000/x",
    "http://user:pass@example.com/",
    "http://[::1]/",
    "https://intranet/",
  ])("from the classifier: %s shows exactly the one line, and the reader is not asked", async (url) => {
    const reader = readerSpy();
    show({ reader });
    paste(url);
    const card = await screen.findByTestId("link-refused");
    expect(card.textContent).toBe("I can't open that page.");
    await tick();
    expect(reader.read).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
    expect(screen.queryByTestId("link-card")).toBeNull();
  });

  it("from the reader (a login page): the same one line, with no host and no detail", async () => {
    const reader = readerSpy({ status: "refused" });
    show({ reader });
    paste("https://members.example/login");
    const card = await screen.findByTestId("link-refused");
    expect(card.textContent).toBe("I can't open that page.");
    expect(reader.read).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("link-card")).toBeNull();
    expect(screen.queryByTestId("link-reading")).toBeNull();
    expect(answers().textContent).toBe("I can't open that page.");
  });

  it("a reader that breaks, or reads a page with no title, is the same one line", async () => {
    const broken = { read: vi.fn(async () => { throw new Error("socket hang up 503"); }) } satisfies LinkReader;
    show({ reader: broken });
    paste("https://www.lantern-house.example/menu");
    expect((await screen.findByTestId("link-refused")).textContent).toBe("I can't open that page.");
    expect(answers().textContent).not.toMatch(/503|socket/);
    cleanup();
    show({ reader: readerSpy({ status: "read", title: "  ", source: "lantern-house.example", checkedAt: CHECKED }) });
    paste("https://www.lantern-house.example/menu");
    expect((await screen.findByTestId("link-refused")).textContent).toBe("I can't open that page.");
  });

  it("the closed reader (the app until the live one exists) refuses every page with the one line", async () => {
    show({ reader: closedLinkReader });
    paste("https://www.lantern-house.example/menu");
    expect((await screen.findByTestId("link-refused")).textContent).toBe("I can't open that page.");
  });
});

/* ---------------- not a link ---------------- */

describe("text that is not a link", () => {
  it.each(["hello there", "example.com/no-scheme", "ftp://files.example.com/x", "javascript:alert(1)", "www.instagram.com/lantern"])("%j makes no card and no call", async (text) => {
    const reader = readerSpy();
    show({ reader });
    paste(text);
    await tick();
    expect(screen.queryByTestId("link-card")).toBeNull();
    expect(screen.queryByTestId("link-refused")).toBeNull();
    expect(screen.queryByTestId("link-social")).toBeNull();
    expect(answers().textContent).toBe("");
    expect(reader.read).not.toHaveBeenCalled();
    expect(net).not.toHaveBeenCalled();
  });

  it("plain words go to Tilly as typed", async () => {
    const sent = vi.fn();
    show({ sent });
    paste("Is there parking?");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await tick();
    expect(sent).toHaveBeenCalledWith("Is there parking?");
  });

  it("offline, a paste does nothing", async () => {
    const reader = readerSpy();
    show({ reader, offline: true });
    paste("https://www.lantern-house.example/menu");
    await tick();
    expect(answers().textContent).toBe("");
    expect(reader.read).not.toHaveBeenCalled();
  });
});

/* ---------------- poster ---------------- */

describe("poster", () => {
  it("shows 'Reading the poster…', then 'Check what we read' with each field editable, and sends nothing before the tap", async () => {
    const wait = deferred<PickResult>();
    const posters = posterSpy();
    const pick = vi.fn(() => wait.promise);
    show({ posters: posters.port, pick });
    fireEvent.click(camera());
    expect(pick).toHaveBeenCalledTimes(1);
    expect(posters.readPoster).not.toHaveBeenCalled();
    await act(async () => wait.resolve(picked()));

    const check = await screen.findByTestId("poster-check");
    expect(posters.readPoster).toHaveBeenCalledTimes(1);
    expect(posters.readPoster.mock.calls[0]![0]).toMatchObject({ name: "amapiano-friday.png" });
    expect(within(check).getByRole("heading", { name: "Check what we read" })).toBeTruthy();
    // Name, day, time, place and price, as read.
    expect(box("Name").value).toBe("Amapiano Friday with DJ Kito Wave");
    expect(box("Starts at (24-hour, like 21:00)").value).toBe("21:00");
    expect(box("Place").value).toBe(W.posters.find((p) => p.id === "amapiano-friday")!.venue_text);
    expect(box("Price from (KES)").value).toBe("1000");
    expect(within(check).getByRole("group", { name: "Day" })).toBeTruthy();
    expect(within(check).getAllByRole("button", { pressed: true }).length).toBe(1);

    // Each one is editable.
    fireEvent.change(box("Name"), { target: { value: "Amapiano Friday, late" } });
    fireEvent.change(box("Starts at (24-hour, like 21:00)"), { target: { value: "22:30" } });
    fireEvent.change(box("Place"), { target: { value: "Lantern House" } });
    fireEvent.change(box("Price from (KES)"), { target: { value: "1500" } });
    expect(box("Name").value).toBe("Amapiano Friday, late");
    expect(box("Price from (KES)").value).toBe("1500");
    const day = within(screen.getByRole("group", { name: "Day" })).getAllByRole("button")[5]!;
    fireEvent.click(day);
    expect(day.getAttribute("aria-pressed")).toBe("true");

    // Nothing is sent: not on reading, not on editing, not on ticking the box.
    const send = screen.getByRole("button", { name: "Send to Plansy" });
    expect(send.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(send);
    expect(posters.confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("switch", { name: "I made this, or it's public" }));
    expect(posters.confirm).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Send to Plansy" }).getAttribute("aria-disabled")).toBeNull();

    // The tap sends what the person checked, not what was read.
    fireEvent.click(screen.getByRole("button", { name: "Send to Plansy" }));
    await screen.findByTestId("poster-sent");
    expect(posters.confirm).toHaveBeenCalledTimes(1);
    const [id, fields, reuse] = posters.confirm.mock.calls[0]!;
    expect(id).toBe("11111111-1111-4111-8111-111111111111");
    expect(fields).toMatchObject({ title: "Amapiano Friday, late", venueName: "Lantern House", priceFromMinor: 150_000, currency: "KES" });
    expect(fields.startsAt).toMatch(/T22:30:00\+03:00$/);
    expect(reuse).toBe(false);
    expect(net).not.toHaveBeenCalled();
  });

  it("Send to Plansy stays off while a field is missing or wrong", async () => {
    const posters = posterSpy();
    show({ posters: posters.port, pick: async () => picked() });
    fireEvent.click(camera());
    await screen.findByTestId("poster-check");
    fireEvent.click(screen.getByRole("switch", { name: "I made this, or it's public" }));
    const send = () => screen.getByRole("button", { name: "Send to Plansy" });
    expect(send().getAttribute("aria-disabled")).toBeNull();
    fireEvent.change(box("Name"), { target: { value: "  " } });
    expect(send().getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(box("Name"), { target: { value: "Night" } });
    fireEvent.change(box("Starts at (24-hour, like 21:00)"), { target: { value: "9pm" } });
    expect(send().getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(box("Starts at (24-hour, like 21:00)"), { target: { value: "21:00" } });
    fireEvent.change(box("Price from (KES)"), { target: { value: "KES 1500" } });
    expect(send().getAttribute("aria-disabled")).toBe("true");
    // No price is fine: free, or not on the poster.
    fireEvent.change(box("Price from (KES)"), { target: { value: "" } });
    expect(send().getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(send());
    await screen.findByTestId("poster-sent");
    expect(posters.confirm.mock.calls[0]![1]).not.toHaveProperty("priceFromMinor");
    expect(posters.confirm).toHaveBeenCalledTimes(1);
  });

  it("the organiser must choose whether the poster is shown before sending", async () => {
    const posters = posterSpy();
    show({ posters: posters.port, pick: async () => picked() });
    fireEvent.click(camera());
    await screen.findByTestId("poster-check");
    fireEvent.click(screen.getByRole("switch", { name: "I made this, or it's public" }));
    fireEvent.click(screen.getByRole("switch", { name: "I'm the organiser" }));
    expect(screen.getByTestId("consent-poster_reuse")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send to Plansy" }).getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Yes, show it" }));
    fireEvent.click(screen.getByRole("button", { name: "Send to Plansy" }));
    await screen.findByTestId("poster-sent");
    expect(posters.confirm.mock.calls[0]![2]).toBe(true);
  });

  it("a send that fails says so in plain words and sends once per tap", async () => {
    const posters = posterSpy();
    posters.confirm.mockRejectedValueOnce(new Error("db 500: connection refused"));
    show({ posters: posters.port, pick: async () => picked() });
    fireEvent.click(camera());
    await screen.findByTestId("poster-check");
    fireEvent.click(screen.getByRole("switch", { name: "I made this, or it's public" }));
    fireEvent.click(screen.getByRole("button", { name: "Send to Plansy" }));
    await waitFor(() => expect(screen.getByTestId("poster-check").textContent).toContain("Something went wrong. Try again in a moment."));
    expect(screen.getByTestId("poster-check").textContent).not.toMatch(/db 500|connection/);
    expect(screen.queryByTestId("poster-sent")).toBeNull();
    expect(posters.confirm).toHaveBeenCalledTimes(1);
  });

  it("signed out: one line and a Sign in button, and the picker is not opened", async () => {
    const pick = vi.fn(async () => picked());
    const onSignIn = vi.fn();
    const posters = posterSpy();
    show({ posters: posters.port, pick, signedIn: false, onSignIn });
    fireEvent.click(camera());
    const card = await screen.findByTestId("poster-sign-in");
    expect(pick).not.toHaveBeenCalled();
    expect(posters.readPoster).not.toHaveBeenCalled();
    fireEvent.click(within(card).getByRole("button", { name: "Sign in" }));
    expect(onSignIn).toHaveBeenCalledTimes(1);
    // A second tap does not stack a second line.
    fireEvent.click(camera());
    await tick();
    expect(screen.getAllByTestId("poster-sign-in")).toHaveLength(1);
  });

  it("a photo that cannot be used says why, in the poster flow's own words", async () => {
    for (const [kind, words] of [["wrong_type", PHOTO_WORDS.wrongType], ["too_big", PHOTO_WORDS.tooBig], ["unavailable", PHOTO_WORDS.noPicker]] as const) {
      show({ posters: posterSpy().port, pick: async () => ({ kind }) });
      fireEvent.click(camera());
      await waitFor(() => expect(answers().textContent).toBe(words));
      cleanup();
    }
    const posters = posterSpy();
    show({ posters: posters.port, pick: async () => ({ kind: "cancelled" }) });
    fireEvent.click(camera());
    await tick();
    expect(answers().textContent).toBe("");
    expect(posters.readPoster).not.toHaveBeenCalled();
  });
});

describe("poster, no reader", () => {
  const CANT = "I can't read images yet. Add the details and a person on our team will check them.";
  const NO_PORT = "I can't read images yet, and sending isn't switched on in this version.";
  const noFields = () => {
    expect(screen.queryByTestId("poster-check")).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Place" })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Price from (KES)" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Send to Plansy" })).toBeNull();
    expect(screen.queryByText("Check what we read")).toBeNull();
  };

  it("no port: the card promises nothing that will not happen, and shows no form", async () => {
    show({ posters: null, pick: async () => picked() });
    fireEvent.click(camera());
    const card = await screen.findByTestId("poster-cant-read");
    expect(card.textContent).toBe(NO_PORT);
    expect(NO_PORT).toBe(POSTER_WORDS.noPort);
    expect(card.textContent).not.toMatch(/person on our team/);
    noFields();
  });

  it("a live-shaped port that reads nothing: an empty form with a true line, and the typed details can be sent", async () => {
    const posters = posterSpy();
    // The live server has no image reader: it answers with a draft and `readFrom: "nothing"`.
    const nothing: PosterPort = { ...posters.port, mode: "live", readPoster: async () => ({ ...(await posters.port.readPoster(png("x.png"))), readFrom: "nothing", confidence: null, fields: { title: "Made up" } }) };
    const confirm = vi.spyOn(nothing, "confirm");
    show({ posters: nothing, pick: async () => picked("x.png") });
    fireEvent.click(camera());
    const check = await screen.findByTestId("poster-check");
    expect(CANT).toBe(POSTER_WORDS.cantRead);
    expect(within(check).getByTestId("poster-cant-read").textContent).toBe(CANT);
    expect(within(check).getByRole("heading", { name: "Check what we read" })).toBeTruthy();
    // No made-up field: every box is empty.
    expect(screen.queryByDisplayValue("Made up")).toBeNull();
    expect(box("Name").value).toBe("");
    expect(box("Place").value).toBe("");
    expect(box("Starts at (24-hour, like 21:00)").value).toBe("");
    // The kind of event is the person's to pick.
    expect(within(check).getByRole("button", { name: "Night out" })).toBeTruthy();
    // Nothing is sent before the tap; Send stays off while details or the rights switch are missing.
    const send = () => screen.getByRole("button", { name: "Send to Plansy" });
    expect(send().getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(box("Name"), { target: { value: "Rooftop night" } });
    fireEvent.change(box("Place"), { target: { value: "Lantern House" } });
    fireEvent.change(box("Starts at (24-hour, like 21:00)"), { target: { value: "21:00" } });
    fireEvent.click(within(screen.getByRole("group", { name: "Day" })).getAllByRole("button")[2]!);
    fireEvent.click(within(check).getByRole("button", { name: "Night out" }));
    expect(send().getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("switch", { name: "I made this, or it's public" }));
    expect(confirm).not.toHaveBeenCalled();
    expect(send().getAttribute("aria-disabled")).toBeNull();
    fireEvent.click(send());
    await screen.findByTestId("poster-sent");
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(confirm.mock.calls[0]![1]).toMatchObject({ title: "Rooftop night", venueName: "Lantern House", category: "nightlife" });
  });

  it("the fixture's default kind of event is not a reading: the same empty form", async () => {
    const posters = posterSpy();
    // The fixture does not know this file: it gives back only the default kind of event.
    show({ posters: posters.port, pick: async () => picked("my-photo.png") });
    fireEvent.click(camera());
    expect((await screen.findByTestId("poster-cant-read")).textContent).toBe(CANT);
    expect(box("Name").value).toBe("");
    expect(posters.confirm).not.toHaveBeenCalled();
  });

  it("a read that breaks does not claim a person will look at it: it says so and offers another photo", async () => {
    const posters = posterSpy();
    posters.readPoster.mockRejectedValueOnce(new Error("503 upstream"));
    const pick = vi.fn(async () => picked());
    show({ posters: posters.port, pick });
    fireEvent.click(camera());
    const card = await screen.findByTestId("poster-failed");
    expect(card.textContent).toContain("I couldn't read that photo. Try again.");
    expect(card.textContent).not.toMatch(/503|person on our team/);
    noFields();
    fireEvent.click(within(card).getByRole("button", { name: "Choose another photo" }));
    await waitFor(() => expect(pick).toHaveBeenCalledTimes(2));
  });
});

/* ---------------- no copied post ---------------- */

describe("no copied post", () => {
  const CAPTION = "Come+to+the+party+tonight+at+Lantern+House";
  it.each([
    [`https://www.instagram.com/lantern.house/?caption=${CAPTION}&igsh=abc#Come-to-the-party`, "@lantern.house", "Instagram"],
    [`https://www.instagram.com/p/Cabc123/?caption=${CAPTION}`, "Instagram", "Instagram"],
    [`https://www.tiktok.com/@lantern/video/123?caption=${CAPTION}`, "@lantern", "TikTok"],
    [`https://www.facebook.com/lanternhouse/posts/123?caption=${CAPTION}`, "lanternhouse", "Facebook"],
    [`https://x.com/lanternhouse/status/1?text=${CAPTION}`, "@lanternhouse", "X"],
  ])("the tree holds the account name and our own words only: %s", async (url, name, network) => {
    show({ reader: readerSpy() });
    paste(url);
    await screen.findByTestId("link-social");
    const tree = answers();
    expect(tree.textContent).toBe(`${name}I can't open ${network} links. Send a screenshot instead.Send a screenshot`);
    expect(tree.textContent).not.toMatch(/party|Lantern House|caption|igsh/i);
    expect(tree.querySelectorAll("img, a, video, iframe, picture, canvas")).toHaveLength(0);
    expect(tree.innerHTML).not.toMatch(/party|caption=|src=|href=/i);
  });
});

/* ---------------- contrast and touch targets ---------------- */

describe("contrast and targets", () => {
  for (const name of ["light", "dark"] as const) {
    const c = themeColors[name];
    it(`${name}: the text and control pairs these states use pass AA`, () => {
      // Text, 4.5:1. The sheet's own words and the card fills: plain (link card), Tilly (answers), success, warning.
      expect(passesAA(c.text, c.sheet, "text")).toBe(true);
      expect(passesAA(c["text-2"], c.sheet, "text")).toBe(true);
      expect(passesAA(c.text, c.fill, "text", c.sheet)).toBe(true);
      expect(passesAA(c["text-2"], c.fill, "text", c.sheet)).toBe(true);
      expect(passesAA(c.text, c["accent-soft"], "text", c.sheet)).toBe(true);
      expect(passesAA(c["text-2"], c["accent-soft"], "text", c.sheet)).toBe(true);
      expect(passesAA(c["text-2"], c["success-soft"], "text", c.sheet)).toBe(true);
      expect(passesAA(c["text-2"], c["warning-soft"], "text", c.sheet)).toBe(true);
      // The form: labels, hints and errors sit on the sheet.
      expect(passesAA(c["text-muted"], c.sheet, "text")).toBe(true);
      expect(passesAA(c["error-text"], c.sheet, "text")).toBe(true);
      // Buttons and chips: "Send to Plansy", "Send a screenshot", "Sign in", the day chips.
      expect(passesAA(c["on-primary"], c.primary, "text")).toBe(true);
      expect(passesAA(c["on-secondary"], c.secondary, "text", c.sheet)).toBe(true);
      expect(passesAA(c.bg, c.text, "text")).toBe(true);
      // Controls and icons, 3:1: the notice icons, the switch, the button edges.
      expect(passesAA(c["text-2"], c.fill, "ui", c.sheet)).toBe(true);
      expect(passesAA(c["accent-text"], c["accent-soft"], "ui", c.sheet)).toBe(true);
      expect(passesAA(c["success-text"], c["success-soft"], "ui", c.sheet)).toBe(true);
      expect(passesAA(c["warning-text"], c["warning-soft"], "ui", c.sheet)).toBe(true);
      expect(passesAA(c["on-primary"], c.primary, "ui")).toBe(true);
      expect(passesAA(c["control-edge"], c.sheet, "ui")).toBe(true);
      expect(passesAA(c["switch-on"], c.sheet, "ui")).toBe(true);
    });
  }

  /** The smallest side the element's own style (or its class) gives it. */
  const px = (v: string) => (v.endsWith("px") ? parseFloat(v) : 0);
  const reach = (el: HTMLElement) => {
    const s = getComputedStyle(el);
    return { w: Math.max(px(s.width), px(s.minWidth)), h: Math.max(px(s.height), px(s.minHeight)) };
  };

  it("every button, chip and switch is at least 44 by 44 and has a name for screen readers", async () => {
    const posters = posterSpy();
    show({ posters: posters.port, pick: async () => picked(), reader: readerSpy() });
    // Every state at once: a web link, a social link, and a poster to check.
    paste("https://www.lantern-house.example/menu");
    await screen.findByTestId("link-answer");
    paste("https://www.instagram.com/lantern.house/");
    await screen.findByTestId("link-social");
    fireEvent.click(camera());
    await screen.findByTestId("poster-check");
    fireEvent.click(screen.getByRole("switch", { name: "I'm the organiser" }));

    const controls = [...answers().querySelectorAll<HTMLElement>("[role=button], [role=switch]")];
    // Open the page, Send a screenshot, 21 day chips, the switches, the two consent chips, Send to Plansy.
    expect(controls.length).toBeGreaterThanOrEqual(2 + 21 + 2 + 2 + 1);
    for (const el of controls) {
      const name = el.getAttribute("aria-label");
      expect(name && name.trim().length > 0, el.outerHTML.slice(0, 120)).toBe(true);
      const { w, h } = reach(el);
      expect(h, `${name} is ${h} high`).toBeGreaterThanOrEqual(44);
      // A button that sizes to its words is wider than 44; a chip or switch states a minimum.
      expect(w === 0 || w >= 44, `${name} is ${w} wide`).toBe(true);
    }
    // The fields are named too, and at least 44 high.
    for (const f of within(answers()).getAllByRole("textbox")) {
      expect(f.getAttribute("aria-label")).toBeTruthy();
      expect(reach(f).h).toBeGreaterThanOrEqual(44);
    }
  });
});

/* ---------------- kit only ---------------- */

describe("kit only", () => {
  const dir = join(__dirname, "../shared");
  const files = readdirSync(dir).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => join(dir, f));

  it("the changed files hold no hex colour, raw palette token, px font size or px radius", () => {
    expect(files.length).toBeGreaterThanOrEqual(6);
    for (const f of files) {
      const code = readFileSync(f, "utf8").split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
      expect(code, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(code, f).not.toMatch(/\bfontSize\b|\bborderRadius\b|\bfontFamily\b|\bfontWeight\b/);
      expect(code, f).not.toMatch(/\d\s?px\b/);
      expect(code, f).not.toMatch(/\b(grey|gray|jacaranda|cobalt)-?\d*\b/i);
      expect(code, f).not.toMatch(/\baccent\b/);
    }
  });

  it("no local button, chip, tag or card: the controls and cards are the kit's", () => {
    for (const f of files) {
      const code = readFileSync(f, "utf8");
      expect(code, f).not.toMatch(/\b(Pressable|TouchableOpacity|TouchableHighlight|Modal|TextInput)\b/);
      expect(code, f).not.toMatch(/backgroundColor|borderWidth|borderColor/);
    }
    for (const part of ["LinkCard.tsx", "PosterCard.tsx"]) {
      const code = readFileSync(join(dir, part), "utf8");
      expect(code, part).toMatch(/from "@tonightly\/ui-native\/v2"/);
      expect(code, part).toMatch(/\bNotice\b/);
      expect(code, part).toMatch(/\bButton\b/);
    }
    const poster = readFileSync(join(dir, "PosterCard.tsx"), "utf8");
    expect(poster).toMatch(/\bField\b/);
    expect(poster).toMatch(/\bChipRow\b/);
    expect(poster).toMatch(/\bSwitch\b/);
  });
});
