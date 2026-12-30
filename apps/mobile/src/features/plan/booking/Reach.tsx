/**
 * The ways we know to ask a place something: call, WhatsApp, their website, Instagram. They stand beside the sentence
 * of a place that has no "Book" (`takes.ts`), so not knowing how it books never means that nobody can reach it.
 */
import { placeShutWord } from "@tonightly/contracts";
import { Notice } from "@tonightly/ui-native";
import { useState } from "react";
import { Linking, View } from "react-native";
import { useAnalytics } from "@/src/shell/Shell";
import type { Place } from "../logic/types";
import { Button, HALF, PAIR } from "../ui/Button";
import { otherSite } from "./logic";

export type Way = { key: "call" | "whatsapp" | "site" | "instagram"; label: string; url: string };

/** None for a place that is shut, or that is held back in the friends' test. */
export function reachWays(place: Pick<Place, "status" | "bookingNote" | "phone" | "whatsapp" | "website" | "instagram">): Way[] {
  if (place.bookingNote || placeShutWord(place.status)) return [];
  const phone = (place.phone ?? "").replace(/[^+0-9]/g, "");
  const whatsapp = (place.whatsapp ?? "").replace(/[^0-9]/g, "");
  const site = otherSite(place.website);
  const instagram = (place.instagram ?? "").replace(/^@/, "").replace(/[^A-Za-z0-9._]/g, "");
  return [
    phone ? { key: "call" as const, label: "Call", url: `tel:${phone}` } : null,
    whatsapp ? { key: "whatsapp" as const, label: "Message them on WhatsApp", url: `https://wa.me/${whatsapp}` } : null,
    site ? { key: "site" as const, label: "Open their website", url: site } : null,
    instagram ? { key: "instagram" as const, label: "Message them on Instagram", url: `https://www.instagram.com/${instagram}/` } : null,
  ].filter((w) => w !== null);
}

const ICON = { call: "device-mobile", whatsapp: "whatsapp-logo", site: undefined, instagram: undefined } as const;

/** `without`: a way the page already has as its own main button. */
export function Reach({ place, without }: { place: Place; without?: Way["key"] }) {
  const analytics = useAnalytics();
  const [failed, setFailed] = useState(false);
  const ways = reachWays(place).filter((w) => w.key !== without);
  if (!ways.length) return null;
  const go = async (w: Way) => {
    setFailed(false);
    // The tracking plan has no kind for a WhatsApp chat with a venue: it counts with the calls.
    analytics.track("outbound_link_tapped", { kind: w.key === "call" || w.key === "whatsapp" ? "phone_call" : "venue_site", affiliate: false }, { placeId: place.id });
    try {
      await Linking.openURL(w.url);
    } catch {
      setFailed(true);
    }
  };
  return (
    <View style={{ gap: 8 }} testID="reach">
      <View style={PAIR}>
        {ways.map((w) => <Button key={w.key} size="sm" variant="secondary" icon={ICON[w.key]} style={HALF} onPress={() => void go(w)} testID={`reach-${w.key}`}>{w.label}</Button>)}
      </View>
      {failed ? <Notice tone="error">That didn't open on this phone.</Notice> : null}
    </View>
  );
}
