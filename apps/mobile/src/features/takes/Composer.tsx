/**
 * Write a Take (prototype screen "take"; docs/product/06 G1, G2, G4, G5; flow F-7): overall stars
 * in half steps, tags, the four details for this kind of place (collapsed), a few words, photos and
 * a voice note whose transcript sits beside Tilly's tidied draft. Reviewing takes 20 seconds; the
 * rest is optional. Tilly tidies words but never picks the stars for you.
 */
import { ApiCallError } from "@tonightly/contracts";
import { Button, Chip, Icon, IconButton, Notice, radius, Sheet, space, TAP, Text, TextField, Thumb, TillyAvatar, Toggle, useTheme } from "../me/kit";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { UNDO_MS, undoOpen } from "./Feed";
import { AccessibilityInfo, Keyboard, View } from "react-native";
import { Photo as Picture, Pressable } from "@/src/ui";
import { sayError as messageFor } from "@/src/features/me/data/say";
import { Screen } from "@/src/shell/Screen";
import { useAnalytics, useApi, useSession } from "@/src/shell/Shell";
import { isNotServed, useB17 } from "../me/data/client";
import { takenBack, useKept } from "../me/data/choices";
import { useLoad } from "../me/data/load";
import type { CriterionKey, TakeDraft } from "../me/data/types";
import { nav, type TakeTarget } from "../me/nav";
import { artFor, LoadError, Loading, OpensSoon } from "../me/ui";
import { useConsents } from "../settings/choices";
import { ASKS, OPENS_SOON } from "../settings/consents";
import { ConsentAsk, recordAnswer } from "../settings/ConsentAsk";
import { DotsInput, StarInput } from "./inputs";
import { useMedia, useVoice, type VoiceResult } from "./media";
import {
  blocker, cleanDish, createBody, EMPTY, fromTake, markCleared, MAX_CUSTOM_TAGS, MAX_DISH_CHARS, MAX_DISHES, toggleDish, MAX_PHOTOS, MAX_TAGS, MAX_TEXT, suggestionsFrom, toggle, updateBody,
  cleanCustomTag, quickTagSlugs, tagLabelOf, withAddedPhotos, postedLine, whoSeesLine, type Audience, type Photo, type TakeDraftState,
} from "./model";

/** The clock, read in handlers and effects only. */
const nowMs = () => Date.now();

/** What still works without the location check. */
const NO_VISIT = "You can still post; the Take just won't say Visited.";
const PROMPTS = ["What did you have?", "Would you go back with friends?", "Best seat or time to go?"];

export function Composer({ target, planId, editId }: { target: TakeTarget; planId?: string; editId?: string }) {
  const router = useRouter();
  const api = useApi();
  const b17 = useB17();
  const analytics = useAnalytics();
  const session = useSession();
  const media = useMedia();
  const c = useTheme().colors;
  const userId = session.status === "signedIn" ? session.user.id : null;

  const [d, setD] = useState<TakeDraftState>(EMPTY);
  const [showDetails, setShowDetails] = useState(false);
  const [tagSheet, setTagSheet] = useState(false);
  const [customTag, setCustomTag] = useState("");
  const [dishInput, setDishInput] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [discardAsk, setDiscardAsk] = useState(false);
  const started = useRef(false);
  const query = target.kind === "place" ? { placeId: target.id } : { eventId: target.id };

  // The person's own "who sees my Takes" setting, read again on coming back to this screen and on posting, so
  // the words never rest on an old answer. Null until read, or when it can't be.
  const [audience, setAudience] = useState<Audience | null>(null);
  const readAudience = useCallback(async () => {
    const a = userId ? await api.call("getMyProfile").then((p) => p.privacy.takes, () => null) : null;
    setAudience(a);
    return a;
  }, [api, userId]);
  useFocusEffect(useCallback(() => { void readAudience(); }, [readAudience]));
  // Changed in Settings and saved only now.
  useKept("profile", (p) => setAudience(p.privacy.takes), readAudience);

  // What is being reviewed (name, art), the four details and the tag list; the Take itself when editing.
  const head = useLoad(async () => {
    if (target.kind === "place") {
      const { place } = await api.call("getPlace", { params: { placeId: target.id } });
      return { name: place.name, art: artFor(place.category, place.subcategory) };
    }
    const { event } = await api.call("getEvent", { params: { eventId: target.id } });
    return { name: event.title, art: artFor(event.category) };
  }, `${target.kind}:${target.id}`);
  const criteria = useLoad(() => b17.call("getCriteria", { query }), `criteria:${target.id}`);
  const tags = useLoad(() => b17.call("listTags"), "tags");
  // T31: what others had here, offered as one-tap dish tags (places only).
  const popular = useLoad(() => b17.call("getPopularDishes", { params: { placeId: target.id } }), `dishes:${target.id}`, target.kind === "place");
  const editing = useLoad(() => b17.call("getTake", { params: { takeId: editId! } }), `edit:${editId}`, !!editId);
  // Fill the draft once from the Take being edited (state set during render, not in an effect).
  const [filledFrom, setFilledFrom] = useState<string | null>(null);
  if (editing.data && filledFrom !== editing.data.take.id) {
    setFilledFrom(editing.data.take.id);
    setD(fromTake(editing.data.take));
  }

  const name = head.data?.name ?? target.name ?? (target.kind === "place" ? "this place" : "this event");
  const tagLabel = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of tags.data?.groups ?? []) for (const t of g.tags) m.set(t.slug, tagLabelOf(t.slug, t.label));
    return m;
  }, [tags.data]);
  // A short first row: the four vibe tags first (pt26), what is already picked, then a few more.
  const quickTags = useMemo(() => quickTagSlugs(tags.data?.groups ?? [], d.tags), [tags.data, d.tags]);

  const change = (f: (x: TakeDraftState) => TakeDraftState) => {
    if (!started.current && !editId) {
      started.current = true;
      analytics.track("review_started", { mode: "text" });
    }
    setD(f);
  };

  // Files this screen made on the phone (picked and re-drawn photos): dropped when it closes, so no
  // copy stays behind after the Take is posted or abandoned. Voice files go as soon as they are sent.
  const made = useRef(new Set<string>());
  useEffect(() => {
    const files = made.current;
    return () => {
      for (const uri of files) void media.discard(uri);
      files.clear();
    };
  }, [media]);

  // Photos -------------------------------------------------------------------------------------------
  const [photosOff, setPhotosOff] = useState(false);
  const photosOffRef = useRef(false);
  const addPhotos = async () => {
    const room = MAX_PHOTOS - d.photos.length;
    if (room <= 0) return;
    let uris: string[] = [];
    try {
      uris = await media.pickPhotos(room);
    } catch {
      setNote("We couldn't open your photos. Try again.");
      return;
    }
    for (const uri of uris) {
      made.current.add(uri);
      change((x) => withAddedPhotos(x, [{ localUri: uri, path: null, state: "uploading" }]));
      void (async () => {
        let next: Photo = { localUri: uri, path: null, state: "failed" };
        try {
          const clean = await media.cleanPhoto(uri);
          made.current.add(clean.uri);
          const up = await api.call("createUploadLink", { body: { purpose: "take_photo", contentType: "image/jpeg", bytes: clean.bytes } });
          await media.upload(up, clean.uri, "image/jpeg");
          next = { localUri: clean.uri, path: up.path, state: "ready" };
        } catch (e) {
          if (isNotServed(e)) {
            photosOffRef.current = true;
            setPhotosOff(true);
          }
        }
        setD((x) => ({ ...x, photos: next.state === "failed" && photosOffRef.current ? x.photos.filter((p) => p.localUri !== uri) : x.photos.map((p) => (p.localUri === uri ? next : p)) }));
      })();
    }
  };

  // Voice -------------------------------------------------------------------------------------------
  // As Settings holds them: a permission counts as off from the tap that turns it off, also on this open page.
  const { consents, latest: answers, saving, granted } = useConsents({ enabled: !!userId, onFocus: true });
  const answerOf = (type: "microphone" | "location") => (answers.has(type) ? granted(type) : null);
  const micAnswer = answerOf("microphone");
  const [voiceOff, setVoiceOff] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  // The text Tilly last put in the box (null: the box holds the person's own words), and a version
  // of hers waiting beside the box when the person had already written something.
  const [tillyText, setTillyText] = useState<string | null>(null);
  const [tillyOffer, setTillyOffer] = useState<string | null>(null);
  const fromTilly = tillyText !== null;
  // The draft arrives after an upload; read the box as it is then, not as it was when recording ended.
  const latest = useRef(d);
  const latestTilly = useRef(tillyText);
  useEffect(() => {
    latest.current = d;
    latestTilly.current = tillyText;
  });
  const applyDraft = (draft: TakeDraft) => {
    if (!started.current) {
      started.current = true;
      analytics.track("review_started", { mode: "voice" });
    }
    // Tilly's words go in the box only when it is empty, or still holds her earlier draft untouched.
    // Otherwise the person's own words stay, and her version is offered beside them (never dropped,
    // never passed off as theirs, docs/product/06 principle 3).
    const now = latest.current;
    const free = !now.text.trim() || (latestTilly.current !== null && now.text === latestTilly.current);
    if (free) {
      setTillyText(draft.text);
      setTillyOffer(null);
      setD((x) => ({ ...x, voice: draft, language: draft.language, text: draft.text }));
    } else {
      setTillyOffer(draft.text);
      setD((x) => ({ ...x, voice: draft, language: draft.language }));
    }
  };
  const onVoice = async (r: VoiceResult) => {
    if (!r) {
      setNote("That was too short. Talk for at least a second.");
      return;
    }
    analytics.track("voice_recorded", { seconds: r.seconds });
    setDrafting(true);
    try {
      const bytes = await media.size(r.uri);
      // The shared upload contract takes images only for now (voice drafts go through Ask), so the API answers 400;
      // the catch below shows the same "open soon" line as before rather than the raw error.
      const up = await api.call("createUploadLink", { body: { purpose: "take_voice", contentType: "audio/m4a", bytes } as never });
      await media.upload(up, r.uri, "audio/m4a");
      const { draft } = await b17.call("createTakeDraft", { body: { ...query, audioPath: up.path, seconds: r.seconds } });
      applyDraft(draft);
    } catch (e) {
      if (isNotServed(e) || (e instanceof ApiCallError && e.status === 400)) setVoiceOff("Voice notes open soon. Type your Take for now; nothing was sent.");
      else setNote(messageFor(e));
    } finally {
      // The recording never stays on the phone: sent or not, it is deleted here (C-MIC).
      void media.discard(r.uri);
      setDrafting(false);
    }
  };
  const voice = useVoice((r) => void onVoice(r));
  const held = useRef(false);
  const releasedEarly = useRef(false);
  const startVoice = async () => {
    // Until we know the answer, ask nothing and record nothing (a quick tap must not re-ask).
    if (consents.reading || consents.error) return;
    // Voice notes do not work yet, so no yes is asked for them.
    if (micAnswer !== true) {
      setVoiceOff(`${OPENS_SOON.microphone} Type your Take for now.`);
      return;
    }
    // Our yes is on record; the phone's own permission may still be missing (new phone, reinstall,
    // or turned back on in Settings), so ask it now, after our ask (docs/legal/07 rule 6).
    if (!(await media.micPermission())) {
      setNote("Your phone said no. You can allow the microphone in its Settings, or type instead.");
      return;
    }
    // A hold that ended while the phone was being asked: do not start recording at all.
    if (releasedEarly.current) {
      releasedEarly.current = false;
      return;
    }
    const ok = await voice.start();
    releasedEarly.current = false;
    if (!ok) setNote("Your phone didn't let us record. Check microphone access in its Settings, or type instead.");
  };
  // Two ways to record: hold to talk (a long press starts it, letting go stops it), or tap to start
  // and tap again to stop, which also works with a screen reader.

  const onVoiceTap = () => {
    releasedEarly.current = false;
    if (voice.state.recording) void voice.stop();
    else void startVoice();
  };
  const onVoiceHold = () => {
    if (voice.state.recording) return;
    held.current = true;
    releasedEarly.current = false;
    void startVoice();
  };
  const onVoiceRelease = () => {
    if (!held.current) return;
    held.current = false;
    // If recording has not begun yet, startVoice sees this and never starts; if it is starting,
    // useVoice stops it as soon as it has started.
    if (!voice.state.recording) releasedEarly.current = true;
    void voice.stop();
  };
  // One answer at a time: a second tap while the first is saving is dropped, so a No can never be
  // followed by the phone's pop-up from an earlier Yes (docs/legal/07 rule 6).
  const answeringRef = useRef(false);
  const [answering, setAnswering] = useState(false);
  const answerOnce = async (fn: () => Promise<void>) => {
    if (answeringRef.current) return;
    answeringRef.current = true;
    setAnswering(true);
    try {
      await fn();
    } finally {
      answeringRef.current = false;
      setAnswering(false);
    }
  };
  // Visited badge (location check) --------------------------------------------------------------------
  const locAnswer = answerOf("location");
  const [locAsk, setLocAsk] = useState(false);
  const [visited, setVisited] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const checkHere = async (justAgreed = false) => {
    if (consents.reading || consents.error) return;
    // Being turned off right now: the phone's place is not read, and nothing is asked until that is settled.
    const back = takenBack("consent", "location");
    if (back()) return setVisited(NO_VISIT);
    if (locAnswer !== true && !justAgreed) {
      setLocAsk(true);
      return;
    }
    setChecking(true);
    try {
      if (!(await media.locationPermission())) {
        setVisited("Your phone said no to location. You can still post; the Take just won't say Visited.");
        return;
      }
      if (back()) return setVisited(NO_VISIT);
      const at = await media.here();
      if (back()) return setVisited(NO_VISIT);
      if (!at) {
        setVisited("We couldn't find your phone's location just now. Try again outside, or post without it.");
        return;
      }
      const { check } = await b17.call("createLocationCheck", { body: { placeId: target.id, location: { lat: at.lat, lng: at.lng }, accuracyM: at.accuracyM } });
      setVisited(check.passed ? "Checked. Your Take will say Visited." :
        check.why === "too_far" ? "You don't seem to be at this place right now, so no Visited badge." :
        check.why === "closed" ? "This place is closed right now, so we can't check a visit." : "Your phone's location is too rough to check. Try again in a minute.");
    } catch (e) {
      setVisited(isNotServed(e) ? "Visit checks open soon." : messageFor(e));
    } finally {
      setChecking(false);
    }
  };
  const answerLoc = (yes: boolean) => answerOnce(async () => {
    try {
      await recordAnswer({ api, analytics }, ASKS.location!, yes, "take");
      await consents.reload();
      setLocAsk(false);
      if (yes) await checkHere(true);
      // After a No, say what still works (docs/legal/07 rule 4).
      else setVisited(NO_VISIT);
    } catch (e) {
      setNote(messageFor(e));
    }
  });

  // Post -------------------------------------------------------------------------------------------
  const why = blocker(d);
  const postingRef = useRef(false);
  // False once this page is gone: an answer that comes after that opens no other page.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const post = async () => {
    // A ref, not state: two taps in one frame must not post twice.
    if (why || postingRef.current) return;
    postingRef.current = true;
    setPosting(true);
    setError(null);
    let sent: { path: string }[] | undefined;
    try {
      if (editId && editing.data) {
        const body = updateBody(d, editing.data.take);
        if (body) {
          sent = body.photos;
          await b17.call("updateTake", { params: { takeId: editId }, body });
          analytics.track("review_edited", {});
        }
        router.back();
        return;
      }
      const body = createBody(d, target, planId);
      sent = body.photos;
      const { take } = await b17.call("createTake", { body });
      // v3 `take-posted`: say it is up, with Undo for 10 seconds; then the Take opens (see the effect below).
      // The keyboard goes and the fields stop taking text: words typed now would be lost when the Take opens.
      Keyboard.dismiss();
      const held = take.status === "hidden_pending";
      setPosted({ id: take.id, at: nowMs(), held });
      // VoiceOver and TalkBack do not read a live region that appears; say it (a no-op on web, where the region speaks).
      void readAudience().then((a) => AccessibilityInfo.announceForAccessibility?.(postedLine(a, held)));
    } catch (e) {
      setError(isNotServed(e) ? "Posting Takes opens soon. Your words are still here." : messageFor(e));
      if (e instanceof ApiCallError) setD((x) => markCleared(x, sent, e.issues));
      if (here.current && e instanceof ApiCallError && e.code === "unauthorised") router.push("/welcome");
    } finally {
      postingRef.current = false;
      setPosting(false);
    }
  };

  // Posted: Undo stays open for UNDO_MS, then the Take opens. Undo deletes it and keeps every word in the form.
  const [posted, setPosted] = useState<{ id: string; at: number; held: boolean } | null>(null);
  const [undoing, setUndoing] = useState(false);
  useEffect(() => {
    // Paused while Undo is on its way: the page must not move on to a Take that is being deleted.
    if (!posted || undoing) return undefined;
    const t = setTimeout(() => router.replace(nav.take(posted.id) as never), Math.max(0, UNDO_MS - (nowMs() - posted.at)));
    return () => clearTimeout(t);
  }, [posted, undoing, router]);
  const undo = async () => {
    if (!posted || undoing || !undoOpen(posted.at, nowMs())) return;
    setUndoing(true);
    try {
      await b17.call("deleteTake", { params: { takeId: posted.id } });
      setPosted(null);
    } catch (e) {
      // The Take is still up: say so, and give the person the full window again to read it or retry.
      setError(messageFor(e));
      setPosted((p) => (p ? { ...p, at: nowMs() } : p));
    } finally {
      setUndoing(false);
    }
  };

  const leave = () => (router.canGoBack() ? router.back() : router.replace("/me"));
  if (!userId) {
    return (
      <Screen testID="take-composer">
        <Text variant="title-2" heading style={{ marginTop: space[3] }}>Sign in to write a Take</Text>
        <Text variant="body" color="text-2" style={{ marginTop: space[2] }}>Takes come from real people with a phone number, so friends can trust them.</Text>
        <Button style={{ marginTop: space[4] }} onPress={() => router.push("/welcome")}>Sign in</Button>
      </Screen>
    );
  }
  if (editId && editing.loading) return <Screen><Loading shape="form" /></Screen>;
  if (editId && editing.error) return <Screen><LoadError message={editing.error} onRetry={() => void editing.reload()} /></Screen>;
  // Only the author edits a Take (B30 refuses anyone else); never show someone else's words as yours to edit.
  if (editId && editing.data && !editing.data.take.mine) {
    return (
      <Screen testID="take-composer">
        <Text variant="title-2" heading style={{ marginTop: space[3] }}>You can only edit your own Takes</Text>
        <Button variant="secondary" style={{ marginTop: space[4] }} onPress={leave}>Go back</Button>
      </Screen>
    );
  }

  const sugg = suggestionsFrom(d);
  const crit = criteria.data;

  return (
    <Screen
      testID="take-composer"
      bottom={
        posted ? (
          <View role="status" aria-live="polite" testID="take-posted" style={{ gap: space[2] }}>
            <Text variant="body" style={{ textAlign: "center" }}>{postedLine(audience, posted.held)}</Text>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <View style={{ flexDirection: "row", gap: space[2], justifyContent: "center" }}>
              <Button variant="secondary" size="sm" loading={undoing} onPress={() => void undo()} testID="take-undo">Undo</Button>
              <Button variant="ghost" size="sm" disabled={undoing} onPress={() => router.replace(nav.take(posted.id) as never)}>See your Take</Button>
            </View>
          </View>
        ) : (
          <View style={{ gap: space[2] }}>
            {why && d.overall !== null ? <Text variant="caption" color="muted" style={{ textAlign: "center" }}>{why}</Text> : null}
            <Button full loading={posting} disabled={!!why || posting} onPress={() => void post()} testID="post-take">
              {editId ? "Save changes" : "Post Take"}
            </Button>
          </View>
        )
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], marginTop: space[1] }}>
        <Text variant="title-3" heading style={{ flex: 1 }}>{editId ? "Edit your Take" : "Your Take"}</Text>
        <IconButton icon="x" label="Close" onPress={() => {
          // Never throw away written words, photos or a voice draft without asking.
          // Already posted: leaving keeps it, so go to the Take rather than ask about discarding.
          if (posted) return void router.replace(nav.take(posted.id) as never);
          const untouched = editId && editing.data ? updateBody(d, editing.data.take) === null : JSON.stringify(d) === JSON.stringify(EMPTY);
          if (untouched) leave();
          else setDiscardAsk(true);
        }} />
      </View>

      {/* Posted: the form is locked and hidden from screen readers until Undo, so nothing typed now is lost. */}
      <View pointerEvents={posted ? "none" : "auto"} aria-hidden={posted ? true : undefined} style={posted ? { opacity: 0.4 } : undefined}>
      <View style={{ flexDirection: "row", gap: space[3], alignItems: "center", marginTop: space[3] }}>
        <Thumb />
        <View style={{ flex: 1 }}>
          <Text variant="title-3" heading>{`How was ${name}?`}</Text>
          <Text variant="caption" color="muted">{planId ? "From your plan" : target.kind === "event" ? "Event" : "Place"}</Text>
        </View>
      </View>

      <View style={{ marginTop: space[5] }}>
        <StarInput value={d.overall} onChange={(v) => change((x) => ({ ...x, overall: v }))} />
        {sugg.overall !== null ? (
          <View style={{ alignItems: "center", marginTop: space[2] }}>
            <Chip variant="tilly" size="sm" onPress={() => change((x) => ({ ...x, overall: sugg.overall }))}>{`Tilly heard ${sugg.overall} stars. Use it?`}</Chip>
          </View>
        ) : null}
      </View>

      {/* Tags */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2], marginTop: space[5] }} role="group" aria-label="Tags">
        {quickTags.map((slug) => (
          <Chip key={slug} size="sm" selectedLook="soft" selected={d.tags.includes(slug)} onPress={() => change((x) => ({ ...x, tags: toggle(x.tags, slug, MAX_TAGS) }))}>
            {tagLabel.get(slug) ?? slug}
          </Chip>
        ))}
        {d.customTags.map((t) => (
          <Chip key={`c-${t}`} size="sm" selectedLook="soft" selected onPress={() => change((x) => ({ ...x, customTags: x.customTags.filter((y) => y !== t) }))}>{t}</Chip>
        ))}
        {sugg.tags.map((slug) => (
          <Chip key={`s-${slug}`} size="sm" variant="tilly" onPress={() => change((x) => ({ ...x, tags: toggle(x.tags, slug, MAX_TAGS) }))}>{tagLabel.get(slug) ?? slug}</Chip>
        ))}
        <Chip size="sm" icon="plus" onPress={() => setTagSheet(true)}>More tags</Chip>
      </View>
      {tags.notServed ? <View style={{ marginTop: space[2] }}><OpensSoon what="The tag list" /></View> : null}

      {/* T31: tag a dish or drink */}
      <View style={{ gap: space[2], marginTop: space[5] }} testID="dish-picker">
        <Text variant="label" heading>Tag a dish (optional)</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }} role="group" aria-label="Dishes">
          {d.dishes.map((x) => (
            <Chip key={`d-${x}`} size="sm" selectedLook="soft" selected onPress={() => change((y) => ({ ...y, dishes: toggleDish(y.dishes, x) }))}>{x}</Chip>
          ))}
          {(popular.data?.dishes ?? []).filter((p) => !d.dishes.some((x) => x.toLowerCase() === p.name.toLowerCase())).slice(0, 6).map((p) => (
            <Chip key={`p-${p.name}`} size="sm" icon="plus" onPress={() => change((y) => ({ ...y, dishes: toggleDish(y.dishes, p.name) }))}>{`${p.name} · ${p.takes}`}</Chip>
          ))}
        </View>
        {d.dishes.length < MAX_DISHES ? (
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space[2] }}>
            <View style={{ flex: 1 }}>
              <TextField label="What did you have?" value={dishInput} onChangeText={setDishInput} maxLength={MAX_DISH_CHARS} placeholder="Like “Mbuzi choma”" testID="dish-input" editable={!posted} />
            </View>
            <Button size="sm" variant="secondary" disabled={!cleanDish(dishInput)} testID="dish-add"
              onPress={() => {
                const v = cleanDish(dishInput);
                if (v) change((y) => (y.dishes.some((x) => x.toLowerCase() === v.toLowerCase()) ? y : { ...y, dishes: toggleDish(y.dishes, v) }));
                setDishInput("");
              }}>
              Add dish
            </Button>
          </View>
        ) : null}
        <Text variant="caption" color="muted">{`Up to ${MAX_DISHES}. Dishes count towards "Popular here", never with your name.`}</Text>
      </View>

      {/* The four details, collapsed (G2) */}
      <Pressable role="button" aria-expanded={showDetails} onPress={() => setShowDetails((s) => !s)} testID="details-toggle" feedback="dim"
        style={{ flexDirection: "row", alignItems: "center", gap: space[2], minHeight: TAP, marginTop: space[3] }}>
        <Icon name="sliders-horizontal" size={18} color={c["primary-text"]} />
        <Text variant="label" color="primary" style={{ flex: 1 }}>{showDetails ? "Hide the details" : "Rate the details (optional)"}</Text>
        <Icon name={showDetails ? "caret-left" : "caret-right"} size={16} color={c["text-muted"]} />
      </Pressable>
      {showDetails ? (
        <View style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 0.5, borderColor: c.hair, paddingHorizontal: space[4], paddingVertical: space[1] }}>
          {crit ? (
            [...crit.criteria, ...crit.optional].map((k) => (
              <DotsInput key={k.key} label={k.label} value={d.criteria[k.key]}
                onChange={(v) => change((x) => {
                  const next = { ...x.criteria } as Partial<Record<CriterionKey, number>>;
                  if (v === undefined) delete next[k.key];
                  else next[k.key] = v;
                  return { ...x, criteria: next };
                })} />
            ))
          ) : criteria.notServed ? <View style={{ paddingVertical: space[3] }}><OpensSoon plural what="Details" /></View> : <Loading rows={3} lead={0} />}
        </View>
      ) : null}

      {/* Voice: transcript beside the draft (G4) */}
      <View style={{ marginTop: space[4], gap: space[3] }}>
        {consents.error ? (
          <View style={{ gap: space[2] }}>
            <Notice tone="error">{`We couldn't check your permissions, so voice notes and the Visited check are paused. ${consents.error}`}</Notice>
            <Button size="sm" variant="secondary" onPress={() => void consents.reload()} style={{ alignSelf: "flex-start" }}>Try again</Button>
          </View>
        ) : null}
        {voiceOff ? <Notice tone="plain" icon="clock">{voiceOff}</Notice> : null}
        {/* Voice drafts make a new Take; an edit is typed (UpdateTakeBody has no draftId). */}
        {!editId && !voiceOff && micAnswer !== false ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space[3], padding: space[3], borderRadius: radius.lg, borderWidth: 0.5, borderColor: c.hair, backgroundColor: c.card }}>
            <Pressable role="button" aria-label={voice.state.recording ? "Stop recording" : "Record a voice note"}
              onPress={onVoiceTap} onLongPress={onVoiceHold} delayLongPress={300} onPressOut={onVoiceRelease} testID="voice"
              disabled={consents.reading} aria-disabled={consents.reading}
              style={{ width: space[12], height: space[12], borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: voice.state.recording ? c.error : c["primary-soft"] }}>
              <Icon name="microphone" size={26} weight="fill" color={voice.state.recording ? c["on-primary"] : c["primary-text"]} />
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text variant="label">{voice.state.recording ? `Recording… 0:${String(voice.state.seconds).padStart(2, "0")}` : drafting ? "Tilly is tidying your words…" : "Hold to talk, or tap"}</Text>
              <Text variant="caption" color="muted">{voice.state.recording ? "Let go, or tap again, to finish." : "Up to 60 seconds. English, Swahili or Sheng."}</Text>
            </View>
          </View>
        ) : null}
        {d.voice ? (
          <View style={{ gap: space[2], padding: space[3], borderRadius: radius.lg, backgroundColor: c.fill }} testID="transcript">
            <Text variant="overline" color="muted" heading>What you said</Text>
            <Text variant="body" color="text-2">{`“${d.voice.transcript}”`}</Text>
          </View>
        ) : null}
      </View>

      {/* Words */}
      <View style={{ marginTop: space[3], gap: space[2] }}>
        <TextField label={fromTilly ? "Tilly's tidy-up (edit anything)" : "A few words (optional)"} placeholder={PROMPTS[0]} multiline numberOfLines={4} editable={!posted}
          value={d.text} onChangeText={(t) => change((x) => ({ ...x, text: t }))} maxLength={MAX_TEXT + 50} testID="take-text"
          hint={d.text.length > MAX_TEXT - 200 ? `${d.text.length} of ${MAX_TEXT}` : undefined} />
        {tillyOffer ? (
          <View style={{ gap: space[2], padding: space[3], borderRadius: radius.lg, borderWidth: 0.5, borderColor: c.hair, backgroundColor: c.card }} testID="tilly-offer">
            <View style={{ flexDirection: "row", gap: space[2], alignItems: "center" }}>
              <TillyAvatar size={18} label={null} />
              <Text variant="label">Tilly's version of your voice note</Text>
            </View>
            <Text variant="body" color="text-2">{tillyOffer}</Text>
            <View style={{ flexDirection: "row", gap: space[2] }}>
              <Button size="xs" variant="secondary" onPress={() => { change((x) => ({ ...x, text: tillyOffer })); setTillyText(tillyOffer); setTillyOffer(null); }} testID="use-tilly">Use Tilly's version</Button>
              <Button size="xs" variant="ghost" onPress={() => setTillyOffer(null)}>Keep mine</Button>
            </View>
          </View>
        ) : null}
        {fromTilly && d.voice ? (
          <View style={{ flexDirection: "row", gap: space[2], alignItems: "center" }}>
            <TillyAvatar size={18} label={null} />
            <Text variant="caption" color="primary">Tilly tidied your voice note. The stars and the opinion are yours.</Text>
          </View>
        ) : !d.text && !d.voice ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
            {PROMPTS.map((p) => <Chip key={p} size="sm" onPress={() => change((x) => ({ ...x, text: `${p} ` }))}>{p}</Chip>)}
          </View>
        ) : null}
      </View>

      {/* Photos (G5) */}
      <View style={{ marginTop: space[4], gap: space[2] }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
          {d.photos.map((p) => (
            <View key={p.localUri} style={{ width: space[16], height: space[16], borderRadius: radius.md, overflow: "hidden", backgroundColor: c.fill }}>
              {/^(file|blob|data|https?|content|ph):|^\//.test(p.localUri) ? (
                <View accessible role="img" aria-label={p.state === "failed" ? "Photo, failed to upload" : "Photo"} style={{ opacity: p.state === "ready" ? 1 : 0.5 }}>
                  <Picture uri={p.localUri} width={space[16]} height={space[16]} radius={0} />
                </View>
              ) : (
                // A stored photo with no address to show it from (no signed link and no public base).
                <View accessible aria-label="Photo" style={{ width: space[16], height: space[16], alignItems: "center", justifyContent: "center" }}>
                  <Icon name="seal-check" size={22} color={c["text-muted"]} />
                </View>
              )}
              <View style={{ position: "absolute", top: 2, right: 2 }}>
                <IconButton icon="x" size={28} variant="glass" label="Remove photo" onPress={() => change((x) => ({ ...x, photos: x.photos.filter((y) => y.localUri !== p.localUri) }))} />
              </View>
            </View>
          ))}
        </View>
        {photosOff ? <OpensSoon plural what="Photo uploads" still="Post your Take without photos for now." /> : d.photos.length < MAX_PHOTOS ? (
          <Button variant="secondary" size="sm" icon="plus" onPress={() => void addPhotos()} style={{ alignSelf: "flex-start" }} testID="add-photos">
            {d.photos.length ? "Add more photos" : "Add photos"}
          </Button>
        ) : null}
        {d.photos.some((p) => p.state === "failed") ? <Notice tone="warning">Some photos didn't upload. Remove them or post without them.</Notice> : null}
        <Text variant="caption" color="muted">We remove location and camera details from photos before they leave your phone.</Text>
        {/* ps204: one tick for all photos, off by default. Unticking later takes them off the place page. */}
        {d.photos.length || d.photoConsent ? (
          <Toggle checked={d.photoConsent} onChange={(v) => change((x) => ({ ...x, photoConsent: v }))}
            label="Show my photos on the place page"
            description="I may share these photos, and anyone who can be recognised in them agreed. Shown as “From a Take”, never with your name. Untick any time to take them down." />
        ) : null}
      </View>

      {/* Visited and safety */}
      <View style={{ marginTop: space[4], gap: space[3] }}>
        {target.kind === "place" && !editId ? (
          locAsk ? <ConsentAsk words={ASKS.location!} icon="navigation-arrow" busy={answering || saving("location")} onAnswer={(y) => void answerLoc(y)} /> : (
            <View style={{ gap: space[2] }}>
              <Button variant="ghost" size="sm" icon="seal-check" loading={checking} disabled={consents.reading} onPress={() => void checkHere()} style={{ alignSelf: "flex-start" }} testID="check-here">
                I'm here now: add a Visited badge
              </Button>
              {visited ? <Text variant="caption" color="text-2" testID="visited-note">{visited}</Text> : null}
            </View>
          )
        ) : null}
        <Toggle checked={d.isSafetyReport} onChange={(v) => change((x) => ({ ...x, isSafetyReport: v }))}
          label="This is a safety report" description="Food safety or harassment. Our team checks these first." />
      </View>

      <View style={{ marginTop: space[4], gap: space[1] }} testID="take-who-sees">
        <Text variant="label">Who sees this</Text>
        <Text variant="body" color="text-2">{whoSeesLine(audience, target.kind)}</Text>
      </View>

      {note ? <View style={{ marginTop: space[3] }}><Notice tone="plain">{note}</Notice></View> : null}
      {error && !posted ? <View style={{ marginTop: space[3] }}><Notice tone="error">{error}</Notice></View> : null}

      </View>

      <Sheet open={discardAsk} title={editId ? "Drop your changes?" : "Drop this Take?"} onClose={() => setDiscardAsk(false)}>
        <View style={{ gap: space[3] }}>
          <Text variant="body" color="text-2">{editId ? "Your Take stays as it was." : "Your stars, words, photos and voice note go. Nothing is posted."}</Text>
          <Button variant="danger" full onPress={() => { setDiscardAsk(false); leave(); }} testID="discard-confirm">{editId ? "Drop changes" : "Drop it"}</Button>
          <Button variant="ghost" full onPress={() => setDiscardAsk(false)}>Keep writing</Button>
        </View>
      </Sheet>

      <Sheet open={tagSheet} title="Tags" onClose={() => setTagSheet(false)}>
        <View style={{ gap: space[4] }}>
          {(tags.data?.groups ?? []).map((g) => (
            <View key={g.group} style={{ gap: space[2] }}>
              <Text variant="overline" color="muted" heading>{g.group}</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space[2] }}>
                {g.tags.map((t) => (
                  <Chip key={t.slug} size="sm" selectedLook="soft" selected={d.tags.includes(t.slug)} onPress={() => change((x) => ({ ...x, tags: toggle(x.tags, t.slug, MAX_TAGS) }))}>{tagLabelOf(t.slug, t.label)}</Chip>
                ))}
              </View>
            </View>
          ))}
          <View style={{ gap: space[2] }}>
            <TextField label="Your own tag" value={customTag} onChangeText={setCustomTag} maxLength={40} placeholder="Like “Best chapati in town”" testID="custom-tag" />
            <Button size="sm" variant="secondary" disabled={!cleanCustomTag(customTag) || d.customTags.length >= MAX_CUSTOM_TAGS}
              onPress={() => {
                const t = cleanCustomTag(customTag);
                if (t) change((x) => ({ ...x, customTags: toggle(x.customTags, t, MAX_CUSTOM_TAGS) }));
                setCustomTag("");
              }} style={{ alignSelf: "flex-start" }}>
              Add tag
            </Button>
            <Text variant="caption" color="muted">{`Up to ${MAX_CUSTOM_TAGS} of your own. A new tag joins the shared list once enough people use it.`}</Text>
          </View>
        </View>
      </Sheet>
    </Screen>
  );
}
