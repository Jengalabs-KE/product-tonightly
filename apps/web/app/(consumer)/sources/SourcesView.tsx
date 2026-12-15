// pu1 (U1 `sources`): where Plansy's data comes from, drawn from the source registry, never a fixed list.
// A paused source says "Paused"; nothing from it shows as live anywhere else.
import Link from "next/link";
import { Notice, Text } from "@tonightly/ui-web";
import type { DataSource } from "@tonightly/contracts";
import type { U1Data } from "../_lib/u1/load";

const CADENCE = { hourly: "Hourly", daily: "Daily", weekly: "Weekly" } as const;
const LIST = { listStyle: "none", padding: 0, margin: 0 } as const;

type Group = { name: string; rows: DataSource[] };

/** Rows with the same group show as one line, in registry order. */
export function groupSources(registry: readonly DataSource[]): Group[] {
  const groups = new Map<string, Group>();
  for (const s of registry) {
    const g = groups.get(s.group) ?? { name: s.group, rows: [] };
    g.rows.push(s);
    groups.set(s.group, g);
  }
  return [...groups.values()];
}

/** "Weekly", "Paused", or "Weekly · Claimed pages paused" when only part of a group is off. */
export function groupState(g: Group): { text: string; paused: boolean } {
  const on = g.rows.filter((s) => s.state === "on");
  if (!on.length) return { text: "Paused", paused: true };
  const off = g.rows.filter((s) => s.state !== "on");
  return { text: [CADENCE[on[0]!.cadence], off.length ? `${off.map((s) => s.label).join(", ")} paused` : null].filter(Boolean).join(" · "), paused: false };
}

export function SourcesView({ data }: { data: U1Data }) {
  return (
    <div className="c-wrap" data-testid="sources-page">
      <div className="c-toolbar">
        <Link href="/">Back to Today</Link>
        <Text variant="title-1" as="h1">Where the data comes from</Text>
        <Text variant="body" color="text-2" as="p">
          Plansy shows going-out places, events and trends from these sources. We keep venue facts and counts, never people&apos;s names, handles or photos.
        </Text>
      </div>
      {data.status !== "ready" ? (
        <Notice tone="error">
          Sources didn&apos;t load. Something went wrong on our side. <Link href="/sources">Try again</Link>
        </Notice>
      ) : (
        <section aria-label="Sources" className="tn-card" style={{ marginTop: "1rem" }}>
          <ul style={LIST}>
            {groupSources(data.registry).map((g) => {
              const st = groupState(g);
              const gives = [...new Set(g.rows.map((s) => s.gives))].join("; ");
              return (
                <li key={g.name} className="c-row-between" data-source-group={g.name} style={{ padding: "0.75rem 1rem", gap: "1rem" }}>
                  <div>
                    <Text variant="label" as="p">{g.name}</Text>
                    <Text variant="caption" color="muted" as="p">{gives}</Text>
                  </div>
                  <Text variant="caption" color={st.paused ? "warning" : "muted"} as="span">{st.text}</Text>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <Text variant="caption" color="muted" as="p" style={{ marginTop: "1rem" }}>
        A venue can ask us to fix or remove its data; we act within 24 hours.
      </Text>
    </div>
  );
}
