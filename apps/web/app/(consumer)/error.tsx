"use client";
import { ErrorState } from "@tonightly/ui-web";

// `retry`, not `reset`: reset only redraws the failed answer we already have; retry asks the server again.
export default function ConsumerError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="c-wrap c-narrow" style={{ paddingTop: "2rem" }}>
      <ErrorState kind="broke" onAction={() => retry()} />
    </div>
  );
}
