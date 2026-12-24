// A legal link must lead somewhere. The landing site has no address yet, and a build without one must not send
// people to their own machine: privacy opens the web app's own page, removal shows the support email.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/venues/p1", useRouter: () => ({ push: () => {} }) }));
vi.mock("@/app/(venue)/_lib/session", () => ({
  deviceId: () => "d1",
  useVenueSession: () => ({ api: {}, venue: async () => ({ requests: [] }), signedIn: () => {}, state: { status: "signed-out" }, signOut: () => {}, claimsOpen: true }),
}));
vi.mock("@/app/(venue)/_components/VenueArea", () => ({ useVenueArea: () => ({ placeId: "p1", canEdit: true }) }));

const place = {
  id: "p1", name: "Saffron Yard", category: "restaurant", subcategory: null, address: null, isClaimed: false,
  whatsapp: null, lastVerified: null, source: null,
};

/** Every page part that shows one of these links, drawn with the landing address as given. */
async function draw(landing: string) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_LANDING_URL", landing);
  const { SignIn: GuestSignIn } = await import("@/app/(guest)/_components/SignIn");
  const { ClaimFlow } = await import("@/app/(venue)/_components/claim/ClaimFlow");
  const { HelpPage } = await import("@/app/(venue)/_components/help/HelpPage");
  const { RemovalContact } = await import("@/app/(venue)/_components/RemovalContact");
  const Guest = GuestSignIn as React.ComponentType<Record<string, unknown>>;
  return {
    guest: renderToStaticMarkup(<Guest title="Sign in" intro="" onDone={() => {}} onSignedIn={() => {}} onCancel={() => {}} />),
    // The venue sign-in and the "Not your place?" line are both on the signed-out claim page.
    claim: renderToStaticMarkup(<ClaimFlow place={place} />),
    help: renderToStaticMarkup(<HelpPage />),
    contact: renderToStaticMarkup(<RemovalContact />),
  };
}
const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);

describe.each(["", "  "])("with no landing address (%j)", (landing) => {
  let html: Awaited<ReturnType<typeof draw>>;
  beforeEach(async () => { html = await draw(landing); });
  afterEach(() => { vi.unstubAllEnvs(); });

  it("both sign-ins link to the web app's own privacy page", () => {
    expect(hrefs(html.guest)).toContain("/privacy");
    expect(hrefs(html.claim)).toContain("/privacy");
  });
  it("removal shows the support email, and no form is promised", () => {
    for (const part of [html.claim, html.help, html.contact]) {
      expect(part).toMatch(/<a href="mailto:support@nucleus\.business">support@nucleus\.business<\/a>/);
      expect(part).not.toMatch(/public form/);
    }
  });
  it("nothing points at this machine", () => {
    for (const part of Object.values(html)) expect(part).not.toMatch(/127\.0\.0\.1|localhost/);
  });
});

describe("with a landing address", () => {
  afterEach(() => { vi.unstubAllEnvs(); });
  it.each(["https://site.example.test", "https://site.example.test/"])("uses its pages (%s)", async (landing) => {
    const html = await draw(landing);
    expect(hrefs(html.guest)).toContain("https://site.example.test/privacy/app/");
    expect(hrefs(html.claim)).toEqual(expect.arrayContaining(["https://site.example.test/privacy/app/", "https://site.example.test/takedown/"]));
    expect(hrefs(html.help)).toContain("https://site.example.test/takedown/");
    expect(html.help).toContain("public form");
    // Never the notice for the website's own forms.
    for (const part of Object.values(html)) expect(hrefs(part)).not.toContain("https://site.example.test/privacy");
  });
});

describe("the setting", () => {
  const web = join(import.meta.dirname, "..");
  const root = join(web, "../..");
  it("is read in one place only, with no local address behind it", () => {
    const files = ["app", "src"].flatMap((d) => readdirSync(join(web, d), { recursive: true, encoding: "utf8" }).map((f) => `${d}/${f}`))
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.|_e2e\/|\/e2e\//.test(f));
    expect(files.length).toBeGreaterThan(100);
    const source = (f: string) => readFileSync(join(web, f), "utf8");
    expect(files.filter((f) => source(f).includes("NEXT_PUBLIC_LANDING_URL"))).toEqual(["src/legal-links.ts"]);
    expect(files.filter((f) => /(127\.0\.0\.1|localhost):5184/.test(source(f)))).toEqual([]);
  });
  it("reaches the staging build from the settings file, empty by default", () => {
    const read = (f: string) => readFileSync(join(root, "infra/staging", f), "utf8");
    expect(read("staging.env.example")).toMatch(/^STAGING_LANDING_URL=$/m);
    expect(read("compose.yaml")).toContain("PUBLIC_LANDING_URL: ${STAGING_LANDING_URL:-}");
    const build = read("web.Dockerfile").split(/^FROM /m)[1]!;
    expect(build).toMatch(/^ARG PUBLIC_LANDING_URL$/m);
    expect(build).toContain("NEXT_PUBLIC_LANDING_URL=$PUBLIC_LANDING_URL");
  });
});
