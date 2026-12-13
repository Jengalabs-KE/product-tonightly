// The vibe tags people put on their Takes (pt26, plan/17 T26), on the place page. Each one links to
// Explore with that vibe chip on. Only what live Takes carry (the API's `vibes`); nothing when none.
import { VIBE_TAGS } from "@tonightly/contracts";
import { Text } from "@tonightly/ui-web";
import { ChipLink } from "@/src/consumer/components/links";

const LABEL = new Map<string, string>(VIBE_TAGS.map((v) => [v.slug, v.label]));

/** The known vibe tags among `slugs`, in the order given (most used first), with their names. */
export function vibesOf(slugs: readonly string[] | null | undefined): Array<{ slug: string; label: string }> {
  return [...new Set(slugs ?? [])].flatMap((slug) => {
    const label = LABEL.get(slug);
    return label ? [{ slug, label }] : [];
  });
}

export function PlaceVibes({ vibes }: { vibes: readonly string[] | null | undefined }) {
  const list = vibesOf(vibes);
  if (!list.length) return null;
  return (
    <section aria-labelledby="vibes-h" data-testid="place-vibes">
      <Text variant="title-3" as="h2" id="vibes-h">The vibe</Text>
      <Text variant="caption" color="muted" as="p" style={{ marginTop: 2 }}>From people&apos;s Takes here.</Text>
      <nav className="tn-chips" aria-label="Vibe" style={{ marginTop: "0.5rem" }}>
        {list.map((v) => <ChipLink key={v.slug} href={`/explore?vibe=${v.slug}`} size="sm" variant="soft">{v.label}</ChipLink>)}
      </nav>
    </section>
  );
}
