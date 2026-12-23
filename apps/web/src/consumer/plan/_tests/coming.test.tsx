// The plan header says how many are coming from the server's one count: browser guests included (journey fault F3).
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PlanComing } from "@tonightly/contracts";
import { text } from "./views";
import { ME, OTIENO, makePlan, member } from "./world";
import { PlanHeader } from "../PlanHeader";
import type { Plan } from "../words";

vi.mock("../../session/SessionProvider", () => ({ useSession: () => ({ api: {} }), errorText: String }));

const guests: PlanComing = {
  count: 3, maybe: 0, setByHand: false,
  names: [{ firstName: "Amani", guest: false }, { firstName: "Akinyi", guest: true }, { firstName: "Baraka", guest: true }],
};
const header = (over: Partial<Plan>) => renderToStaticMarkup(<PlanHeader plan={makePlan({ status: "locked", deadline: null, members: [member(ME)], ...over })} pitchCount={1} onChange={() => undefined} />);

describe("the plan header", () => {
  it("says 3 coming with 1 account holder and 2 browser guests, and names them", () => {
    const html = header({ coming: guests });
    expect(text(html)).toContain("3 coming");
    expect(html).toContain('aria-label="3 coming: Amani, Akinyi, Baraka"');
  });
  it("says a maybe apart", () => expect(text(header({ coming: { ...guests, maybe: 1 }, members: [member(ME), member(OTIENO, { state: "maybe" })] }))).toContain("3 coming · 1 maybe"));
  it("says the head count set by hand", () => expect(text(header({ coming: { ...guests, count: 8, setByHand: true } }))).toContain("8 coming"));
  it("counts the members when an older API sends no count", () => expect(text(header({ members: [member(ME), member(OTIENO)] }))).toContain("2 coming"));
});
