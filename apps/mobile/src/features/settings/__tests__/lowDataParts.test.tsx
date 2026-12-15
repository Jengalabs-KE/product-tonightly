// pu1b (U1 `low-data`): the banner and the tap-to-load photo. One switch only (settings/lowData).
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppTheme } from "@/src/shell/AppTheme";
import { LowDataBanner, LowDataPhoto } from "../LowDataParts";

afterEach(cleanup);
const wrap = (n: React.ReactNode) => <AppTheme theme="light">{n}</AppTheme>;

describe("low data", () => {
  it("the banner says what is happening and Change opens Me", () => {
    const onChange = vi.fn();
    render(wrap(<LowDataBanner onChange={onChange} />));
    expect(screen.getByText("Low data is on. Photos load when you tap them.")).toBeTruthy();
    fireEvent.click(screen.getByText("Change"));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("with low data on, the photo and its credit wait for a tap", () => {
    render(wrap(<LowDataPhoto lowData uri="https://example.com/u1/a.jpg" credit="Photo: the venue's own site" alt="The terrace" height={200} />));
    expect(screen.queryByText("Photo: the venue's own site")).toBeNull();
    expect(document.querySelector('img[src="https://example.com/u1/a.jpg"]')).toBeNull();
    expect(screen.getByText("Tap to load the photo")).toBeTruthy();
    expect(screen.queryByText("No photo yet")).toBeNull();
    fireEvent.click(screen.getByLabelText("Load the photo"));
    expect(screen.getByText("Photo: the venue's own site")).toBeTruthy();
  });

  it("with low data off, the photo and credit show at once", () => {
    render(wrap(<LowDataPhoto lowData={false} uri="https://example.com/u1/a.jpg" credit="Photo: the venue's own site" alt="The terrace" height={200} />));
    expect(screen.getByText("Photo: the venue's own site")).toBeTruthy();
    expect(screen.queryByLabelText("Load the photo")).toBeNull();
  });
});
