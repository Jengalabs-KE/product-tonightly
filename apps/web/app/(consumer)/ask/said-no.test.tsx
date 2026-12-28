// A question refused because the person said no to Tilly: the page says so and links to where to turn it on. Made-up words.
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { askTilly } from "@/src/consumer/lib/ask";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined }) }));
const { AskAnswerView } = await import("./AskAnswer");

const asked = async (line: object) => {
  const result = await askTilly("rooftop", { baseUrl: "http://api.test", conversationId: "c1", token: "made-up", fetch: async () => new Response(`${JSON.stringify(line)}\n`) });
  return renderToStaticMarkup(<AskAnswerView result={result} now={new Date(0)} who="member" />);
};

it("shows the server's words and the way back on, only after a no", async () => {
  const no = await asked({ type: "error", message: "You turned Tilly off.", code: "consent_needed" });
  expect(no).toContain("You turned Tilly off.");
  expect(no).toContain('href="/me/privacy#consents"');
  const other = await asked({ type: "error", message: "I can't answer right now." });
  expect(other).toContain("answer right now.");
  expect(other).not.toContain("/me/privacy");
});
