// The top bar's link to the page about the phone app does not promise an app there is none of yet.
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { TopBar } from "@/src/consumer/components/Nav";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/src/consumer/session/SessionProvider", () => ({ useSession: () => ({ state: { status: "loading" } }) }));
vi.mock("@/src/consumer/components/LowDataSwitch", () => ({ LowDataSwitch: () => null }));
vi.mock("@/src/consumer/components/AskForm", () => ({ AskForm: () => null }));

it("calls it About the app", () => {
  const html = renderToStaticMarkup(<TopBar />);
  const link = html.match(/<a[^>]*href="\/get-the-app"[^>]*>.*?<\/a>/)![0];
  expect(link.replace(/<[^>]+>/g, "")).toBe("About the app");
});
