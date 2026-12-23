// Tag names read as people write them, not as slugs with the dashes taken out.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { tagLabel } from "../_lib/format";
import { TAG_OPTIONS } from "../_mock/state";

const label = (slug: string) => TAG_OPTIONS.find((t) => t.slug === slug)?.label;

describe("tag names", () => {
  it("are written properly on the venue page", () => {
    expect(label("m-pesa-accepted")).toBe("M-Pesa accepted");
    expect(label("lgbtq-friendly")).toBe("LGBTQ friendly");
    expect(label("step-free")).toBe("Step-free");
    expect(label("gluten-free-options")).toBe("Gluten-free options");
    expect(label("alcohol-free")).toBe("Alcohol-free");
    expect(label("well-lit-entrance")).toBe("Well-lit entrance");
    expect(label("live-music")).toBe("Live music");
  });
  it("also when the API sends the slug turned into words; its own names are kept", () => {
    expect(tagLabel("m-pesa-accepted", "M pesa accepted")).toBe("M-Pesa accepted");
    expect(tagLabel("cafe", "Café")).toBe("Café");
    expect(tagLabel("well-lit", "Well lit at night")).toBe("Well lit at night");
    expect(readFileSync(new URL("../_components/listing/DetailsCards.tsx", import.meta.url), "utf8")).toContain("{tagLabel(t.slug, t.label)}");
  });
});
