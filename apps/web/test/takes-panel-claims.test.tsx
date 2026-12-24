/** U26 and U32 (docs/quality/SCREEN-CLAIMS-2026-12-22.md): the removal count says its window; event trust says what it is. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { RatingsCard } from "@/app/(consumer)/_lib/takes";
import { RatingsRows } from "@/app/(consumer)/_lib/TakesPanel";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));
vi.mock("@/app/(consumer)/_lib/QuickReactions", () => ({ QuickReactions: () => null }));

const card = (removedForRules: number) =>
  ({ tonightly: { state: "none", rating: null, count: 0, label: "" }, friends: null, outside: null, removedForRules }) as unknown as RatingsCard;

describe("the takes panel", () => {
  it("counts removals over the last 90 days only, and says so (U26)", () => {
    expect(renderToStaticMarkup(<RatingsRows ratings={card(3)} failed={false} />)).toContain("We removed 3 takes here for breaking our rules in the last 90 days.");
    expect(renderToStaticMarkup(<RatingsRows ratings={card(0)} failed={false} />)).not.toContain("We removed");
  });
});

describe("event trust words (U32)", () => {
  it("never say the organiser or our team confirmed what two listing sites agree on", () => {
    const page = readFileSync(join(__dirname, "..", "app/(consumer)/events/[eventId]/[[...slug]]/page.tsx"), "utf8");
    expect(page).toContain("Listed by two sources, or checked by our team.");
    expect(page).not.toMatch(/Confirmed by the organiser|organiser's public pages/);
  });
});

describe("Seen says only what can be shared (U62)", () => {
  it("promises Takes, not nights out, which no screen can share", () => {
    for (const path of ["app/(consumer)/seen/_components/SeenPages.tsx", "app/(consumer)/seen/page.tsx", "../mobile/src/features/seen/Invite.tsx", "../mobile/src/features/seen/Feed.tsx"]) {
      const page = readFileSync(join(__dirname, "..", path), "utf8").replace(/^\s*\/\/.*$/gm, "");
      expect(page).not.toMatch(/nights out show|share a night out|and nights out/);
    }
  });
});
