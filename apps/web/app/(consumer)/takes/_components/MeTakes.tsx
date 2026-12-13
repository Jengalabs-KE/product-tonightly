"use client";
// Me: your Takes first (team review 11.1, v3 `me` and `profile-takes`): how many you wrote, the newest
// one, and the way to friends' Takes. Settings stay below.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Text } from "@tonightly/ui-web";
import { ButtonLink } from "@/src/consumer/components/links";
import type { Take } from "../_lib/takes";
import { useTakesCalls } from "./useTakesCalls";

/** "3 Takes", "1 Take", "50+ Takes". */
export function takesCount(n: number, more: boolean): string {
  return more ? `${n}+ Takes` : `${n} ${n === 1 ? "Take" : "Takes"}`;
}

export function MeTakes() {
  const { calls } = useTakesCalls();
  const [mine, setMine] = useState<{ takes: Take[]; more: boolean } | "error" | null>(null);
  useEffect(() => {
    let gone = false;
    calls.mine().then((r) => !gone && setMine({ takes: r.takes, more: r.nextBefore !== null }), () => !gone && setMine("error"));
    return () => { gone = true; };
  }, [calls]);
  const count = mine && mine !== "error" ? takesCount(mine.takes.length, mine.more) : null;
  return (
    <section className="c-panel-flat c-stack" aria-labelledby="me-takes-h" data-testid="me-takes">
      <div className="c-row-between">
        <Text variant="title-3" as="h2" id="me-takes-h">Your Takes</Text>
        {count ? <Text variant="label" color="muted" as="span">{count}</Text> : null}
      </div>
      <Text variant="body" color="text-2" as="p">
        {mine === "error" ? "Your Takes can't load right now." : mine && mine.takes.length === 0 ? "After a night out, a Take takes 20 seconds and helps your crew pick next time." : "Short reviews of where you went, newest first."}
      </Text>
      <div className="c-wrap-row">
        <ButtonLink href="/takes?tab=yours" variant="secondary" size="sm">See your Takes</ButtonLink>
        <ButtonLink href="/takes" variant="ghost" size="sm" icon="users">Friends&apos; Takes</ButtonLink>
        <Link href="/seen/find" className="tn-t-label" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Find friends</Link>
        <Link href="/seen" className="tn-t-label" style={{ minHeight: 44, display: "inline-flex", alignItems: "center" }}>Seen</Link>
      </div>
    </section>
  );
}
