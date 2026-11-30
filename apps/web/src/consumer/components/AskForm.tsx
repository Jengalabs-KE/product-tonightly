// The Ask bar on the web: a real search field that opens the Ask results page.
// Works without JavaScript (a plain GET form).
import { Button, Icon } from "@tonightly/ui-web";

export function AskForm({ large, defaultValue, placeholder = "Ask Tilly anything", id = "ask" }: { large?: boolean; defaultValue?: string; placeholder?: string; id?: string }) {
  return (
    <form action="/ask" method="get" role="search" aria-label={id === "top-ask" ? "Ask Tilly (site)" : "Ask Tilly"} className={large ? "c-askform c-askform-lg" : "c-askform"}>
      <Icon name="sparkle" weight="fill" size={large ? 22 : 18} className="tn-ask-spark" />
      <label htmlFor={id} className="tn-sr">Ask Tilly</label>
      <input id={id} name="q" type="search" placeholder={placeholder} defaultValue={defaultValue} maxLength={200} autoComplete="off" required minLength={2} enterKeyHint="search" />
      <Button type="submit" size="sm">{large ? "Ask Tilly" : "Ask"}</Button>
    </form>
  );
}
