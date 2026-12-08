/**
 * Store blocker T10: "Delete my account" and "Download my data" against B37's real routes
 * (`POST /me/account-deletion`, `GET /me/data-export`), on the fake API, in jsdom. The file hand-over
 * itself is faked here; saveExport.test.ts checks the phone's and the browser's versions.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { b17Harness } from "../../me/__tests__/harness";
import { fakeZip } from "../../me/__tests__/b17Fake";
import { saveExport } from "../../me/data/saveExport";
import { closingDay, exportError } from "../Data";
import { SettingsPageView as SettingsScreen } from "..";

vi.mock("expo-audio", () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  requestRecordingPermissionsAsync: vi.fn(async () => ({ granted: true })),
  setAudioModeAsync: vi.fn(async () => undefined),
  useAudioRecorder: () => ({ prepareToRecordAsync: async () => undefined, record: () => undefined, stop: async () => undefined, uri: "file:///voice.m4a" }),
}));
vi.mock("expo-image-picker", () => ({ launchImageLibraryAsync: vi.fn(async () => ({ canceled: true, assets: [] })) }));
vi.mock("expo-image-manipulator", () => ({ ImageManipulator: {}, SaveFormat: { JPEG: "jpeg" } }));
vi.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/", deleteAsync: vi.fn(async () => undefined) }));
vi.mock("expo-linking", () => ({ openURL: vi.fn(async () => true) }));
vi.mock("../../me/data/saveExport", () => ({ saveExport: vi.fn(async () => "shared") }));

vi.setConfig({ testTimeout: 20_000 });

const tid = (id: string) => screen.getByTestId(id);
const press = (el: HTMLElement) => fireEvent.click(el);
const disabled = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true";
const DELETE_PATH = "/me/account-deletion";
const EXPORT_PATH = "/me/data-export";

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

async function openConfirm() {
  press(await screen.findByTestId("delete-start"));
  return screen.findByTestId("delete-word");
}

describe("Delete my account", () => {
  it("sends POST /me/account-deletion with DELETE and the Takes choice (off by default)", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="delete" />));
    fireEvent.change(await openConfirm(), { target: { value: "DELETE" } });
    press(tid("delete-confirm"));
    await screen.findByTestId("account-deleted");
    expect(h.world.callsTo("POST", DELETE_PATH).map((c) => c.body)).toEqual([{ confirm: "DELETE", keepTakes: false }]);
  });

  it("keeps the Takes when asked", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="delete" />));
    press(await screen.findByLabelText("Keep my Takes public"));
    fireEvent.change(await openConfirm(), { target: { value: "delete" } });
    press(tid("delete-confirm"));
    await screen.findByTestId("account-deleted");
    expect(h.world.callsTo("POST", DELETE_PATH).map((c) => c.body)).toEqual([{ confirm: "DELETE", keepTakes: true }]);
    expect(screen.getByText(/except your Takes/)).toBeTruthy();
  });

  it("a 202 shows the server's date and clears the phone, though sign-out answers 401", async () => {
    const h = await b17Harness();
    const token = await h.deps.session.getAccessToken();
    render(h.wrap(<SettingsScreen page="delete" />));
    fireEvent.change(await openConfirm(), { target: { value: "DELETE" } });
    press(tid("delete-confirm"));
    expect(await screen.findByTestId("account-deleted")).toBeTruthy();
    // dueBy 2026-12-16 from the fake's 202.
    expect(tid("deleted-when").textContent).toMatch(/deleted by Wed,? 16 Dec/);
    expect(h.world.callsTo("POST", DELETE_PATH)[0]!.auth).toBe(`Bearer ${token}`);
    await waitFor(() => expect(h.deps.session.getState().status).toBe("signedOut"));
    expect(h.world.callsTo("POST", "/auth/sign-out")).toHaveLength(1);
    expect(await h.kv.get("tonightly.session")).toBeNull();
    // The closing screen stays: the person reads the date before leaving.
    expect(tid("account-deleted")).toBeTruthy();
    expect(screen.getByText(/within 7 days/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/opens soon/i);
  });

  it("without dueBy, the date comes from deleteAt (Nairobi day)", async () => {
    const h = await b17Harness();
    h.world.deletion.answer = { scheduled: true, deleteAt: "2026-12-15T22:30:00.000Z", keepTakes: false, dueBy: null };
    render(h.wrap(<SettingsScreen page="delete" />));
    fireEvent.change(await openConfirm(), { target: { value: "DELETE" } });
    press(tid("delete-confirm"));
    await screen.findByTestId("account-deleted");
    expect(tid("deleted-when").textContent).toMatch(/deleted by Wed,? 16 Dec/);
  });

  it("a failed request shows the error, keeps the person signed in, and never says 'opens soon'", async () => {
    const h = await b17Harness();
    h.world.deletion.fail = new Response(JSON.stringify({ error: { code: "internal", message: "boom" } }), { status: 500, headers: { "content-type": "application/json" } });
    render(h.wrap(<SettingsScreen page="delete" />));
    fireEvent.change(await openConfirm(), { target: { value: "DELETE" } });
    press(tid("delete-confirm"));
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    expect(screen.queryByTestId("account-deleted")).toBeNull();
    expect(h.deps.session.getState().status).toBe("signedIn");
    expect(h.world.callsTo("POST", "/auth/sign-out")).toHaveLength(0);
    expect(document.body.textContent).not.toMatch(/opens soon/i);
  });

  it("a route the API does not answer is an ordinary error too, not 'opens soon'", async () => {
    const h = await b17Harness();
    h.world.notServed.add(`POST ${DELETE_PATH}`);
    render(h.wrap(<SettingsScreen page="delete" />));
    fireEvent.change(await openConfirm(), { target: { value: "DELETE" } });
    press(tid("delete-confirm"));
    expect(await screen.findByText("No such endpoint.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/opens soon/i);
    expect(h.deps.session.getState().status).toBe("signedIn");
  });

  it("nothing is sent until DELETE is typed; a double tap sends once", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="delete" />));
    const word = await openConfirm();
    press(tid("delete-confirm"));
    fireEvent.change(word, { target: { value: "DELET" } });
    expect(disabled(tid("delete-confirm"))).toBe(true);
    press(tid("delete-confirm"));
    fireEvent.change(word, { target: { value: "DELETE please" } });
    press(tid("delete-confirm"));
    await new Promise((r) => setTimeout(r, 50));
    expect(h.world.callsTo("POST", DELETE_PATH)).toHaveLength(0);
    fireEvent.change(word, { target: { value: "DELETE" } });
    const confirm = tid("delete-confirm");
    press(confirm);
    press(confirm);
    await screen.findByTestId("account-deleted");
    expect(h.world.callsTo("POST", DELETE_PATH)).toHaveLength(1);
  });
});

describe("Download my data", () => {
  it("one tap fetches /me/data-export with the token and hands the whole zip over", async () => {
    const h = await b17Harness();
    const token = await h.deps.session.getAccessToken();
    render(h.wrap(<SettingsScreen page="data" />));
    press(await screen.findByTestId("export-download"));
    expect(await screen.findByText(/Your copy is ready: plansy-data-2026-12-08\.zip/)).toBeTruthy();
    const calls = h.world.callsTo("GET", EXPORT_PATH);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.auth).toBe(`Bearer ${token}`);
    expect(vi.mocked(saveExport)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(saveExport).mock.calls[0]![0]).toEqual({ fileName: "plansy-data-2026-12-08.zip", bytes: fakeZip() });
  });

  it("the page has no request list and no 'within 7 days' wait", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="data" />));
    await screen.findByTestId("export-download");
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/within 7 days|Your requests|Ask for a copy|opens soon/i);
    expect(h.world.calls).toHaveLength(0);
  });

  it("a double tap downloads once", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsScreen page="data" />));
    const b = await screen.findByTestId("export-download");
    press(b);
    press(b);
    await screen.findByText(/Your copy is ready/);
    expect(h.world.callsTo("GET", EXPORT_PATH)).toHaveLength(1);
    expect(vi.mocked(saveExport)).toHaveBeenCalledTimes(1);
  });

  it("the rate limit says when to try again; nothing is handed over", async () => {
    const h = await b17Harness();
    h.world.dataExport.mode = "rate";
    render(h.wrap(<SettingsScreen page="data" />));
    press(await screen.findByTestId("export-download"));
    expect(await screen.findByText("You've downloaded your data a few times already. Try again in 20 minutes.")).toBeTruthy();
    expect(vi.mocked(saveExport)).not.toHaveBeenCalled();
  });

  it("a server failure shows a plain message; nothing is handed over", async () => {
    const h = await b17Harness();
    h.world.dataExport.mode = "fail";
    render(h.wrap(<SettingsScreen page="data" />));
    press(await screen.findByTestId("export-download"));
    expect(await screen.findByText("That didn't work on our side. Try again in a moment.")).toBeTruthy();
    expect(vi.mocked(saveExport)).not.toHaveBeenCalled();
  });

  it("a download cut short is never handed over", async () => {
    const h = await b17Harness();
    h.world.dataExport.mode = "short";
    render(h.wrap(<SettingsScreen page="data" />));
    press(await screen.findByTestId("export-download"));
    expect(await screen.findByText("The download didn't finish. Try again.")).toBeTruthy();
    expect(vi.mocked(saveExport)).not.toHaveBeenCalled();
  });

  it("no network says so", async () => {
    const h = await b17Harness();
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", (async (url: string, init?: RequestInit) => {
      if (String(url).includes(EXPORT_PATH)) throw new TypeError("Network request failed");
      return real(url, init);
    }) as typeof fetch);
    render(h.wrap(<SettingsScreen page="data" />));
    press(await screen.findByTestId("export-download"));
    expect(await screen.findByText(/can't reach Plansy/)).toBeTruthy();
    expect(vi.mocked(saveExport)).not.toHaveBeenCalled();
  });

  it("a phone that cannot share says what to do instead", async () => {
    const h = await b17Harness();
    vi.mocked(saveExport).mockResolvedValueOnce("unavailable");
    render(h.wrap(<SettingsScreen page="data" />));
    press(await screen.findByTestId("export-download"));
    expect(await screen.findByText(/This phone can't save the file/)).toBeTruthy();
    expect(screen.queryByText(/Your copy is ready/)).toBeNull();
  });
});

describe("helpers", () => {
  it("closingDay prefers dueBy, else the Nairobi day of deleteAt", () => {
    expect(closingDay({ dueBy: "2026-12-16", deleteAt: "2026-12-15T10:00:00Z" })).toBe("2026-12-16");
    expect(closingDay({ dueBy: null, deleteAt: "2026-12-15T20:59:00Z" })).toBe("2026-12-15");
    expect(closingDay({ dueBy: null, deleteAt: "2026-12-15T21:00:00Z" })).toBe("2026-12-16");
    expect(closingDay({ dueBy: null, deleteAt: null })).toBeNull();
    expect(closingDay({ dueBy: "soon", deleteAt: "nope" })).toBeNull();
  });

  it("exportError words the rate limit by its wait", async () => {
    const { ApiCallError } = await import("@tonightly/contracts");
    expect(exportError(new ApiCallError(429, "rate_limited", "x", 45))).toMatch(/in 45 seconds/);
    expect(exportError(new ApiCallError(429, "rate_limited", "x", 7200))).toMatch(/in 2 hours/);
    expect(exportError(new ApiCallError(429, "rate_limited", "x"))).toMatch(/in a little while/);
  });
});
