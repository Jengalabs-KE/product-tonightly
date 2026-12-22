"use client";
// Goes inside a Next link. While that link's page is still on its way it leaves an empty mark in the
// link, and consumer.css dims the link that holds it: the tap is answered even on a slow line.
import { useLinkStatus } from "next/link";

export function LinkWait() {
  const { pending } = useLinkStatus();
  return pending ? <span className="c-wait" hidden /> : null;
}
