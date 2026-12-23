"use client";
// Paste a link, pick the place, save it to Want to go. The link is kept as a private note and never fetched.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { placeSearchFor, readShare, type ResponseOf } from "@tonightly/contracts";
import { Button, Notice, Text, TextField } from "@tonightly/ui-web";
import { errorText, useSession } from "@/src/consumer/session/SessionProvider";
import { COPY } from "./model";
import "../explore/motion.css";

type Found = ResponseOf<"searchPlaces">["places"][number];

export function SaveLink({ initial }: { initial: string }) {
  const { state, api } = useSession();
  const router = useRouter();
  const [pasted, setPasted] = useState(initial);
  const first = readShare(initial);
  const [term, setTerm] = useState(first.ok ? first.words : "");
  const [found, setFound] = useState<{ term: string; places: Found[] } | null>(null);
  const [pick, setPick] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const read = pasted.trim() === "" ? null : readShare(pasted);
  const link = read?.ok ? read.link : null;
  const member = state.status === "signed-in" && state.me.kind === "member";

  useEffect(() => {
    const q = placeSearchFor(term);
    if (!link || !q) return;
    let live = true;
    const t = setTimeout(() => {
      // The ordinary going-out search; it never asks for everyday places.
      api.call("searchPlaces", { query: { ...q, limit: 10 } }).then((r) => live && setFound({ term, places: r.places }), () => live && setFound({ term, places: [] }));
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [api, link, term]);

  const onPaste = (value: string) => {
    setPasted(value);
    setPick(null);
    setFound(null);
    const r = readShare(value);
    setTerm(r.ok ? r.words : "");
  };

  const save = async () => {
    if (!link || !pick) return;
    if (!member) return router.push(`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`);
    setBusy(true);
    setError(null);
    try {
      await api.call("createSave", { body: { placeId: pick.id, sourceLink: link } });
      setSaved(true);
    } catch (e) {
      setError(errorText(e) || COPY.failed);
    } finally {
      setBusy(false);
    }
  };

  const places = found && found.term === term && placeSearchFor(term) ? found.places : null;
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
          <TextField label="Place name" hideLabel icon="magnifying-glass" placeholder="Name of the place" value={term} onChange={(e) => { setTerm(e.target.value); setPick(null); }} />
          {places && places.length === 0 ? <Text variant="body" color="text-2" as="p">{COPY.none}</Text> : null}
          <div role="radiogroup" aria-label={COPY.pick} className="c-stack">
            {(places ?? []).map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={pick?.id === p.id} className="c-panel-flat c-pick" style={{ textAlign: "left", outline: pick?.id === p.id ? "2px solid currentColor" : undefined }} onClick={() => setPick(p)}>
                <Text variant="body-lg" as="span">{p.name}</Text>
                <br />
                <Text variant="caption" color="text-2" as="span">{p.subcategory ?? p.category}</Text>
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
