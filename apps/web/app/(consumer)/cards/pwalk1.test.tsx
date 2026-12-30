// pwalk1 m7: a long place or event name is not cut after two lines on its link picture. Made-up names.
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { linkCard } from "@/app/(guest)/_og/card";
import { shareCard } from "@/src/consumer/lib/share-card";

const drawn = vi.hoisted(() => ({ last: null as unknown }));
vi.mock("next/og", () => ({
  ImageResponse: class extends Response {
    constructor(element: unknown) {
      super("");
      drawn.last = element;
    }
  },
}));

type Style = { fontSize?: number; lineClamp?: number };
type Node = ReactElement<{ style?: Style; children?: unknown }>;
/** The title is the one element that is cut after a number of lines. */
function title(node: unknown): { style: Style; text: string } | null {
  if (Array.isArray(node)) return node.map(title).find(Boolean) ?? null;
  const props = (node as Node | null)?.props;
  if (!props) return null;
  if (props.style?.lineClamp) return { style: props.style, text: String(props.children) };
  return title(props.children);
}

const LONG = "The Very Long Made Up Rooftop Garden Kitchen and Listening Room of Test Hill";

describe("a long name on a link picture", () => {
  it("gets three lines and smaller letters and stays whole; short names and plan pictures are as before", async () => {
    await shareCard({ title: LONG });
    expect(title(drawn.last)).toMatchObject({ text: LONG, style: { lineClamp: 3, fontSize: 56 } });
    await shareCard({ title: "Test Lounge" });
    expect(title(drawn.last)!.style).toMatchObject({ lineClamp: 3, fontSize: 72 });
    await linkCard({ overline: "o", title: LONG, when: "w", cta: "c" });
    expect(title(drawn.last)!.style).toMatchObject({ lineClamp: 2, fontSize: 72 });
  });
});
