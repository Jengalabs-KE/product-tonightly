/**
 * B17 Settings and privacy. `/settings` is the list; `/settings?page=<page>` opens one page until
 * B12 adds `/settings/<page>` (see ../me/nav.ts).
 */
import { useLocalSearchParams } from "expo-router";
import { param, type SettingsPage } from "../me/nav";
import { AccountPage, InterestsPage, LanguagePage } from "./Account";
import { DataPage, DeletePage } from "./Data";
import { SettingsHome } from "./Home";
import { NotificationsPage } from "./Notifications";
import { BlockedPage, FoodPage, PermissionsPage, PrivacyPage, SessionsPage } from "./Privacy";

export { useLowData, setLowData } from "./lowData";

const PAGES: Record<SettingsPage, () => React.JSX.Element | null> = {
  account: AccountPage,
  interests: InterestsPage,
  notifications: NotificationsPage,
  language: LanguagePage,
  privacy: PrivacyPage,
  permissions: PermissionsPage,
  food: FoodPage,
  data: DataPage,
  delete: DeletePage,
  blocked: BlockedPage,
  sessions: SessionsPage,
};

export function SettingsScreen({ page: given }: { page?: string } = {}) {
  const params = useLocalSearchParams<{ page?: string | string[] }>();
  const page = (given ?? param(params.page)) as SettingsPage | undefined;
  const Page = page && Object.prototype.hasOwnProperty.call(PAGES, page) ? PAGES[page] : SettingsHome;
  return <Page />;
}
