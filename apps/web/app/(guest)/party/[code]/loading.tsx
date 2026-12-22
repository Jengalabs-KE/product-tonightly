import { HeroSkeleton, RsvpCardSkeleton, WhereSkeleton } from "../../_components/Skeleton";
import { Shell } from "../../_components/Shell";

/** Shown while the server reads the invite: its shape, and no party data. */
export default function PartyLoading() {
  return (
    <Shell>
      <HeroSkeleton />
      <WhereSkeleton />
      <RsvpCardSkeleton label="Opening the invite…" />
    </Shell>
  );
}
