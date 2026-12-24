/** A guest who joined by the link finds the page that shows, and deletes, what is kept about them. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../_components/guest/SquareUp", () => ({ GuestSquareUpSection: () => null }));
vi.mock("../_components/guest/Album", () => ({ GuestAlbumSection: () => null, PlanYourOwn: () => null }));

import { GuestApp, ItsOn } from "../_components/guest/GuestApp";
import { IDecideView, type IDecideCardData } from "../_components/guest/IDecideGuest";
import { Message } from "../_components/guest/Message";
import type { GuestCard } from "../_lib/guest/contract";

const HREF = 'href="/p/MYDATA123/my-data"';
const WORDS = "See or delete what we keep about you";
const you = { firstName: "Baraka", state: "in" as const };
const base: GuestCard = {
  planId: "p", status: "voting", mode: "simple", shape: "pick_place", title: "Dinner", area: null, date: "2026-12-25", window: null, cutoff: null, organiser: "Amani",
  inCount: 1, options: [{ pitchId: "a", name: "Mlima Rooftop", meta: null, photoUrl: null, counts: null, mine: null, picked: false }], winner: null, you: null, names: null, plusGuests: 0,
};
const asked = (over: Partial<IDecideCardData> = {}, phase: "asking" | "on" | "off" | "over" = "asking"): IDecideCardData => ({
  ...base, options: [], iDecide: { phase, rev: 1, place: { name: "Mlima Rooftop", area: "Westlands", kind: "place" }, start: "2026-12-25T16:00:00Z", end: "2026-12-25T19:00:00Z", timeZone: "Africa/Nairobi",
    timeFixed: false, wallpaper: "night-dinner", inCount: 1, inBeforeChange: 0, changed: null, askAgain: false, full: false, mySuggestion: null }, ...over,
});
const nothing = () => undefined;
const vote = (c: GuestCard) => renderToStaticMarkup(<GuestApp code="MYDATA123" initial={c} />);
const decided = (c: GuestCard) => renderToStaticMarkup(<ItsOn code="MYDATA123" card={c} busy={null} error={null} name="" setName={nothing} onAnswer={nothing} onSaveName={nothing} />);
const ask = (c: IDecideCardData) => renderToStaticMarkup(<IDecideView card={c} busy={false} error={null} notice={null} name="" form={{ open: "no", day: "2026-12-25", time: "19:00", query: "", spots: null, text: "" }}
  code="MYDATA123" onCard={nothing} onWords={nothing} onDeleteWords={nothing} onAnswer={nothing} onForm={nothing} onFind={nothing} onSuggest={nothing} onName={nothing} onSaveName={nothing} />);

const PAGES: [string, (joined: boolean) => string][] = [
  ["the vote", (j) => vote({ ...base, you: j ? you : null })],
  ["the open plan", (j) => vote({ ...base, mode: "open", you: j ? you : null })],
  ["a decided plan", (j) => decided({ ...base, status: "locked", you: j ? you : null })],
  ["after the night", (j) => decided({ ...base, status: "happened", you: j ? you : null })],
  ['an "I decide" ask', (j) => ask(asked({ you: j ? you : null }))],
  ['an "I decide" called off', (j) => ask(asked({ you: j ? you : null, status: "cancelled" }, "off"))],
  ["the called-off message", (j) => renderToStaticMarkup(<Message kind="called_off" code="MYDATA123" joined={j} />)],
  ["the ended message", (j) => renderToStaticMarkup(<Message kind="ended" code="MYDATA123" joined={j} />)],
];

describe("the line to what Plansy keeps about you", () => {
  it.each(PAGES)("is on %s once the guest has joined", (_, draw) => {
    const t = draw(true);
    expect(t).toContain(HREF);
    expect(t).toContain(WORDS);
  });
  it.each(PAGES)("is not on %s for someone who has not", (_, draw) => {
    expect(draw(false)).not.toContain(WORDS);
  });
});
