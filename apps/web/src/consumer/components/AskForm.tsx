"use client";
// The Ask bar on the web: a real search field that opens the Ask results page.
// The question is held in this tab (lib/askHold.ts) and never put in the address. Sent before the page's scripts have
// run, it waits for them: React keeps a form like this one and hands it over then. Tilly needs scripts in any case.
import { useRouter } from "next/navigation";
import { Button, Icon } from "@tonightly/ui-web";
import { holdQuestion } from "../lib/askHold";

export function AskForm({ large, defaultValue, placeholder = "Ask Tilly anything", id = "ask" }: { large?: boolean; defaultValue?: string; placeholder?: string; id?: string }) {
  const router = useRouter();
  return (
    <form action={(sent: FormData) => router.push(holdQuestion(String(sent.get("q"))))} role="search" aria-label={id === "top-ask" ? "Ask Tilly (site)" : "Ask Tilly"} className={large ? "c-askform c-askform-lg" : "c-askform"}>
      <Icon name="sparkle" weight="fill" size={large ? 22 : 18} className="tn-ask-spark" />
      <label htmlFor={id} className="tn-sr">Ask Tilly</label>
      <input id={id} name="q" type="search" placeholder={placeholder} defaultValue={defaultValue} maxLength={200} autoComplete="off" required minLength={2} enterKeyHint="search" />
      <Button type="submit" size="sm">{large ? "Ask Tilly" : "Ask"}</Button>
    </form>
  );
}
