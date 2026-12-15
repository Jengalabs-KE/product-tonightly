import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { memoryKv } from "@/src/shell/kv.web";
import { LOW_DATA_KEY as HUB_KEY, useLowData as useHubLowData } from "../hub/lowData";
import { LOW_DATA_KEY, loadLowData, resetLowData, setLowData, useLowData } from "../../settings/lowData";

function Reader() {
  return <span data-testid="reader">{useHubLowData() ? "on" : "off"}</span>;
}

describe("one low-data switch", () => {
  beforeEach(() => resetLowData());
  afterEach(cleanup);

  it("the screens' hook is the Settings hook, on the same key", () => {
    expect(useHubLowData).toBe(useLowData);
    expect(HUB_KEY).toBe(LOW_DATA_KEY);
  });

  it("a switch set through the Settings code is read by the Today, Explore, place and event hook", async () => {
    const kv = memoryKv();
    render(<Reader />);
    expect(screen.getByTestId("reader").textContent).toBe("off");
    await act(async () => setLowData(true, kv));
    expect(screen.getByTestId("reader").textContent).toBe("on");
    expect(kv.data[LOW_DATA_KEY]).toBe("1");
    await act(async () => setLowData(false, kv));
    expect(screen.getByTestId("reader").textContent).toBe("off");
    expect(kv.data[LOW_DATA_KEY]).toBeUndefined();
  });

  it("survives a restart: the saved value is read back", async () => {
    const kv = memoryKv({ [LOW_DATA_KEY]: "1" });
    await act(async () => void (await loadLowData(kv)));
    render(<Reader />);
    expect(screen.getByTestId("reader").textContent).toBe("on");
  });

  it("the old second key is no longer used", async () => {
    const kv = memoryKv({ "tonightly.settings.low-data": "1" });
    await act(async () => void (await loadLowData(kv)));
    render(<Reader />);
    expect(screen.getByTestId("reader").textContent).toBe("off");
  });
});
