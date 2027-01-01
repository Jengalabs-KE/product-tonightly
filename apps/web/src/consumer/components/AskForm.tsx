// The Ask bar on the web: a real search field that opens the Ask results page (AskSend.tsx).
import { Button, Icon } from "@tonightly/ui-web";
import { AskSend } from "./AskSend";

/** `quiet`: there is an answer under it, with a main button of its own. */
export function AskForm({ large, quiet, defaultValue, placeholder = "Ask Tilly anything", id = "ask" }: { large?: boolean; quiet?: boolean; defaultValue?: string; placeholder?: string; id?: string }) {
  return (
    <AskSend label={id === "top-ask" ? "Ask Tilly (site)" : "Ask Tilly"} className={large ? "c-askform c-askform-lg" : "c-askform"}>
      <Icon name="sparkle" weight="fill" size={large ? 22 : 18} className="tn-ask-spark" />
      <label htmlFor={id} className="tn-sr">Ask Tilly</label>
      <input id={id} name="q" type="search" placeholder={placeholder} defaultValue={defaultValue} maxLength={200} autoComplete="off" required minLength={2} enterKeyHint="search" />
      <Button type="submit" size="sm" variant={quiet ? "secondary" : "primary"}>{large ? "Ask Tilly" : "Ask"}</Button>
    </AskSend>
  );
}
