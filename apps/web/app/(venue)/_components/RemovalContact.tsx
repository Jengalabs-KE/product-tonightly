/** How to ask for a removal without an account: the landing site's form, or the support email while the site has no address. */
import { SUPPORT_EMAIL, landingPage } from "@/src/legal-links";

export function RemovalContact() {
  const form = landingPage("/takedown/");
  return form
    ? <>Use the <a href={form} target="_blank" rel="noopener noreferrer">public form</a> on our site</>
    : <>Email <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a></>;
}
