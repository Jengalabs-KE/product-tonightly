// The decided card says why it won once (journey fault F9), also for results already stored with the
// line as both the summary and a reason. All data is made up.
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { text } from "./views";
import { PITCH_A, makeData, makeResult } from "./world";
import { Decided } from "../Decided";

vi.mock("../../session/SessionProvider", () => ({ useSession: () => ({ api: {} }), errorText: String }));

const LINE = "Saffron Yard won. 3 of 3 picked it.";
const card = (over: Parameters<typeof makeResult>[0]) =>
  text(renderToStaticMarkup(<Decided data={makeData({ planOver: { status: "locked", deadline: null }, result: makeResult({ winningPitchId: PITCH_A, ...over }) })} onChange={() => undefined} />));
const times = (html: string, part: string) => html.split(part).length - 1;

describe("why it won", () => {
  it("is said once when the only reason is the summary", () => expect(times(card({ summary: LINE, reasons: [LINE] }), LINE)).toBe(1));
  it("keeps the time's own line beside it", () => {
    const html = card({ summary: LINE, reasons: [LINE, "The 19:00 slot won."] });
    expect(times(html, LINE)).toBe(1);
    expect(times(html, "The 19:00 slot won.")).toBe(1);
  });
  it("keeps reasons that differ from the summary", () => {
    const html = card({ summary: LINE, reasons: ["most people are in"] });
    expect(times(html, LINE)).toBe(1);
    expect(times(html, "Most people are in")).toBe(1);
  });
});
