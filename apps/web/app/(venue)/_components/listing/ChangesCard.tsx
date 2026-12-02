"use client";
/** Who on the team changed what (B44v's change log), newest first. Every edit is logged on the server. */
import { useEffect, useState } from "react";
import { Text } from "@tonightly/ui-web";
import { errorText } from "../../_lib/errors";
import { ago } from "../../_lib/format";
import { useVenueSession } from "../../_lib/session";
import { changeLine } from "../../_lib/changes";
import type { VenueChange } from "../../_lib/types";
import { useVenueArea } from "../VenueArea";
import { Section } from "../ui";

export function ChangesCard({ refreshKey }: { refreshKey: string | null }) {
  const { venue } = useVenueSession();
  const { placeId } = useVenueArea();
  const [changes, setChanges] = useState<VenueChange[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    venue("listVenueChanges", { params: { placeId } })
      .then((r) => live && (setChanges(r.changes.slice(0, 10)), setError(null)))
      .catch((e: unknown) => live && setError(errorText(e)));
    return () => {
      live = false;
    };
  }, [venue, placeId, refreshKey]);

  return (
    <Section id="changes" title="Recent changes" intro="Every change your team makes is recorded here.">
      {error ? <Text variant="caption" color="muted">{error}</Text> : null}
      {changes && !changes.length ? <Text variant="caption" color="muted">No changes yet.</Text> : null}
      {changes?.length ? (
        <ul className="v-stack">
          {changes.map((c, i) => (
            <li key={`${c.at}-${i}`}>
              <Text variant="label" as="span" className="v-block">{changeLine(c)}</Text>
              <Text variant="caption" color="muted" as="span">{ago(c.at)}</Text>
            </li>
          ))}
        </ul>
      ) : null}
    </Section>
  );
}
