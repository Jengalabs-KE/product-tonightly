import { ExploreScreen } from "@/src/features/explore";
import { LostOnTab } from "@/src/features/me/Lost";
import { SearchEntry } from "@/src/features/search";

/** Explore, with a way in to the full search (chips, filters, map, Right Now). */
export default function ExploreTab() {
  return (
    <>
      <ExploreScreen entry={<SearchEntry />} />
      <LostOnTab />
    </>
  );
}
