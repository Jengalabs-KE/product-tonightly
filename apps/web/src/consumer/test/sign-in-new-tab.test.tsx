// The terms and the privacy words open beside the sign-in form, so what was typed there is still there after reading.
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
  useSearchParams: () => new URLSearchParams("mode=create"),
  usePathname: () => "/sign-in",
}));
vi.mock("@/src/consumer/session/SessionProvider", () => ({
  useSession: () => ({ state: { status: "signed-out" }, api: { call: () => new Promise(() => undefined) } }),
  errorText: () => "",
  deviceId: () => "device-1",
}));

const { SignIn } = await import("../session/SignIn");

it("opens the terms and privacy links of the sign-up form in a new tab", () => {
  const html = renderToStaticMarkup(<SignIn />);
  for (const href of ["/terms", "/privacy"]) {
    const links = [...html.matchAll(new RegExp(`<a[^>]*href="${href}"[^>]*>`, "g"))].map((m) => m[0]);
    expect(links, href).toHaveLength(1);
    expect(links[0], href).toContain('target="_blank"');
  }
});
