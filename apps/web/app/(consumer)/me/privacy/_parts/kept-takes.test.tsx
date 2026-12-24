// What "Keep my Takes" says: the photos in them stay.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { readRepo } from "@/test/legal-doc";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({}), errorText: () => "error" }));

const { keptTakes, KEEP_TAKES } = await import("./DataRights");
const { default: DeleteAccount } = await import("../../../delete-account/page");
const flat = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const STAY = "Photos you put in them stay too";

describe("keeping your Takes, in words", () => {
  it("Me > Privacy says it before and after the choice", () => {
    expect(KEEP_TAKES).toBe(`They stay as "former user", with no name, profile photo or link to you. ${STAY}. Off: they are deleted.`);
    expect(keptTakes(true)).toContain(STAY);
    expect(keptTakes(false)).toBe(" Your Takes will be deleted too.");
  });
  it("the delete-account page and the notices say the same", () => {
    const pages = [flat(renderToStaticMarkup(<DeleteAccount />)), flat(readRepo("apps/site/src/pages/delete-account/index.astro")),
      flat(readRepo("apps/site/src/pages/privacy/app.astro")), flat(readRepo("docs/legal/01-privacy-notice.md"))];
    for (const p of pages) {
      expect(p).toContain(STAY);
      expect(p).toMatch(/no name(,| or) (no )?profile photo/);
      expect(p).not.toMatch(/no name(,| or) (no )?photo/);
    }
    expect(pages[0]).toContain("your photos and files, except the photos in Takes you keep");
  });
});
