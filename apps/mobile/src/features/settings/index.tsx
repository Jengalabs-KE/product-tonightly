/**
 * B17 Settings and privacy. `/settings` is the list; `/settings?page=<page>` opens one page until
 * B12 adds `/settings/<page>` (see ../me/nav.ts).
 */
import { useLocalSearchParams } from "expo-router";
import { useSession } from "@/src/shell/Shell";
import { param, type SettingsPage } from "../me/nav";
import { AccountPage, InterestsPage, LanguagePage } from "./Account";
import { AppearancePage } from "./AppearancePage";
import { ConsentsPage } from "./ConsentsPage";
import { DataPage, DeletePage } from "./Data";
import { SettingsHome } from "./Home";
import { LimitsPage } from "./Limits";
import { NotificationsPage } from "./Notifications";
import { BlockedPage, FoodOnPage, FoodPage, PermissionsPage, PrivacyPage, SessionsPage } from "./Privacy";

export { useLowData, setLowData } from "./lowData";

const PAGES: Record<SettingsPage, () => React.JSX.Element | null> = {
  account: AccountPage,
  interests: InterestsPage,
  notifications: NotificationsPage,
  language: LanguagePage,
  privacy: PrivacyPage,
  permissions: PermissionsPage,
  food: FoodPage,
  limits: LimitsPage,
  data: DataPage,
  delete: DeletePage,
  blocked: BlockedPage,
  sessions: SessionsPage,
  appearance: AppearancePage,
  consents: ConsentsPage,
  "food-on": FoodOnPage,
};

/** One settings page by name; an unknown name shows the list. */
export function SettingsPageView({ page }: { page?: string }) {
  // Signed out, only the list is shown (it offers Sign in); account pages need an account.
  const session = useSession();
  const signedIn = session.status === "signedIn";
  // The delete page stays: right after a deletion the person is signed out and reads its last screen.
  const Page = (signedIn || page === "delete") && page && Object.prototype.hasOwnProperty.call(PAGES, page) ? PAGES[page as SettingsPage] : SettingsHome;
  // Each person starts afresh: nothing typed or chosen by one is shown to, or saved for, the next. The delete page does
  // this itself, because it has something to say after the session has ended.
  return <Page key={Page === DeletePage || session.status !== "signedIn" ? "page" : session.user.id} />;
}

export function SettingsScreen() {
  const params = useLocalSearchParams<{ page?: string | string[] }>();
  return <SettingsPageView page={param(params.page)} />;
}
