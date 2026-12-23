// pf22-fix1: what the web's "Report a problem" says. Made-up listing; nothing is sent anywhere.
import { ApiCallError } from "@tonightly/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ status: "signed-in" }));
vi.mock("../session/SessionProvider", () => ({
  errorText: (e: unknown) => (e as Error).message,
  useSession: () => ({ state: { status: session.status, me: { kind: "member" } }, api: { call: vi.fn() } }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

const { ReportForm, reportDoneText, sendError } = await import("./PlaceActions");

const form = () =>
  renderToStaticMarkup(<ReportForm target={{ kind: "place", id: "00000000-0000-4000-8000-000000000001" }} onClose={() => undefined} />).replace(/&#x27;/g, "'");

describe("report a problem on the web", () => {
  it("warns against personal details", () => {
    session.status = "signed-in";
    expect(form()).toContain("Don't include phone numbers or anyone's personal details.");
  });

  it("asks a signed-out person to sign in, and promises no contact", () => {
    session.status = "signed-out";
    // The sign-in link reads the page's address.
    vi.stubGlobal("location", { pathname: "/places/x", search: "" });
    expect(form()).toContain("Sign in to report a problem.");
    expect(form()).not.toContain("ask you about it");
    vi.unstubAllGlobals();
  });

  it("says a decided report was checked, not that it is waiting", () => {
    expect(reportDoneText({ repeat: true, checked: true })).toContain("We checked your last report");
    expect(reportDoneText({ repeat: true })).toContain("A person on our team will check it.");
    expect(reportDoneText({ repeat: false })).toContain("Thanks.");
  });

  it("says nothing was sent when the API is older than the page", () => {
    expect(sendError(new ApiCallError(404, "not_found", "No such endpoint."))).toBe("We couldn't send this yet. Nothing was sent.");
    expect(sendError(new ApiCallError(404, "not_found", "That place isn't listed."))).toBe("That place isn't listed.");
  });
});
