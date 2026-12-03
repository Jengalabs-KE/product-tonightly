// Shown while the next Explore reply loads.
import { Text } from "@tonightly/ui-web";

export function ExploreLoading() {
  // A div, not a p: the kit's body text is itself a paragraph.
  return (
    <div role="status" aria-busy="true" data-testid="explore-loading">
      <Text variant="body" color="muted">Finding things to do…</Text>
    </div>
  );
}
