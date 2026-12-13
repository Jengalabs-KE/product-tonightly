// The plan page's live line (pb7): polling, offline and a failed refresh each say what is true.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LiveLine, webLiveLine } from "../LiveLine";

const AT = new Date(2026, 11, 11, 20, 12).getTime();

describe("live line on the web plan page", () => {
  it("says when the plan was updated and how often it checks", () => {
    expect(webLiveLine({ offline: false, stale: false, at: AT })).toEqual({ kind: "polling", text: "Updated 8:12pm. Checks again every 15 seconds.", retry: false });
  });
  it("offline wins over a failed refresh, and neither offers a retry that can't work", () => {
    expect(webLiveLine({ offline: true, stale: true, at: AT })).toEqual({ kind: "offline", text: "You're offline. Showing the plan from 8:12pm.", retry: false });
  });
  it("a failed refresh keeps the plan and offers Try again", () => {
    const html = renderToStaticMarkup(<LiveLine offline={false} stale at={AT} onRetry={() => undefined} />);
    expect(html).toContain("This didn&#x27;t update. Showing the plan from 8:12pm.");
    expect(html).toContain("Try again");
    expect(html).toContain('data-live="stale"');
    expect(html).toContain('role="status"');
  });
});
