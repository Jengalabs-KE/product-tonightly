// pt5: the name of the screen a tester is on. A name from the fixed list, never the address, which can
// hold ids and link codes.
import type { FeedbackScreen } from "@tonightly/contracts";

const SCREENS: ReadonlyArray<[RegExp, FeedbackScreen]> = [
  [/^\/$/, "today"],
  [/^\/explore$/, "explore"],
  [/^\/map$/, "map"],
  [/^\/search$/, "search"],
  [/^\/trending(\/|$)/, "trending"],
  [/^\/ask$/, "ask"],
  [/^(\/u1)?\/places\//, "place"],
  [/^(\/u1)?\/events$/, "events"],
  [/^(\/u1)?\/events\//, "event"],
  [/^\/activities\//, "thing"],
  [/^\/collections\//, "explore"],
  [/^\/plans$/, "plans"],
  [/^\/plans\/(new|ask)$/, "plan/new"],
  [/^\/(plans|night)\/[^/]+\/square-up$/, "plan/bill_split"],
  [/^\/plans\/[^/]+\/booking$/, "plan/booking"],
  [/^\/plans\/[^/]+$/, "plan"],
  [/^\/night\//, "plan/night"],
  [/^\/takes\/(new|did-you-go)$/, "take/new"],
  [/^\/takes(\/|$)/, "takes"],
  [/^\/activity$/, "activity"],
  [/^\/(save-link|me\/want-to-go)$/, "saves"],
  [/^\/seen(\/|$)/, "people"],
  [/^\/me$/, "profile"],
  [/^(\/me)?\/privacy$/, "privacy"],
  [/^(\/me\/plan$|\/plus(\/|$))/, "plus"],
  [/^\/sign-in$/, "sign_in"],
];

export function feedbackScreen(pathname: string): FeedbackScreen {
  return SCREENS.find(([re]) => re.test(pathname))?.[1] ?? "other";
}
