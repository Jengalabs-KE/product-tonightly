// Me > Notifications on the web (pb7): per-class switches with each class's limit (decisions #11 and
// #13), quiet hours in words, what is always sent, and plain states while loading or failing.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "signed-in" }, api: { call: () => new Promise(() => undefined) } }),
  errorText: () => "That didn't work on our side. Try again in a moment.",
}));

const { NotificationsScreen, quietKey } = await import("./NotificationsScreen");
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/\s+/g, " ");

const data = {
  all: { push: true, whatsapp: true, quietHours: { from: 21 * 60, to: 9 * 60 } },
  types: [
    { type: "plan_invite", label: "Invites to a plan", group: "plans" as const, push: true, whatsapp: false },
    { type: "plan_reminder", label: "Plan reminders", group: "reminders" as const, push: true, whatsapp: true },
    { type: "thursday_plan", label: "Thursday weekend ideas", group: "ideas" as const, push: false, whatsapp: false },
  ],
  mutedCrews: [],
};

describe("Me > Notifications on the web", () => {
  it("shows each class with its limit, the person's quiet hours and what is always sent", () => {
    const t = text(renderToStaticMarkup(<NotificationsScreen initial={{ kind: "ready", data }} />));
    expect(t).toContain("Invites to a plan");
    expect(t).toContain("Up to 3 a day. On the day of your plan, updates come as they happen.");
    expect(t).toContain("At most 1 a day and 5 a week. Never in quiet hours.");
    expect(t).toContain("Quiet from 9pm to 9am, plus our own 11pm to 9am.");
    expect(t).toContain("Always sent");
    expect(t).toContain("Sign-in codes");
    // Classes with no switchable type are not drawn empty.
    expect(t).not.toContain("Square up reminders: at most 2");
  });

  it("with everything off, only the master switch, quiet hours and the always-sent list remain", () => {
    const t = text(renderToStaticMarkup(<NotificationsScreen initial={{ kind: "ready", data: { ...data, all: { ...data.all, push: false } } }} />));
    expect(t).toContain("Off. We won't send you plan updates, reminders or ideas.");
    expect(t).not.toContain("Invites to a plan");
    expect(t).toContain("Always sent");
  });

  it("loading, offline, error and not-yet-open each say what is true", () => {
    expect(text(renderToStaticMarkup(<NotificationsScreen initial={{ kind: "loading" }} />))).toContain("Loading");
    expect(text(renderToStaticMarkup(<NotificationsScreen initial={{ kind: "error", text: "Busy.", offline: true }} />))).toContain("You're offline, so we can't load your settings.");
    expect(text(renderToStaticMarkup(<NotificationsScreen initial={{ kind: "error", text: "Busy.", offline: false }} />))).toContain("Busy. Try again");
    expect(text(renderToStaticMarkup(<NotificationsScreen initial={{ kind: "soon" }} />))).toContain("Notification settings open soon.");
  });

  it("maps quiet hours to the same four choices as the phone", () => {
    expect(quietKey(null)).toBe("ours");
    expect(quietKey({ from: 22 * 60, to: 9 * 60 })).toBe("22");
    expect(quietKey({ from: 3, to: 4 })).toBe("ours");
  });
});
