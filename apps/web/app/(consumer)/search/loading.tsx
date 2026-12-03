// Shown while the search route answers.
import { Text } from "@tonightly/ui-web";

export default function SearchLoading() {
  return (
    <div className="c-wrap" aria-busy="true" data-testid="search-loading">
      <Text variant="title-1" as="h1">Search</Text>
      <p role="status"><Text variant="body" color="muted">Searching…</Text></p>
    </div>
  );
}
