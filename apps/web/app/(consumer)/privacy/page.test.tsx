// The web's privacy summary must say what the full app notice says (apps/site/src/pages/privacy/app.astro).
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readRepo as read } from "@/test/legal-doc";
import PrivacyAtAGlance from "./page";

const words = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const page = () => renderToStaticMarkup(<PrivacyAtAGlance />);
const notice = words(read("apps/site/src/pages/privacy/app.astro"));

afterEach(() => vi.unstubAllEnvs());

describe("/privacy", () => {
  it("does not say that nobody else gets the number or that only a crew sees the profile", () => {
    const t = words(page());
    expect(t).not.toMatch(/Nobody else sees your number|show your crew who you are/);
    expect(t).toContain("The company that sends the SMS gets it");
    expect(t).toContain("shows to the plan until the bill is settled or dropped");
    expect(t).toContain("Other people signed in to Plansy can open it");
  });

  it("gives the same facts as the full notice", () => {
    const t = words(page());
    const both: Array<[RegExp, RegExp]> = [
      [/plans and chat for 12 months/, /Plans and plan chat 12 months after the plan date, unless you save the plan as a memory/],
      [/keep them 30 days after the plan/, /Private plan answers 30 days after the plan date/],
      [/“Did you go\?”\. We keep them for 24 months/, /or a booking check-in\): the place or event and the date 24 months/],
      [/shared bills .*? We keep them for 24 months\. What you approved is kept for 7 years/, /Bill splits 24 months .*Booking records 24 months .*with its name and notes 7 years/],
      [/the words for 90 days, and what Tilly understood for 12 months/, /Your questions to Tilly \(the words\) 90 days .*what it did 12 months/],
      [/90 days after the last use/, /Device records 90 days after the device was last used/],
      [/proof of your consents \(7 years\)/, /Proof of your consents 7 years/],
      [/remove it within 14 days/, /It is done within 14 days/],
      [/a cookie says so for up to 60 days/, /a cookie says so for up to 60 days/],
      [/a cookie knows you there for up to 30 days/, /a cookie for up to 30 days/],
      [/OpenFreeMap, which sees your connection address and the part of the map/, /OpenFreeMap\. When a map loads, it gets your internet address and the part of the map/],
      [/On the web, we ask you before your first question to Tilly, and the question waits for your answer/, /The website asks you before your first question to Tilly, and the question waits for your answer/],
      [/If you are not signed in, Tilly answers by the fixed rules only/, /If you are not signed in, Tilly answers there by fixed rules only/],
      [/After a no, Tilly does not answer you/, /After a no, Tilly does not answer you/],
      [/your question, or the words you want help with for a review, can go to an AI provider in the USA \(Groq, Cerebras or Google\), and search words to Brave Search, but only if you are signed in and only after you say yes to Tilly/, /your question can go to an outside AI model, but only after you say yes to Tilly\. You must be signed in/],
      [/Your first name if you add it, your answer, your votes, and what you add to the plan/, /the first name you type and what you then do on that plan: whether you are in, your votes/],
      [/the plan links you opened and when, and small settings and marks that make the site work/, /the plan links you opened, and small settings and marks that make the site work/],
      [/make the site work, and, until you close the tab, what you typed before you sign in and your questions to Tilly\./, /make the site work, and, until you close the tab, what you typed before you sign in and your questions to Tilly\./],
      [/words you want help with for a review, can go to an AI provider/, /the words you give for it can go to the same providers, only after you say yes to Tilly/],
      [/If we let an AI model read a venue's answer to your table request, an AI provider in the USA can get that answer and the date, the time and how many people, but not the name on the table or any phone number/, /If we let an AI model read a venue's answer to your table request, the same providers can get that answer and the date, the time and how many people\. The name on the table and any phone number are taken out first/],
      [/Only the person who decides the plan sees the suggestion, .*? We delete the suggestion 30 days after the plan's date, or when you delete it/, /typed suggestions are deleted 30 days after the plan date/],
    ];
    for (const [mine, full] of both) {
      expect(t).toMatch(mine);
      expect(notice).toMatch(full);
    }
    const link = "On a plan link it is different: a guest who is not signed in can ask Tilly there without being asked first. So can you while you are signed in, if this browser is a guest on that plan, also after a no to Tilly. Our own fixed rules answer there, and no AI provider gets the question.";
    for (const same of [link, "Tilly works by fixed rules on our own servers", "If you're under 18, use it with a parent's or guardian's permission."]) {
      expect(t).toContain(same);
      expect(notice).toContain(same);
    }
  });

  it("rests on no setting about AI providers, and does not say that the web never asks for a location", () => {
    const t = words(page());
    // Live answers are a setting; and the settings page has a location question.
    for (const text of [t, notice]) expect(text).not.toMatch(/Today no AI provider/);
    expect(t).toContain("On the web we never take your location");
    expect(t).not.toContain("never ask for your location");
  });

  it("names the company and a contact, the same as the website's", () => {
    const company = read("apps/site/src/lib/company.ts");
    const t = words(page());
    for (const fact of ["Nucleus Cloud Limited", "PVT-AJUX26XK", "Jenga Labs", "support@nucleus.business"]) {
      expect(company).toContain(fact);
      expect(t).toContain(fact);
    }
  });

  it("links the full notice when the website has an address, and never a made-up one when it has not", () => {
    vi.stubEnv("NEXT_PUBLIC_LANDING_URL", "https://site.example");
    expect(page()).toContain('href="https://site.example/privacy/app/"');
    vi.stubEnv("NEXT_PUBLIC_LANDING_URL", "");
    expect(page()).not.toContain("/privacy/app/");
    expect(words(page())).not.toContain("before the public launch");
  });
});
