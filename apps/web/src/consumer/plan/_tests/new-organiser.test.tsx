/** The header says who runs the plan. With no name to show it says nothing about it, never "Someone". */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PlanHeader } from "../PlanHeader";
import type { Plan } from "../words";
import { text } from "./views";
import { ME, OTIENO, makePlan, member } from "./world";

vi.mock("../../session/SessionProvider", () => ({ useSession: () => ({ api: {} }), errorText: String }));

const header = (members: Plan["members"]) =>
  text(renderToStaticMarkup(<PlanHeader plan={makePlan({ myRole: "member", members })} pitchCount={1} onChange={() => undefined} />));

describe("who is organising", () => {
  it("names the organiser", () => expect(header([member(ME, { role: "member" }), member(OTIENO, { role: "organiser", firstName: "Otieno" })])).toContain("Otieno is organising · "));
  it.each([
    ["the organiser has no name to show", [member(ME, { role: "member" }), member(OTIENO, { role: "organiser", firstName: null })]],
    ["there is no organiser", [member(ME, { role: "member" })]],
  ])("says only what the plan is when %s", (_, members) => {
    expect(header(members)).not.toMatch(/is organising|Someone/);
    expect(header(members)).toMatch(/dinner/i);
  });
});
