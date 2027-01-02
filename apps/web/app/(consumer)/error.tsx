"use client";
import { usePathname } from "next/navigation";
import { ErrorState } from "@tonightly/ui-web";
import { loadErrorWords, pageName } from "@/src/consumer/lib/loadError";

// `retry`, not `reset`: reset only redraws the failed answer we already have; retry asks the server again.
export default function ConsumerError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="c-wrap c-narrow" style={{ paddingTop: "2rem" }}>
      <ErrorState kind="broke" {...loadErrorWords(pageName(usePathname() ?? ""))} onAction={() => retry()} />
    </div>
  );
}
