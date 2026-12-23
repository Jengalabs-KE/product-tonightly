// Shown while the search route answers: grey blocks in the shape of what is coming (design/MOTION.md).
import { Skeleton, Text } from "@tonightly/ui-web";

export default function SearchLoading() {
  return (
    <div className="c-wrap" aria-busy="true" data-testid="search-loading">
      <div className="c-toolbar">
        <Text variant="title-1" as="h1">Search</Text>
        <p role="status" className="tn-sr">Searching…</p>
        {/* The search box, three rows of chips, the Filters line and the count with its List or Map switch,
            each as high as the real one, so the results land where the cards were waiting. */}
        <Skeleton height={52} radius={14} />
        <Skeleton height={30} radius={15} />
        <Skeleton height={30} radius={15} />
        <Skeleton height={30} radius={15} />
        <Skeleton height={20} width="22%" />
        <Skeleton height={50} radius={25} />
      </div>
      <ul aria-hidden style={{ listStyle: "none", padding: 0, display: "grid", gap: "0.75rem", marginTop: "1rem" }}>
        {[0, 1, 2, 3].map((i) => (
          // As high as a result card: its kind, its name and one line about it.
          <li key={i} className="tn-card" style={{ padding: "0.75rem 1rem", height: "5.875rem", display: "flex", flexDirection: "column", justifyContent: "center", gap: 10 }}>
            <Skeleton width="30%" height={12} />
            <Skeleton width="65%" height={18} />
            <Skeleton width="50%" height={14} />
          </li>
        ))}
      </ul>
    </div>
  );
}
