// pwalk1 M1: "Try again" must ask the server again. `reset` alone only redraws the same failed answer;
// Next's `retry` fetches the page afresh.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const shown = vi.hoisted(() => ({ onAction: null as null | (() => void) }));

vi.mock("@tonightly/ui-web", () => ({
  ErrorState: (p: { onAction: () => void }) => {
    shown.onAction = p.onAction;
    return null;
  },
}));

const { default: ConsumerError } = await import("./error");

describe("the error page's Try again", () => {
  it("asks the server for the page again", () => {
    const retry = vi.fn();
    const reset = vi.fn();
    const props = { error: new Error("down"), retry, reset };
    renderToStaticMarkup(<ConsumerError {...props} />);
    shown.onAction!();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(reset).not.toHaveBeenCalled();
  });
});
