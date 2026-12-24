// pwfix-takedowns: the decision form chooses nothing for the person, and Remove needs a reason.
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { adminActions } from "../../src/contract/admin.ts";

(globalThis as { React?: unknown }).React = React;
vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }) }));
vi.mock("@/src/server/actions.ts", () => ({ runAdminAction: vi.fn() }));
const { TakedownActForm } = await import("../../app/(console)/takedowns/[id]/TakedownActForm.tsx");
const { TargetPicker, savedText } = await import("../../app/(console)/takedowns/[id]/TargetPicker.tsx");

const id = "00000000-0000-4000-8000-000000000001";

describe("the decision on a takedown", () => {
  it.each([true, false])("starts with nothing chosen (hide offered: %s)", (canHide) => {
    const html = renderToStaticMarkup(<TakedownActForm requestId={id} canHide={canHide} legalNotice={false} />);
    expect(html).toMatch(/<select[^>]*name="action"[^>]*required|<select[^>]*required[^>]*name="action"/);
    expect(html).toContain('<option value="" selected="">Choose what to do</option>');
    expect(html.match(/selected=""/g)).toHaveLength(2); // the action and the opt-out scope, both empty
    expect(html.includes('value="hide"')).toBe(canHide);
  });

  it("remove needs a reason", () => {
    const act = adminActions["takedown.act"].input;
    expect(act.safeParse({ requestId: id, action: "remove" }).success).toBe(false);
    expect(act.safeParse({ requestId: id, action: "remove", reason: "The venue asked" }).success).toBe(true);
    expect(act.safeParse({ requestId: id, action: "hide" }).success).toBe(true);
  });
});

describe("the listings of a takedown", () => {
  it("says how to swap a wrong one once they are hidden", () => {
    const picker = (hidden: boolean) => renderToStaticMarkup(<TargetPicker requestId={id} links={[]} current={[{ table: "places", id, label: "Made-up Cafe" }]} found={[]} hidden={hidden} closed={false} />);
    expect(picker(true)).toContain("Wrong listing?");
    expect(picker(false)).not.toContain("Wrong listing?");
  });
  it("says what saving did", () => {
    expect(savedText({ shown_again: 1, still_hidden: 0 })).toBe("Listings saved. The one you took off is shown again.");
    expect(savedText({ shown_again: 0, still_hidden: 1 })).toContain("1 you took off stays hidden");
    expect(savedText({})).toBe("Listings saved.");
  });
});
