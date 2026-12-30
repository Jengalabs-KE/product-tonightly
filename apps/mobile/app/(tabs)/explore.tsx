import { useRouter } from "expo-router";
import { ExploreScreen } from "@/src/features/explore";
import { LostOnTab } from "@/src/features/me/Lost";

/** Explore. The full search (things to do, tags, group size) opens from its filters sheet. */
export default function ExploreTab() {
  const router = useRouter();
  return (
    <>
      <ExploreScreen onFullSearch={() => router.push("/search" as never)} />
      <LostOnTab />
    </>
  );
}
