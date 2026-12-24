// pt5: the name of the screen a tester is on. A name from the fixed list, never the route, which can
// hold ids.
import type { FeedbackScreen } from "@tonightly/contracts";
import { partiesInApp } from "../party/on";

const ID = "[^/]+";
const at = (path: string) => new RegExp(`^${path}$`);

const SCREENS: ReadonlyArray<[RegExp, FeedbackScreen]> = [
  [at("/(first-open|welcome|phone|sign-in|code|name|agree|taste|moved|needs|food-consent)"), "sign_in"],
  [at("/tonight"), "today"],
  [at("/explore"), "explore"],
  [at("/search"), "search"],
  [at(`/u1/trending(/${ID})?`), "trending"],
  [at("/ask"), "ask"],
  [at(`(/u1)?/(place|places)/${ID}(/.*)?`), "place"],
  [at("/u1/events"), "events"],
  [at(`(/u1)?/(event|events)/${ID}`), "event"],
  [at(`/thing/${ID}`), "thing"],
  [at("/plans"), "plans"],
  [at(`/crew/${ID}/new-plan`), "plan/new"],
  [at(`/plan/${ID}(/members)?`), "plan"],
  [at(`/plan/${ID}/pitch`), "plan/suggest"],
  [at(`/plan/${ID}/vote`), "plan/vote"],
  [at(`/plan/${ID}/result`), "plan/decided"],
  [at(`/plan/${ID}/booking`), "plan/booking"],
  [at(`/plan/${ID}/directions`), "plan/night"],
  [at(`/plan/${ID}/square-up`), "plan/bill_split"],
  [at(`/plan/${ID}/home-safe`), "home_safe"],
  [at(`/plan/${ID}/take`), "take/new"],
  [at(`/parties|/party/.*`), "party"],
  [at("/activity"), "activity"],
  [at("/me"), "profile"],
  [at("/settings"), "settings"],
  [at("/privacy"), "privacy"],
  [at("/plus"), "plus"],
  [at("/seen"), "people"],
  [at("/save-link"), "saves"],
];

export function feedbackScreen(pathname: string): FeedbackScreen {
  const screen = SCREENS.find(([re]) => re.test(pathname))?.[1] ?? "other";
  // With parties off that address is the "not found" page, and the tester is told the screen's name.
  return screen === "party" && !partiesInApp() ? "other" : screen;
}
