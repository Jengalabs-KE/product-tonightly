/**
 * A pasted link in the Tilly sheet (UI plan 2.4, screens T8 and T9). Kit parts only.
 *   web link:     the link card with the host and "Reading this page…", then Tilly's answer, which names the page as its source;
 *   social link:  the account name only, and Tilly says it can't open that network's links (nothing is fetched);
 *   refused page: one plain line, no detail.
 * A post is linked, never copied: no caption and no image of a post is ever drawn here.
 */
import { Button, Notice, Text } from "@tonightly/ui-native/v2";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Appear } from "@/src/ui";
import { LinkAnswerSkeleton } from "../../components/skeletons";
import { accountName, checkedLabel, classifyLink, hostLabel, networkName, type LinkReader, type LinkReading } from "./links";

/** The words of this card. */
export const LINK_WORDS = {
  reading: "Reading this page…",
  refused: "I can't open that page.",
  sendScreenshot: "Send a screenshot",
  openPage: "Open the page",
  answerLead: "I read this page.",
  again: (host: string) => `The card for ${host} moved to the end.`,
  source: (host: string) => `Source: ${host}`,
  social: (network: string) => `I can't open ${network} links. Send a screenshot instead.`,
} as const;

type Props = {
  url: string;
  reader: LinkReader;
  /** The "Send a screenshot" button: opens the photo picker. */
  onScreenshot: () => void;
  /** Opens the page the answer is from, on the person's tap. Left out, there is no button. */
  onOpenPage?: (url: string) => void;
  now?: () => number;
};

/** Draws one pasted link. The reader is asked for a web link once, when the card first shows, and never for any other. */
export function LinkCard({ url, reader, onScreenshot, onOpenPage, now = Date.now }: Props) {
  const kind = classifyLink(url);
  if (kind === "refused") return <Refused />;
  if (kind === "social") return <Social url={url} onScreenshot={onScreenshot} />;
  return <Web url={url} reader={reader} onOpenPage={onOpenPage} now={now} />;
}

function Refused() {
  return (
    <View testID="link-refused">
      <Notice tone="plain" icon="lock-simple">{LINK_WORDS.refused}</Notice>
    </View>
  );
}

function Social({ url, onScreenshot }: { url: string; onScreenshot: () => void }) {
  const network = networkName(url) ?? "social";
  return (
    <View style={{ gap: 8 }} testID="link-social">
      <View testID="link-card">
        <Notice tone="plain" icon="globe-hemisphere-east" title={accountName(url)} />
      </View>
      <View testID="link-social-says" role="status" aria-live="polite" style={{ gap: 8 }}>
        <Notice tone="tilly">{LINK_WORDS.social(network)}</Notice>
        <Button kind="tinted" size="sm" icon="camera" onPress={onScreenshot}>{LINK_WORDS.sendScreenshot}</Button>
      </View>
    </View>
  );
}

function Web({ url, reader, onOpenPage, now }: { url: string; reader: LinkReader; onOpenPage?: (url: string) => void; now: () => number }) {
  const [reading, setReading] = useState<LinkReading | null>(null);
  useEffect(() => {
    let live = true;
    const done = (r: LinkReading) => {
      if (live) setReading(r);
    };
    // A reader that fails, or reads a page with no title, is the same as a page it will not open.
    Promise.resolve().then(() => reader.read(url)).then((r) => done(r.status === "read" && !r.title.trim() ? { status: "refused" } : r), () => done({ status: "refused" }));
    return () => {
      live = false;
    };
    // One read per card: the reader and the address are fixed for a card's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  if (reading?.status === "refused") return <Refused />;
  return (
    <View style={{ gap: 8 }} testID="link-web">
      <View testID="link-card">
        <Notice tone="plain" icon="globe-hemisphere-east" title={hostLabel(url)}>
          {reading ? null : (
            <View role="status" aria-live="polite" testID="link-reading">
              <Text variant="footnote" color="text-2">{LINK_WORDS.reading}</Text>
            </View>
          )}
        </Notice>
      </View>
      {reading ? null : <LinkAnswerSkeleton />}
      {reading?.status === "read" ? (
        <Appear rise={0}>
          <View testID="link-answer" role="status" aria-live="polite" style={{ gap: 8 }}>
            <Notice tone="tilly" title={reading.title}>
              <Text variant="footnote" color="text-2">{LINK_WORDS.answerLead}</Text>
              <Text variant="footnote" color="text-2">{LINK_WORDS.source(reading.source)}</Text>
              <Text variant="footnote" color="text-2">{checkedLabel(reading.checkedAt, now())}</Text>
            </Notice>
            {onOpenPage ? <Button kind="tinted" size="sm" onPress={() => onOpenPage(url)}>{LINK_WORDS.openPage}</Button> : null}
          </View>
        </Appear>
      ) : null}
    </View>
  );
}
