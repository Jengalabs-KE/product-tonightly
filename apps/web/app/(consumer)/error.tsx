"use client";
import { ErrorState } from "@tonightly/ui-web";

export default function ConsumerError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="c-wrap c-narrow" style={{ paddingTop: "2rem" }}>
      <ErrorState kind="broke" onAction={() => reset()} />
    </div>
  );
}
