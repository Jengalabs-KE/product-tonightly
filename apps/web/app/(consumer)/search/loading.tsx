// Shown while the search route answers.
import { FindLoading } from "@/src/consumer/components/FindLoading";

export default function SearchLoading() {
  return (
    <div className="c-wrap" aria-busy="true" data-testid="search-loading">
      <h1 className="tn-sr">Search</h1>
      <p role="status" className="tn-sr">Searching…</p>
      <FindLoading map={false} />
    </div>
  );
}
