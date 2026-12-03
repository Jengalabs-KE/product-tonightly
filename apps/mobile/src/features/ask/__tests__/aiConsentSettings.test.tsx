/**
 * C-AI in Settings > Privacy > Permissions: one tap to withdraw (its own row, against the words that
 * were agreed to), and turning it back on shows the full words first (docs/legal/07 rules 3 and 7).
 * Made-up account only.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPageView } from "../../settings";
import { b17Harness } from "../../me/__tests__/harness";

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

vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => vi.clearAllMocks());

describe("Settings > Permissions: Tilly and AI", () => {
  it("turns it off in one tap, as its own withdrawal row, and says nothing is wrong", async () => {
    const h = await b17Harness();
    await h.deps.api.call("recordConsent", { body: { type: "ai_chat", granted: true, wordingVersion: "c-ai-1", surface: "ios.ask" } });
    h.api.calls.length = 0;
    render(h.wrap(<SettingsPageView page="permissions" />));
    fireEvent.click(await screen.findByTestId("perm-ai_chat-off"));
    await waitFor(() => expect(h.api.callsTo("/me/consents").map((c) => c.body)).toEqual([{ type: "ai_chat", granted: false, wordingVersion: "c-ai-1", surface: "web.settings" }]));
    expect(await screen.findByTestId("perm-ai_chat-on")).toBeTruthy();
    expect(screen.queryByText(/couldn't|went wrong|not allowed/i)).toBeNull();
  });

  it("turning it back on shows the full words first, then records the yes", async () => {
    const h = await b17Harness();
    render(h.wrap(<SettingsPageView page="permissions" />));
    fireEvent.click(await screen.findByTestId("perm-ai_chat-on"));
    expect(await screen.findByText(/sends the words of your Ask, typed or spoken, to an AI provider/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("ask-ai_chat-yes"));
    await waitFor(() => expect(h.api.callsTo("/me/consents").map((c) => c.body)).toEqual([{ type: "ai_chat", granted: true, wordingVersion: "c-ai-1", surface: "web.settings" }]));
    expect(await screen.findByTestId("perm-ai_chat-off")).toBeTruthy();
  });
});
