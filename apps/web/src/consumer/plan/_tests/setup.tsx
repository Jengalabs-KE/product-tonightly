// What the plan views need from the app around them, stood in for the tests: the session (who is
// looking), the router and the page's address. The clock is fixed so every drawing is the same.
import type { ReactNode } from "react";
import { vi } from "vitest";
import { NOW, world } from "./world";

vi.useFakeTimers({ toFake: ["Date"] });
vi.setSystemTime(new Date(NOW));

vi.mock("../../session/SessionProvider", async (original) => ({
  ...(await original<typeof import("../../session/SessionProvider")>()),
  useSession: () => ({
    state: { status: "signed-in", me: { id: world.me } },
    // Views are drawn on the server, where effects do not run: nothing here is ever called.
    api: { call: () => Promise.reject(new Error("the plan view tests do not call the API")) },
    signedIn: () => undefined,
    signOut: async () => undefined,
    setMe: () => undefined,
  }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined, back: () => undefined }),
  useSearchParams: () => new URLSearchParams(world.search),
}));

vi.mock("next/link", () => ({
  useLinkStatus: () => ({ pending: false }),
  default: ({ href, children, prefetch: _prefetch, ...rest }: { href: string; children?: ReactNode; prefetch?: boolean }) => <a href={href} {...rest}>{children}</a>,
}));
