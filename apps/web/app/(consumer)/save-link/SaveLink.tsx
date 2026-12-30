"use client";
// Paste a link, pick the place, save it to Want to go. The link is kept as a private note and never fetched.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { placeSearchFor, readShare, type ResponseOf } from "@tonightly/contracts";
import { Button, Notice, Text, TextField } from "@tonightly/ui-web";
import { joinMeta, kindLabel } from "@/src/consumer/lib/format";
import { errorText, useSession } from "@/src/consumer/session/SessionProvider";
import { COPY } from "./model";

type Found = ResponseOf<"searchPlaces">["places"][number];

// What was typed and picked before signing in, kept in this tab only and never in an address. `from` is the
// share the page was opened with, so a later share wins over what was kept.
const KEPT = "tn.savelink";
const KEPT_MS = 30 * 60_000;
type Kept = { from: string; pasted: string; term: string; pick: Found | null; at: number };

function readKept(initial: string): Kept | null {
  try {
    const k = JSON.parse(sessionStorage.getItem(KEPT) ?? "null") as Kept | null;
    // Sign-in comes back without the share in the address, so an empty `initial` matches too.
    return k && Date.now() - k.at < KEPT_MS && (initial === "" || initial === k.from) ? k : null;
  } catch {
    return null;
  }
}
/** `null` forgets. A browser that refuses storage only loses the way back. */
function writeKept(value: Kept | null) {
  try {
    if (value) sessionStorage.setItem(KEPT, JSON.stringify(value));
    else sessionStorage.removeItem(KEPT);
  } catch {
    // Refused or full: sign-in still works, the page just comes back empty.
  }
}

export function SaveLink({ initial }: { initial: string }) {
  const { state, api } = useSession();
  const router = useRouter();
  const [pasted, setPasted] = useState(initial);
  const first = readShare(initial);
  const [term, setTerm] = useState(first.ok ? first.words : "");
  // `places: null` is a search that failed, which is not the same as one that found nothing.
  const [found, setFound] = useState<{ term: string; places: Found[] | null } | null>(null);
  const [again, setAgain] = useState(0);
  const [areas, setAreas] = useState<ReadonlyMap<string, string>>(new Map());
  const [pick, setPick] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = pasted.trim() === "" ? null : readShare(pasted);
  const link = read?.ok ? read.link : null;
  const member = state.status === "signed-in" && state.me.kind === "member";

  // Read after mount (the server has no storage), and write only once that is done.
  const [from, setFrom] = useState<string | null>(null);
  useEffect(() => {
    const k = readKept(initial);
    if (k) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser has it; the server render cannot
      setPasted(k.pasted);
      setTerm(k.term);
      setPick(k.pick);
    }
    setFrom(k ? k.from : initial);
  }, [initial]);
  // Kept while signed out, however the person gets to sign-in (the button below or the one in the header).
  useEffect(() => {
    if (from !== null && !member && !saved && link) writeKept({ from, pasted, term, pick, at: Date.now() });
  }, [from, member, saved, link, pasted, term, pick]);

  useEffect(() => {
    const q = placeSearchFor(term);
    if (!link || !q) return;
    let live = true;
    const t = setTimeout(() => {
      // The ordinary going-out search; it never asks for everyday places.
      api.call("searchPlaces", { query: { ...q, limit: 10 } }).then((r) => live && setFound({ term, places: r.places }), () => live && setFound({ term, places: null }));
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [api, link, term, again]);

  // Area names tell two places of one name apart. Without them the rows still show the kind.
  const hasLink = !!link;
  useEffect(() => {
    if (!hasLink) return;
    let live = true;
    api.call("listAreas", { query: { city: "nairobi" } })
      .then((r) => { if (live) setAreas(new Map(r.areas.map((a) => [a.id, a.name]))); })
      .catch(() => {});
    return () => { live = false; };
  }, [api, hasLink]);

  const onPaste = (value: string) => {
    writeKept(null);
    setPasted(value);
    setPick(null);
    setFound(null);
    const r = readShare(value);
    setTerm(r.ok ? r.words : "");
  };

  const save = async () => {
    if (!link || !pick) return;
    if (!member) return router.push(`/sign-in?next=${encodeURIComponent("/save-link")}`);
    setBusy(true);
    setError(null);
    try {
      await api.call("createSave", { body: { placeId: pick.id, sourceLink: link } });
      writeKept(null);
      setSaved(true);
    } catch (e) {
      setError(errorText(e) || COPY.failed);
    } finally {
      setBusy(false);
    }
  };

  const here = found && found.term === term && placeSearchFor(term) ? found : null;
  const places = here?.places ?? null;
  if (saved) {
    return (
      <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem", maxWidth: 560 }}>
        <Notice tone="dusk">{COPY.saved}</Notice>
        <Button onClick={() => router.push("/me")}>Done</Button>
      </div>
    );
  }
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem", maxWidth: 560 }}>
      <Text variant="title-1" as="h1">{COPY.title}</Text>
      <Text variant="body" color="text-2" as="p">{COPY.sub}</Text>
      <TextField label="Link" icon="link" placeholder="Paste a link" value={pasted} onChange={(e) => onPaste(e.target.value)} inputMode="url" autoComplete="off" spellCheck={false} error={read && !read.ok ? read.message : undefined} />
      {state.status !== "signed-in" ? <Notice tone="dusk">{COPY.signIn}</Notice> : null}
      {link ? (
        <div className="c-stack">
          <Text variant="title-3" as="h2">{COPY.pick}</Text>
          <TextField id="save-place-name" label="Place name" hideLabel icon="magnifying-glass" placeholder="Name of the place" value={term} onChange={(e) => { setTerm(e.target.value); setPick(null); }} />
          {places && places.length === 0 ? <Text variant="body" color="text-2" as="p">{COPY.none}</Text> : null}
          {here && here.places === null ? (
            <Notice tone="warning">
              <p style={{ margin: "0 0 0.75rem" }}>{COPY.searchFailed}</p>
              <Button variant="secondary" size="sm" onClick={() => { document.getElementById("save-place-name")?.focus(); setFound(null); setAgain((n) => n + 1); }}>{COPY.searchAgain}</Button>
            </Notice>
          ) : null}
          <div role="radiogroup" aria-label={COPY.pick} className="c-stack">
            {(places ?? []).map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={pick?.id === p.id} className="c-panel-flat" style={{ textAlign: "left", outline: pick?.id === p.id ? "2px solid currentColor" : undefined }} onClick={() => setPick(p)}>
                <Text variant="body-lg" as="span">{p.name}</Text>
                <br />
                <Text variant="caption" color="text-2" as="span">{joinMeta([kindLabel(p.category, p.subcategory), p.areaId ? areas.get(p.areaId) : null])}</Text>
              </button>
            ))}
          </div>
          <Text variant="caption" color="text-2" as="p">{COPY.note}</Text>
        </div>
      ) : null}
      {error ? <Notice tone="dusk">{error}</Notice> : null}
      <Button onClick={save} disabled={!link || !pick} loading={busy}>{member || state.status === "signed-in" ? COPY.save : "Sign in to save"}</Button>
    </div>
  );
}
