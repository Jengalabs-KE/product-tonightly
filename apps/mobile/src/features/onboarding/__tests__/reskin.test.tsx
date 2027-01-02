/**
 * The re-skin of onboarding (plskin-b2): every screen renders in light and dark (a snapshot per screen per theme),
 * and every tap target is at least 44 points. Which files draw from the kit only is checked in
 * `features/me/__tests__/reskin.test.tsx` (it covers this folder too).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hookedUp } from "@/src/shell/__tests__/listening";
import { describePage, words } from "../../me/__tests__/describePage";
import { useOnboarding } from "../Onboarding";
import { NoAccountMe } from "../NoAccountMe";
import { CodeScreen } from "../screens/Code";
import { FirstOpenScreen } from "../screens/FirstOpen";
import { FoodConsentScreen } from "../screens/FoodConsent";
import { MovedScreen } from "../screens/Moved";
import { NameScreen } from "../screens/Name";
import { NeedsScreen } from "../screens/Needs";
import { PhoneScreen, SignInScreen } from "../screens/Phone";
import { TasteScreen } from "../screens/Taste";
import { recordTerms } from "../terms";
import { WelcomeScreen } from "../screens/Welcome";
import { harness } from "./harness";

// Drawn as a build with its privacy address set; no-legal-address.test.tsx covers one without.
vi.hoisted(() => {
  process.env.EXPO_PUBLIC_PRIVACY_URL = "https://site.example.invalid/privacy/app/";
});

vi.setConfig({ testTimeout: 30_000 });
type Theme = "light" | "dark";
const THEMES: Theme[] = ["light", "dark"];

afterEach(() => cleanup());

type H = Awaited<ReturnType<typeof harness>>;
/** The code screen needs the number typed on the screen before it. */
function codeScreen(h: H) {
  function Seed() {
    const { setPhone, setTermsTickedAt, phone } = useOnboarding();
    if (!phone) {
      setPhone(h.api.phone);
      setTermsTickedAt("2026-12-08T09:00:00.000Z");
    }
    return phone ? <CodeScreen /> : null;
  }
  return <Seed />;
}

const SCREENS: Array<{ name: string; signedIn?: boolean; newAccount?: boolean; element: (h: H) => ReactNode; ready: () => Promise<unknown> }> = [
  { name: "First open", signedIn: false, element: () => <FirstOpenScreen holdMs={600_000} />, ready: () => screen.findByTestId("first-open") },
  { name: "Welcome", signedIn: false, element: () => <WelcomeScreen />, ready: () => screen.findByTestId("create-account") },
  { name: "Phone number", signedIn: false, element: () => <PhoneScreen />, ready: () => screen.findByTestId("phone") },
  { name: "Code", signedIn: false, newAccount: true, element: (h) => codeScreen(h), ready: () => screen.findByTestId("code-input") },
  { name: "Sign in", signedIn: false, element: () => <SignInScreen />, ready: () => screen.findByTestId("sign-in") },
  { name: "Name", element: () => <NameScreen />, ready: () => screen.findByTestId("name-input") },
  { name: "Taste pick", element: () => <TasteScreen />, ready: () => screen.findByTestId("taste-rooftops") },
  { name: "Three quick taps", element: () => <NeedsScreen />, ready: () => screen.findByText("Halal") },
  { name: "Health facts consent", element: () => <FoodConsentScreen />, ready: () => screen.findByTestId("consent-tick") },
  { name: "Moved", element: () => <MovedScreen />, ready: () => screen.findByText(/Saves and plans now go with you/) },
  { name: "Me without an account", signedIn: false, element: () => <NoAccountMe />,
    // The row is there one turn before the phone has counted its saves.
    ready: async () => {
      await screen.findByTestId("me-phone-saves");
      await hookedUp();
      expect(screen.getByTestId("me-phone-saves").getAttribute("aria-label")).not.toContain("…");
    } },
];

describe("each onboarding screen renders in light and dark", () => {
  for (const s of SCREENS) {
    it(`${s.name}: a snapshot in each theme, and the two differ`, async () => {
      const pages: Record<string, string> = {};
      for (const theme of THEMES) {
        const h = await harness({ signedIn: s.signedIn, newAccount: s.newAccount, theme });
        if (s.signedIn === false && s.name === "Code") await h.deps.session.startPhone(h.api.phone);
        // The name screen as Create account shows it: the terms were accepted before the code.
        if (s.name === "Name") await recordTerms(h.kv, (h.deps.session.getState() as { user: { id: string } }).user.id, { version: "made-up", acceptedAt: "2026-12-08T09:00:00.000Z" });
        const { container } = render(h.wrap(s.element(h)));
        await s.ready();
        await waitFor(() => expect(container.querySelector('[role="progressbar"][aria-busy]')).toBeNull());
        pages[theme] = describePage(container);
        expect(pages[theme]).toMatchSnapshot(theme);
        cleanup();
      }
      // The first moment stands on the brand's dark panel in both, as the top of Welcome does (lookSmall.test.tsx).
      if (s.name === "First open") expect(pages.light).toBe(pages.dark);
      else expect(pages.light).not.toBe(pages.dark);
      expect(words(pages.light!)).toEqual(words(pages.dark!));
    });
  }
});

describe("onboarding tap targets are at least 44 points", () => {
  const px = (v: string) => (v.endsWith("px") ? Number.parseFloat(v) : Number.NaN);
  const own = (el: HTMLElement, a: "height" | "width") => {
    const cs = getComputedStyle(el);
    const min = a === "height" ? cs.minHeight : cs.minWidth;
    return Math.max(px(cs[a]) || 0, px(min) || 0);
  };
  const tall = (el: HTMLElement) => Math.max(own(el, "height"), ...Array.from(el.querySelectorAll<HTMLElement>("*")).map((d) => own(d, "height")));
  const TAPPABLE = '[role="button"], [role="tab"], [role="link"], [role="switch"], [role="checkbox"], [role="radio"]';

  for (const s of SCREENS.filter((x) => x.name !== "First open")) {
    it(`${s.name}: buttons, links, chips, tiles and boxes`, async () => {
      const h = await harness({ signedIn: s.signedIn, newAccount: s.newAccount });
      if (s.name === "Code") await h.deps.session.startPhone(h.api.phone);
      const { container } = render(h.wrap(s.element(h)));
      await s.ready();
      const targets = Array.from(container.querySelectorAll<HTMLElement>(TAPPABLE));
      expect(targets.length).toBeGreaterThanOrEqual(1);
      const small = targets.filter((t) => tall(t) < 44).map((t) => t.getAttribute("aria-label") ?? t.textContent);
      expect(small).toEqual([]);
    });
  }
});
