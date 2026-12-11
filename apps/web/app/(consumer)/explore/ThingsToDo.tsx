// Things to do on Explore: a short row of listed ones, each opening its page. Shows nothing when there
// are none or the list cannot be read.
import type { ActivityCard } from "@tonightly/contracts";
import type { ReactNode } from "react";
import { PlaceCard, Text } from "@tonightly/ui-web";
import { artVariant, joinMeta } from "@/src/consumer/lib/format";
import { DEFAULT_CITY } from "@/src/consumer/lib/config";
import { orUnavailable, serverApi } from "@/src/consumer/lib/server-api";
import { checkedLine, thingArt, thingPrice } from "@/src/consumer/lib/things";

export async function thingsToDo(): Promise<ActivityCard[]> {
  const { value } = await orUnavailable(serverApi(300).call("listActivities", { query: { city: DEFAULT_CITY.slug, limit: 8 } }), { activities: [] });
  return value.activities;
}

export function ThingsToDo({ things }: { things: ActivityCard[] }) {
  if (!things.length) return null;
  return (
    <section aria-label="Things to do" data-testid="things-to-do" style={{ marginTop: "1rem" }}>
      <Text variant="title-2" as="h2">Things to do</Text>
      <div className="c-grid" style={{ marginTop: "0.75rem" }}>
        {things.map((a) => {
          const checked = checkedLine(a.checkedAt);
          return (
            <PlaceCard key={a.id} name={a.title} meta={joinMeta([a.kindName, a.areaName, thingPrice(a)])}
              art={thingArt(a.kind)} artVariant={artVariant(a.id)} href={`/activities/${a.id}`} width="auto"
              footer={checked ? <Text variant="caption" color="muted">{checked}</Text> : undefined} />
          );
        })}
      </div>
    </section>
  );
}

/** The row goes under Trending now. With nothing to show, the page is exactly what it was without it. */
export function withThings(things: ActivityCard[], above: ReactNode): ReactNode {
  return things.length ? <>{above}<ThingsToDo things={things} /></> : above;
}
