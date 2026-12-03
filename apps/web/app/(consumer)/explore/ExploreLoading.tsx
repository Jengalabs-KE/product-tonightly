// Shown while the next Explore reply loads.
import { Text } from "@tonightly/ui-web";

export function ExploreLoading() {
  return (
    <p role="status" aria-busy="true" data-testid="explore-loading" style={{ margin: 0 }}>
      <Text variant="body" color="muted">Finding things to do…</Text>
    </p>
  );
}
