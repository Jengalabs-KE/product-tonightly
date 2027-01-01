// One look for a page or a list that did not load: what happened, by its name, what is safe, and "Try again".
import { ErrorState } from "@tonightly/ui-web";
import { ButtonLink } from "./links";
import { loadErrorWords } from "../lib/loadError";

export function LoadError({ what, retry }: { /** As in "We couldn't load Today". */ what: string; retry: string }) {
  return (
    <ErrorState kind="broke" {...loadErrorWords(what)}>
      <ButtonLink href={retry} variant="secondary" size="sm" prefetch={false}>Try again</ButtonLink>
    </ErrorState>
  );
}
