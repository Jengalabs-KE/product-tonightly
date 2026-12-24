/**
 * pxterms: the terms tick goes to the API; an account from before is asked once, at its next sign-in; a write that
 * fails holds nobody up and goes again later. All data is made up.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AppState } from "react-native";
import { TERMS_VERSIONS } from "@tonightly/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { accountClient } from "@/src/shell/api";
import { TERMS_VERSION } from "@/src/shell/config";
import { router } from "@/src/shell/__tests__/setup";
import { fakeApi } from "@/src/shell/__tests__/fakeApi";
import { memoryKv } from "@/src/shell/kv.web";
import { bootShell } from "@/src/shell/Shell";
import { useOnboarding } from "../Onboarding";
import { readTerms, recordTerms, sendTerms, termsKey } from "../terms";
import { AgreeScreen } from "../screens/Agree";
import { CodeScreen } from "../screens/Code";
import { NameScreen } from "../screens/Name";
import { harness } from "./harness";

type H = Awaited<ReturnType<typeof harness>>;
const TICKED = "2026-12-08T09:00:00.000Z";
const RECORD = `terms_of_use ${TERMS_VERSION}`;
const accepted = { version: TERMS_VERSION, acceptedAt: TICKED };
const byTestId = (id: string) => screen.getByTestId(id);
const idOf = (h: H) => h.deps.session.accountId()!;
const posts = (h: H) => h.api.callsTo("/me/terms");
const mine = (h: H) => accountClient(h.deps.session, h.deps.api, idOf(h));

beforeEach(() => {
  vi.clearAllMocks();
  router.canGoBack.mockImplementation(() => true);
});

async function code(h: H, tickedAt: string | null) {
  await h.deps.session.startPhone(h.api.phone);
  function Seed() {
    const { setPhone, setTermsTickedAt, setFlow, phone } = useOnboarding();
    if (!phone) {
      setFlow(tickedAt ? "signup" : "signin");
      setPhone(h.api.phone);
      setTermsTickedAt(tickedAt);
    }
    return phone ? <CodeScreen /> : null;
  }
  render(h.wrap(<Seed />));
  fireEvent.change(byTestId("code-input"), { target: { value: "123456" } });
}

describe("the tick at sign-up", () => {
  it("goes to the API after the code, and is marked as taken", async () => {
    const h = await harness({ signedIn: false, newAccount: true, askTerms: true });
    await code(h, TICKED);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/name"));
    await waitFor(() => expect(h.api.terms()).toEqual([RECORD]));
    expect(posts(h)[0]!.body).toEqual({ document: "terms_of_use", version: TERMS_VERSION });
    await waitFor(async () => expect(await readTerms(h.kv, idOf(h))).toEqual({ ...accepted, sent: true }));
  });

  it("goes to the API from the name too", async () => {
    const h = await harness({ newAccount: true });
    render(h.wrap(<NameScreen />));
    fireEvent.click(await screen.findByTestId("terms-agree"));
    fireEvent.change(byTestId("name-input"), { target: { value: "Amani" } });
    fireEvent.click(byTestId("next"));
    await waitFor(() => expect(h.api.terms()).toEqual([RECORD]));
  });

  it("a write that fails does not hold up the sign-in, and is sent later, once", async () => {
    const h = await harness({ signedIn: false, newAccount: true });
    h.api.termsDown(true);
    await code(h, TICKED);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/name"));
    await waitFor(() => expect(posts(h).length).toBeGreaterThan(0));
    expect((await readTerms(h.kv, idOf(h)))?.sent).toBe(false);
    h.api.termsDown(false);
    await waitFor(async () => {
      await sendTerms(mine(h), h.kv, idOf(h));
      expect(h.api.terms()).toEqual([RECORD]);
    });
    const n = posts(h).length;
    await sendTerms(mine(h), h.kv, idOf(h));
    expect(posts(h)).toHaveLength(n);
  });

  it("goes even when the phone will not keep it", async () => {
    const h = await harness();
    vi.spyOn(h.kv, "set").mockRejectedValue(new Error("full"));
    await recordTerms(h.kv, idOf(h), accepted);
    await sendTerms(mine(h), h.kv, idOf(h), accepted);
    expect(h.api.terms()).toEqual([RECORD]);
  });

  it("a copy from an older build is never sent", async () => {
    const h = await harness();
    await h.kv.set(termsKey(idOf(h)), JSON.stringify(accepted));
    await sendTerms(mine(h), h.kv, idOf(h));
    expect(posts(h)).toHaveLength(0);
  });
});

describe("an answer that waits", () => {
  it("goes at app start, and when the app comes to the front", async () => {
    const api = fakeApi();
    const kv = memoryKv();
    const front: ((s: string) => void)[] = [];
    const spy = vi.spyOn(AppState, "addEventListener").mockImplementation(((_: string, f: (s: string) => void) => {
      front.push(f);
      return { remove: () => undefined };
    }) as never);
    const boot = () => bootShell({ kv, fetch: api.fetch, baseUrl: "http://api.test" });
    const first = await boot();
    await first.session.startPhone(api.phone);
    await first.session.verifyPhone(api.phone, "123456");
    const id = first.session.accountId()!;
    api.termsDown(true);
    await recordTerms(first.kv, id, accepted);

    const again = await boot();
    await waitFor(() => expect(api.callsTo("/me/terms")).toHaveLength(1));
    expect((await readTerms(again.kv, id))?.sent).toBe(false);

    api.termsDown(false);
    await waitFor(() => {
      front.forEach((f) => f("active"));
      expect(api.terms()).toEqual([RECORD]);
    });
    await waitFor(async () => expect((await readTerms(again.kv, id))?.sent).toBe(true));
    spy.mockRestore();
  });

  it("names a version the API knows", () => {
    expect(TERMS_VERSIONS.terms_of_use).toContain(TERMS_VERSION);
  });
});

describe("an account from before", () => {
  it("is asked right after the code", async () => {
    const h = await harness({ signedIn: false, newAccount: false, firstName: "Amani", askTerms: true });
    await code(h, null);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/agree"));
    expect(posts(h)).toHaveLength(0);
  });

  it("with a record at the API is not asked", async () => {
    const h = await harness({ signedIn: false, newAccount: false, firstName: "Amani" });
    await code(h, null);
    await waitFor(() => expect(router.replace).toHaveBeenCalled());
    expect(router.replace).not.toHaveBeenCalledWith("/agree");
  });

  it("goes on after the tick, also when the API cannot take it", async () => {
    const h = await harness({ newAccount: false, firstName: "Amani" });
    h.api.termsDown(true);
    render(h.wrap(<AgreeScreen />));
    expect(byTestId("next").getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(byTestId("terms-agree"));
    fireEvent.click(byTestId("next"));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/tonight"));
    expect((await readTerms(h.kv, idOf(h)))?.sent).toBe(false);
  });

  it("can use another number instead", async () => {
    const h = await harness({ newAccount: false, firstName: "Amani" });
    render(h.wrap(<AgreeScreen />));
    fireEvent.click(byTestId("another-number"));
    await waitFor(() => expect(h.deps.session.accountId()).toBeNull());
    expect(posts(h)).toHaveLength(0);
  });
});
