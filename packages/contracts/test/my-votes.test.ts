import { describe, expect, it } from "vitest";
import { CastVoteBody, MyVoteList } from "../src";

const vote = (via: string) => ({ pitchId: "00000000-0000-4000-8000-000000000000", value: "in", via, castAt: "2027-01-01T18:00:00.000Z", kind: "pick" });

describe("where a vote was made", () => {
  it("your own votes can come from anywhere a vote is stored, the plan link's page too", () => {
    for (const via of ["list", "swipe", "whatsapp", "guest_page"]) expect(MyVoteList.safeParse({ votes: [vote(via)] }).success).toBe(true);
    expect(MyVoteList.safeParse({ votes: [vote("elsewhere")] }).success).toBe(false);
  });
  it("a member's vote cannot say it came from the plan link's page", () => {
    expect(CastVoteBody.safeParse({ value: "in", via: "guest_page" }).success).toBe(false);
  });
});
