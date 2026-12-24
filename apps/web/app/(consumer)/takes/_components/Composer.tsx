"use client";
// Write a Take on the web (docs/product/06 G1, G2, G5; the same fields and rules as the phone's composer):
// overall stars in half steps, tags, the details for this kind of place (collapsed), a few words, photos
// with the consent tick, and the safety-report mark. Voice notes and the Visited check are in the app.
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Chip, Notice, Skeleton, Text, TextField, Toggle } from "@tonightly/ui-web";
import "@/src/consumer/me/press.css";
import { ButtonLink } from "@/src/consumer/components/links";
import { API_URL } from "@/src/consumer/lib/config";
import { deviceId, useSession } from "@/src/consumer/session/SessionProvider";
import {
  blocker, cleanCustomTag, cleanDish, composeCalls, createBody, markCleared, EMPTY, MAX_CUSTOM_TAGS, MAX_DISH_CHARS, MAX_DISHES, MAX_PHOTOS, MAX_TAGS, MAX_TEXT, overallLabel,
  photoFor, postedLine, PROMPTS, quickTagSlugs, starTap, tagLabelOf, targetFromQuery, toggle, toggleDish, whoSeesLine, withAddedPhoto,
  type Audience, type Criteria, type CriterionKey, type Draft, type Photo, type PopularDishes, type TagGroups, type Target,
} from "../_lib/compose";
import { CallError, MAX_PHOTO_BYTES, UUID } from "../_lib/takes";
import { UNDO_MS } from "../_lib/feed";

// Module scope: the clock is read in event handlers, never while drawing.
const nowMs = () => Date.now();

const SESSION_KEY = "tn.session.v1";
function storedToken(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? ((JSON.parse(raw) as { accessToken?: string }).accessToken ?? null) : null;
  } catch {
    return null;
  }
}

/** Re-draws a picked photo as a JPEG, which leaves its location and camera details behind. */
async function cleanPhoto(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bmp.width * scale));
  canvas.height = Math.max(1, Math.round(bmp.height * scale));
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
  if (!blob) throw new Error("no image");
  return blob;
}

export function Composer() {
  const q = useSearchParams();
  const target = targetFromQuery(q);
  const planParam = q.get("planId");
  const planId = planParam && UUID.test(planParam) ? planParam : undefined;
  if (!target) {
    return (
      <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem" }} data-testid="take-no-target">
        <Text variant="title-2" as="h1">Pick a place to review</Text>
        <Text variant="body" color="text-2" as="p">Open a place or an event, then choose Write a Take.</Text>
        <ButtonLink href="/search" variant="secondary">Find a place</ButtonLink>
      </div>
    );
  }
  return <ComposerFor target={target} planId={planId} />;
}

function ComposerFor({ target, planId }: { target: Target; planId?: string }) {
  const router = useRouter();
  const { api } = useSession();
  const getToken = useCallback(async () => {
    await api.call("getMe").catch(() => undefined);
    return storedToken();
  }, [api]);
  const calls = useMemo(() => composeCalls(API_URL, getToken, deviceId()), [getToken]);

  const [d, setD] = useState<Draft>(EMPTY);
  const [name, setName] = useState<string | null>(null);
  const [criteria, setCriteria] = useState<Criteria | "error" | null>(null);
  const [tags, setTags] = useState<TagGroups | "error" | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [showTags, setShowTags] = useState(false);
  const [customTag, setCustomTag] = useState("");
  const [dish, setDish] = useState("");
  const [popular, setPopular] = useState<PopularDishes["dishes"]>([]);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discardAsk, setDiscardAsk] = useState(false);
  const postingRef = useRef(false);
  // "Your Take is up": Undo stays open for UNDO_MS, then the page moves on to the Take.
  const [posted, setPosted] = useState<{ id: string; at: number; held: boolean } | null>(null);
  const [audience, setAudience] = useState<Audience | null>(null);
  const [undoing, setUndoing] = useState(false);
  const files = useRef<HTMLInputElement>(null);
  const previews = useRef(new Set<string>());

  useEffect(() => {
    void calls.name(target).then(setName, () => undefined);
    void calls.criteria(target).then(setCriteria, () => setCriteria("error"));
    void calls.tags().then(setTags, () => setTags("error"));
    // The picker works without them: a person can always type their own.
    void calls.dishes(target).then((r) => setPopular(r.dishes), () => setPopular([]));
  }, [calls, target.kind, target.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Who sees Takes, read again on coming back to this tab: the setting opens in another one, so nothing typed is lost.
  const readAudience = useCallback(() => void api.call("getMyProfile").then((p) => setAudience(p.privacy.takes), () => setAudience(null)), [api]);
  useEffect(() => {
    readAudience();
    window.addEventListener("focus", readAudience);
    return () => window.removeEventListener("focus", readAudience);
  }, [readAudience]);
  // Photo previews are dropped when the page closes.
  useEffect(() => {
    const set = previews.current;
    return () => {
      for (const u of set) URL.revokeObjectURL(u);
    };
  }, []);

  const label = name ?? (target.kind === "place" ? "this place" : "this event");
  const groups = useMemo(() => (tags && tags !== "error" ? tags.groups : []), [tags]);
  const tagLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of groups) for (const t of g.tags) m.set(t.slug, tagLabelOf(t.slug, t.label));
    return m;
  }, [groups]);
  const quick = useMemo(() => quickTagSlugs(groups, d.tags), [groups, d.tags]);
  const why = blocker(d);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = [...(e.target.files ?? [])].slice(0, MAX_PHOTOS - d.photos.length);
    e.target.value = "";
    for (const file of picked) {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const previewUrl = URL.createObjectURL(file);
      previews.current.add(previewUrl);
      const added = photoFor(file, id, previewUrl);
      setD((x) => withAddedPhoto(x, added));
      if (added.problem) continue;
      let next: Partial<Photo> = { state: "failed" };
      try {
        const clean = await cleanPhoto(file);
        if (clean.size > MAX_PHOTO_BYTES) throw new Error("too big");
        const link = await calls.uploadLink(clean.size);
        await calls.upload(link, clean);
        next = { path: link.path, state: "ready" };
      } catch {
        // Left as failed: the notice below says so.
      }
      setD((x) => ({ ...x, photos: x.photos.map((p) => (p.id === id ? { ...p, ...next } : p)) }));
    }
  };

  const post = async () => {
    // A ref, not state: two clicks in one frame must not post twice.
    if (why || postingRef.current) return;
    postingRef.current = true;
    setPosting(true);
    setError(null);
    const body = createBody(d, target, planId);
    try {
      const { take } = await calls.createTake(body);
      setPosted({ id: take.id, at: nowMs(), held: take.status === "hidden_pending" });
      readAudience();
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work on our side. Try again in a moment.");
      if (e instanceof CallError) setD((x) => markCleared(x, body.photos, e.issues));
    } finally {
      postingRef.current = false;
      setPosting(false);
    }
  };

  useEffect(() => {
    if (!posted || undoing) return undefined;
    const t = setTimeout(() => router.replace(`/takes/${posted.id}`), Math.max(0, posted.at + UNDO_MS - nowMs()));
    return () => clearTimeout(t);
  }, [posted, undoing, router]);

  const undo = async () => {
    if (!posted || undoing) return;
    setUndoing(true);
    setError(null);
    try {
      await calls.deleteTake(posted.id);
      setPosted(null);
    } catch (e) {
      // The Take is still up: say so, and give the full window again to read it or retry.
      setError(e instanceof Error ? `We couldn't undo it: ${e.message}` : "We couldn't undo it. Open the Take to delete it.");
      setPosted((p) => (p ? { ...p, at: nowMs() } : p));
    } finally {
      setUndoing(false);
    }
  };

  const untouched = JSON.stringify({ ...d, photos: [] }) === JSON.stringify(EMPTY) && d.photos.length === 0;
  const crit = criteria && criteria !== "error" ? criteria : null;
  return (
    <ComposerView
      view={{ tagsLoading: tags === null, name: label, from: planId ? "From your plan" : target.kind === "event" ? "Event" : "Place", d, quick, tagLabel, groups, tagsFailed: tags === "error", crit, critFailed: criteria === "error", showDetails, showTags, customTag, dish, popular, posting, error, why, discardAsk, photosFull: d.photos.length >= MAX_PHOTOS, posted: !!posted, undoing, audience, held: !!posted?.held, targetKind: target.kind }}
      on={{
        stars: (v) => setD((x) => ({ ...x, overall: v })),
        tag: (slug) => setD((x) => ({ ...x, tags: toggle(x.tags, slug, MAX_TAGS) })),
        removeCustom: (t) => setD((x) => ({ ...x, customTags: x.customTags.filter((y) => y !== t) })),
        addCustom: () => {
          const t = cleanCustomTag(customTag);
          if (t) setD((x) => ({ ...x, customTags: toggle(x.customTags, t, MAX_CUSTOM_TAGS) }));
          setCustomTag("");
        },
        customTag: setCustomTag,
        dish: (name) => setD((x) => ({ ...x, dishes: toggleDish(x.dishes, name) })),
        dishInput: setDish,
        addDish: () => {
          setD((x) => (x.dishes.some((y) => y.toLowerCase() === cleanDish(dish).toLowerCase()) ? x : { ...x, dishes: toggleDish(x.dishes, dish) }));
          setDish("");
        },
        criterion: (k, v) => setD((x) => {
          const next = { ...x.criteria };
          if (v === undefined) delete next[k];
          else next[k] = v;
          return { ...x, criteria: next };
        }),
        text: (t) => setD((x) => ({ ...x, text: t })),
        addPhotos: () => files.current?.click(),
        removePhoto: (id) => setD((x) => ({ ...x, photos: x.photos.filter((p) => p.id !== id) })),
        consent: (v) => setD((x) => ({ ...x, photoConsent: v })),
        safety: (v) => setD((x) => ({ ...x, isSafetyReport: v })),
        toggleDetails: () => setShowDetails((s) => !s),
        toggleTags: () => setShowTags((s) => !s),
        post: () => void post(),
        // Already posted: leaving keeps it, so go to the Take rather than ask about discarding.
        close: () => (posted ? router.replace(`/takes/${posted.id}`) : untouched ? router.back() : setDiscardAsk(true)),
        keep: () => setDiscardAsk(false),
        drop: () => router.back(),
        undo: () => void undo(),
        see: () => posted && router.replace(`/takes/${posted.id}`),
      }}
      fileInput={<input ref={files} type="file" accept="image/*" multiple hidden onChange={(e) => void pick(e)} data-testid="photo-input" />}
    />
  );
}

export type ComposerViewState = {
  name: string; from: string; d: Draft; quick: string[]; tagLabel: Map<string, string>; groups: TagGroups["groups"]; tagsFailed: boolean;
  /** The shared tag list is on its way: the row holds room for it. */
  tagsLoading?: boolean;
  crit: Criteria | null; critFailed: boolean; showDetails: boolean; showTags: boolean; customTag: string; posting: boolean;
  /** T31: the dish being typed, and dishes others tagged here. */
  dish: string; popular: { name: string; takes: number }[];
  error: string | null; why: string | null; discardAsk: boolean; photosFull: boolean;
  /** Just posted: the toast with Undo replaces the Post button. */
  posted?: boolean; undoing?: boolean;
  /** Who sees this person's Takes, and whether the posted one waits for a check. */
  audience?: Audience | null; held?: boolean; targetKind?: Target["kind"];
};
export type ComposerActions = {
  stars: (v: number) => void; tag: (slug: string) => void; removeCustom: (t: string) => void; addCustom: () => void; customTag: (s: string) => void;
  dish: (name: string) => void; dishInput: (s: string) => void; addDish: () => void;
  criterion: (k: CriterionKey, v: number | undefined) => void; text: (t: string) => void; addPhotos: () => void; removePhoto: (id: string) => void;
  consent: (v: boolean) => void; safety: (v: boolean) => void; toggleDetails: () => void; toggleTags: () => void; post: () => void;
  close: () => void; keep: () => void; drop: () => void; undo?: () => void; see?: () => void;
};

/** v3 `take-posted`: the Take is up and who sees it; Undo for ten seconds, or go and see it. Announced politely. */
export function PostedToast({ line, undoing, onUndo, onSee }: { line: string; undoing: boolean; onUndo: () => void; onSee: () => void }) {
  // Undo is off while it runs, which drops its focus: if it fails, Undo gets it back, unless the person has moved on.
  const toast = useRef<HTMLDivElement>(null);
  const wasUndoing = useRef(false);
  useEffect(() => {
    const lost = !document.activeElement || document.activeElement === document.body;
    if (wasUndoing.current && !undoing && lost) toast.current?.querySelector<HTMLElement>('[data-testid="take-undo"]')?.focus();
    wasUndoing.current = undoing;
  }, [undoing]);
  return (
    <div ref={toast} role="status" className="c-panel-flat" data-testid="take-posted" style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
      <Text variant="body" as="p" id="take-posted-line" style={{ flex: "1 1 14rem" }}>{line}</Text>
      {/* The form has gone, so focus lands on Undo rather than falling back to the page. */}
      <Button size="sm" variant="ghost" loading={undoing} disabled={undoing} onClick={onUndo} data-testid="take-undo" aria-describedby="take-posted-line" autoFocus>Undo</Button>
      <Button size="sm" variant="secondary" disabled={undoing} onClick={onSee}>See your Take</Button>
    </div>
  );
}

/** The whole form, drawn from plain values (tests render it). */
export function ComposerView({ view: v, on, fileInput }: { view: ComposerViewState; on: ComposerActions; fileInput?: React.ReactNode }) {
  const { d } = v;
  // Back from Undo, the toast that held focus is gone: the form's question takes it, so it does not fall to the page.
  const question = useRef<HTMLDivElement>(null);
  const wasPosted = useRef(false);
  useEffect(() => {
    if (wasPosted.current && !v.posted) question.current?.focus();
    wasPosted.current = !!v.posted;
  }, [v.posted]);
  if (v.posted) {
    // Posted: the toast stands in for the form, so nothing typed now is lost when the page moves on. Undo brings the
    // form back with every word in it.
    return (
      <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem", maxWidth: 560 }} data-testid="take-composer">
        <div className="c-wrap-row" style={{ justifyContent: "space-between" }}>
          <Text variant="title-3" as="h1">Your Take</Text>
          <Button variant="ghost" size="sm" onClick={on.close}>Close</Button>
        </div>
        <Text variant="body" color="muted" as="p">{v.name}</Text>
        <PostedToast line={postedLine(v.audience ?? null, !!v.held)} undoing={!!v.undoing} onUndo={() => on.undo?.()} onSee={() => on.see?.()} />
        {v.error ? <Notice tone="error">{v.error}</Notice> : null}
      </div>
    );
  }
  return (
    <div className="c-wrap c-narrow c-stack" style={{ paddingTop: "2rem", maxWidth: 560 }} data-testid="take-composer">
      <div className="c-wrap-row" style={{ justifyContent: "space-between" }}>
        <Text variant="title-3" as="h1">Your Take</Text>
        <Button variant="ghost" size="sm" onClick={on.close}>Close</Button>
      </div>
      {v.discardAsk ? (
        <Notice tone="warning">
          <Text variant="label" as="p">Drop this Take?</Text>
          <Text variant="body" color="text-2" as="p">Your stars, words and photos go. Nothing is posted.</Text>
          <div className="c-wrap-row">
            <Button size="sm" variant="secondary" onClick={on.drop}>Drop it</Button>
            <Button size="sm" variant="ghost" onClick={on.keep}>Keep writing</Button>
          </div>
        </Notice>
      ) : null}

      <div ref={question} tabIndex={-1}>
        <Text variant="title-3" as="h2">{`How was ${v.name}?`}</Text>
        <Text variant="caption" color="muted" as="p">{v.from}</Text>
      </div>

      <Stars value={d.overall} onChange={on.stars} />

      <div className="c-wrap-row" role="group" aria-label="Tags">
        {v.quick.map((slug) => (
          <Chip key={slug} size="sm" selected={d.tags.includes(slug)} onClick={() => on.tag(slug)}>{v.tagLabel.get(slug) ?? tagLabelOf(slug)}</Chip>
        ))}
        {v.tagsLoading ? [96, 72, 104, 84, 90, 68].map((w, i) => <Skeleton key={i} width={w} height={30} radius={15} />) : null}
        {d.customTags.map((t) => <Chip key={`c-${t}`} size="sm" selected onClick={() => on.removeCustom(t)}>{t}</Chip>)}
        <Chip size="sm" icon="plus" onClick={on.toggleTags}>More tags</Chip>
      </div>
      {v.tagsFailed ? <Notice tone="plain" icon="clock">The tag list opens soon.</Notice> : null}
      {v.showTags ? (
        <div className="c-stack" data-testid="tag-list">
          {v.groups.map((g) => (
            <div key={g.group} className="c-stack">
              <Text variant="overline" color="muted" as="h3">{g.group}</Text>
              <div className="c-wrap-row">
                {g.tags.map((t) => <Chip key={t.slug} size="sm" selected={d.tags.includes(t.slug)} onClick={() => on.tag(t.slug)}>{tagLabelOf(t.slug, t.label)}</Chip>)}
              </div>
            </div>
          ))}
          <TextField label="Your own tag" value={v.customTag} onChange={(e) => on.customTag(e.target.value)} maxLength={40} placeholder="Like “Best chapati in town”" />
          <div>
            <Button size="sm" variant="secondary" disabled={!cleanCustomTag(v.customTag) || d.customTags.length >= MAX_CUSTOM_TAGS} onClick={on.addCustom}>Add tag</Button>
          </div>
          <Text variant="caption" color="muted" as="p">{`Up to ${MAX_CUSTOM_TAGS} of your own. A new tag joins the shared list once enough people use it.`}</Text>
        </div>
      ) : null}

      <DishPicker v={v} on={on} />

      <Button variant="ghost" size="sm" icon="sliders-horizontal" aria-expanded={v.showDetails} onClick={on.toggleDetails}>
        {v.showDetails ? "Hide the details" : "Rate the details (optional)"}
      </Button>
      {v.showDetails ? (
        <div className="c-panel-flat" data-testid="details">
          {v.crit ? [...v.crit.criteria, ...v.crit.optional].map((k) => (
            <Dots key={k.key} label={k.label} value={d.criteria[k.key]} onChange={(n) => on.criterion(k.key, n)} />
          )) : v.critFailed ? <Notice tone="plain" icon="clock">Details open soon.</Notice> : <DetailsSkeleton />}
        </div>
      ) : null}

      <div className="c-stack">
        <label htmlFor="take-text" className="tn-field-label">A few words (optional)</label>
        <textarea id="take-text" className="tn-field-input" rows={4} placeholder={PROMPTS[0]} value={d.text} maxLength={MAX_TEXT + 50} onChange={(e) => on.text(e.target.value)} />
        {d.text.length > MAX_TEXT - 200 ? <Text variant="caption" color="muted" as="p">{`${d.text.length} of ${MAX_TEXT}`}</Text> : null}
        {!d.text ? (
          <div className="c-wrap-row">
            {PROMPTS.map((p) => <Chip key={p} size="sm" onClick={() => on.text(`${p} `)}>{p}</Chip>)}
          </div>
        ) : null}
      </div>

      <div className="c-stack">
        <div className="c-wrap-row">
          {d.photos.map((p) => (
            <div key={p.id} style={{ position: "relative", width: 64, height: 64 }}>
              <img src={p.previewUrl} alt={p.state === "failed" ? "Photo, failed to upload" : "Photo"} width={64} height={64} style={{ objectFit: "cover", borderRadius: 8, opacity: p.state === "ready" ? 1 : 0.5 }} />
              <button type="button" className="c-press" aria-label="Remove photo" onClick={() => on.removePhoto(p.id)} style={{ position: "absolute", top: 0, right: 0 }}>×</button>
            </div>
          ))}
        </div>
        {!v.photosFull ? <div><Button variant="secondary" size="sm" icon="plus" onClick={on.addPhotos}>{d.photos.length ? "Add more photos" : "Add photos"}</Button></div> : null}
        {fileInput}
        {d.photos.some((p) => p.problem) ? <Notice tone="warning">{d.photos.find((p) => p.problem)!.problem} Remove it or post without it.</Notice> : null}
        {d.photos.some((p) => p.state === "failed" && !p.problem) ? <Notice tone="warning">Some photos didn&apos;t upload. Remove them or post without them.</Notice> : null}
        <Text variant="caption" color="muted" as="p">We remove location and camera details from photos before they leave your device.</Text>
        {d.photos.length || d.photoConsent ? (
          <Toggle checked={d.photoConsent} onChange={on.consent} label="Show my photos on the place page"
            description="I may share these photos, and anyone who can be recognised in them agreed. There they show as “From a Take”, never with your name. Ticked or not, whoever can see your Take sees them on it. To take them off the place page later, delete the Take, or untick this in the app." />
        ) : null}
      </div>

      <Toggle checked={d.isSafetyReport} onChange={on.safety} label="This is a safety report" description="Food safety or harassment. Our team checks these first. It still goes up as a Take, marked as a safety report, and whoever can see your Takes can read it." />

      <div className="c-stack" style={{ gap: "0.25rem" }} data-testid="take-who-sees">
        <Text variant="label" as="p">Who sees this</Text>
        <Text variant="body" color="text-2" as="p">{whoSeesLine(v.audience ?? null, v.targetKind ?? "place")}</Text>
        <div><a href="/me/privacy#who" target="_blank" rel="noopener" className="tn-t-label" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Change who sees your Takes (opens a new tab)</a></div>
      </div>

      {v.error ? <Notice tone="error">{v.error}</Notice> : null}
      {v.why && d.overall !== null ? <Text variant="caption" color="muted" as="p">{v.why}</Text> : null}
      <Button loading={v.posting} disabled={!!v.why || v.posting} onClick={on.post}>Post Take</Button>
    </div>
  );
}

/** T31 "Tag a dish": pick what others tagged here, or type it. Tagged dishes build Popular here. */
function DishPicker({ v, on }: { v: ComposerViewState; on: ComposerActions }) {
  const { d } = v;
  const picked = new Set(d.dishes.map((x) => x.toLowerCase()));
  const offers = v.popular.filter((p) => !picked.has(p.name.toLowerCase())).slice(0, 6);
  const full = d.dishes.length >= MAX_DISHES;
  return (
    <section className="c-stack" aria-labelledby="dish-h" data-testid="dish-picker">
      <Text variant="label" as="h2" id="dish-h">Tag a dish (optional)</Text>
      <div className="c-wrap-row" role="group" aria-label="Dishes you had">
        {d.dishes.map((x) => <Chip key={`d-${x}`} size="sm" selected onClick={() => on.dish(x)} aria-label={`Remove ${x}`}>{x}</Chip>)}
        {!full ? offers.map((p) => (
          <Chip key={`p-${p.name}`} size="sm" onClick={() => on.dish(p.name)}>{`${p.name} · ${p.takes}`}</Chip>
        )) : null}
      </div>
      {!full ? (
        <div className="c-wrap-row" style={{ alignItems: "flex-end" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <TextField label="What did you have?" value={v.dish} onChange={(e) => on.dishInput(e.target.value)} maxLength={MAX_DISH_CHARS} placeholder="Like “Kuku choma”" />
          </div>
          <Button size="sm" variant="secondary" disabled={!cleanDish(v.dish)} onClick={on.addDish}>Add dish</Button>
        </div>
      ) : null}
      <Text variant="caption" color="muted" as="p">{`Up to ${MAX_DISHES}. Dishes two or more people tag show on the place page as Popular here, never with your name.`}</Text>
    </section>
  );
}

/** Five stars in half steps: the left half of a star gives n - 0.5, the right half n. */
function Stars({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  return (
    <div className="c-stack" style={{ alignItems: "center" }}>
      <div role="group" aria-label="Overall" style={{ display: "flex", gap: 8 }} data-testid="stars">
        {[1, 2, 3, 4, 5].map((n) => {
          const full = value !== null && value >= n;
          const half = value !== null && !full && value >= n - 0.5;
          return (
            <span key={n} className="c-press" style={{ position: "relative", width: 44, height: 44, fontSize: 40, lineHeight: "44px", textAlign: "center", color: full || half ? "var(--tn-text, #111)" : "var(--tn-fill-2, #ccc)" }}>
              <span aria-hidden>{full ? "★" : half ? "⯨" : "☆"}</span>
              <button type="button" aria-label={`${n - 0.5} stars`} data-testid={`star-${n - 0.5}`} className="c-star" onClick={() => onChange(starTap(n, true))} style={{ position: "absolute", left: 0, top: 0, width: "50%", height: "100%", background: "transparent", border: 0, padding: 0 }} />
              <button type="button" aria-label={`${n} ${n === 1 ? "star" : "stars"}`} data-testid={`star-${n}`} className="c-star" onClick={() => onChange(starTap(n, false))} style={{ position: "absolute", right: 0, top: 0, width: "50%", height: "100%", background: "transparent", border: 0, padding: 0 }} />
            </span>
          );
        })}
      </div>
      <Text variant="label" as="p" data-testid="stars-label">{overallLabel(value)}</Text>
    </div>
  );
}

/** The details on their way: rows the height of a label and its dots. */
function DetailsSkeleton() {
  return (
    <div role="progressbar" aria-label="Loading the details" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="c-wrap-row" style={{ justifyContent: "space-between", minHeight: 44 }}>
          <Skeleton width={72} height={14} />
          <Skeleton width={180} height={16} radius={8} />
        </div>
      ))}
    </div>
  );
}

/** One detail: five dots, whole steps; choosing the chosen dot again clears it. */
function Dots({ label, value, onChange }: { label: string; value: number | undefined; onChange: (v: number | undefined) => void }) {
  return (
    <div className="c-wrap-row" style={{ justifyContent: "space-between", alignItems: "center" }}>
      <Text variant="label" as="span">{label}</Text>
      <div role="group" aria-label={label} style={{ display: "flex" }}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className="c-press" aria-label={`${label} ${n} out of 5`} aria-pressed={value !== undefined && n <= value} data-testid={`dot-${label}-${n}`} onClick={() => onChange(value === n ? undefined : n)}
            style={{ width: 44, height: 44, background: "none", border: 0 }}>
            <span style={{ display: "inline-block", width: 16, height: 16, borderRadius: 8, background: value !== undefined && n <= value ? "var(--tn-primary, #c2410c)" : "var(--tn-fill-2, #ccc)" }} />
          </button>
        ))}
      </div>
    </div>
  );
}
