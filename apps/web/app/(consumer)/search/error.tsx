"use client";
// The page broke while it was drawn (a call that failed shows its own words in the page).
import { ErrorState } from "@tonightly/ui-web";
import { loadErrorWords } from "@/src/consumer/lib/loadError";

// `retry` asks the server again; `reset` would only redraw the failed answer.
export default function SearchError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="c-wrap" data-testid="search-crash">
      <ErrorState kind="broke" {...loadErrorWords("your search")} onAction={() => retry()} />
    </div>
  );
}
