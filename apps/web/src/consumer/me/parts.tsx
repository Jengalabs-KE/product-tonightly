// Small parts that My account and its privacy page share (design review F18, F19, F21).
import type { ReactNode } from "react";
import { ApiCallError } from "@tonightly/contracts";
import { Text } from "@tonightly/ui-web/v2";
import "./me.css";

/** A group's name over its card: 13, grey, sentence case, and a real heading for a screen reader. */
export function GroupHead({ id, children }: { id?: string; children: string }) {
  return <h2 id={id} className="t-footnote lg3-h">{children}</h2>;
}

/** One card that is not a list of rows: its name above it, a line under it. */
export function Panel({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`}>
      <GroupHead id={`${id}-h`}>{title}</GroupHead>
      <div className="me-panel">{children}</div>
      {note ? <Text variant="footnote" as="p" className="lg3-f">{note}</Text> : null}
    </section>
  );
}

/**
 * What a failed change says first (F19). Only an answer from the server that says no is a plain "couldn't": when the
 * answer was lost, or the server broke on the way, the change may have been made, so it says only that.
 */
export function notDone(e: unknown, no: string, unsure: string): string {
  return e instanceof ApiCallError && e.status >= 400 && e.status < 500 ? no : unsure;
}

/** What a switch says is on now. Nobody asked yet is said too: it is not the same as a no. */
export function stateWords(granted: boolean | undefined): string {
  return granted === undefined ? "Not answered yet." : granted ? "On now." : "Off now.";
}
